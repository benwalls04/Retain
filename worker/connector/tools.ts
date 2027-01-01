import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import {
  InvalidCard,
  parseCardChanges,
  parseNewCard,
  PRIORITIES,
  type Card,
} from "../../shared/cards.ts";
import { InvalidTag, isWithinTag } from "../../shared/tags.ts";
import {
  addCards,
  CardTagMissing,
  deleteCard,
  listCards,
  listDrafts,
  NoSuchCard,
  updateCard,
} from "../store/cards.ts";
import { createTag, loadTags, NoSuchTag } from "../store/tags.ts";

const ADD_DRAFTS = `Save flashcard drafts to Retain, the user's flashcard app. Use only when the user asks to make or save cards. Drafts wait in the app for the user's approval.

When to save:
- One card requested mid-chat: save it right away, then show it briefly. If no existing tag fits, save it without one and suggest a tag.
- Brain dump, summary or source: show numbered cards with their tags first, marking new tags as new. After the user agrees, create the new tags, then save.
- Substantial information from outside the chat: always show the card first and say what you added, even for a single card. Your own earlier explanations count as part of the chat. A term the chat hasn't explained does not. Fixing grammar or filling an obvious gap doesn't count.
- Something looks wrong: before saving, show the cards and warn which ones look wrong and why. If the user asks to remove or fix any, show the updated batch. If they accept without that, save the whole batch.

How to write a card:
- Put one idea on each card, with a specific front that makes sense without the chat and a short back.
- Use one of: term → definition, definition → term, list, steps, single fact.
- Make one card per term, in the more useful direction, usually term → definition. Do both directions only when the user asks.
- On a list or steps card, say on the front how many items there are. Split it when there are more than about five.
- Write plain text, with list items on separate lines. The app shows Markdown and LaTeX as typed.

How many: one for a quick request, one per idea in a brain dump, and usually 10 or fewer for a long source unless the user asks for more.

Look up the tags with list_tags first and pick the most specific one that fits. Leave priority out unless the user sets it.`;

const LIST_CARDS = `List the user's active and archived flashcards in Retain, oldest first, with their front, back, tags, priority and state. Use only when the user asks about their cards or what to study next, such as finding gaps in a topic. These cards can't be changed from here.

Long lists come in pages. Each page says how many cards match and whether any remain. Get every page before saying what is missing.

To find gaps, pick the tag with list_tags, and check list_drafts for cards already waiting for approval. Archived cards count as covered. Suggest topics in the chat, and add drafts only when the user asks for them.`;

/** Characters of cards on one page. Claude Code takes 25,000 tokens, and the Claude apps about 150,000 characters. */
const PAGE_LENGTH = 40_000;

const text = (content: string) => ({ content: [{ type: "text" as const, text: content }] });

/** What Claude sees of a draft. */
const showDraft = ({ id, front, back, tags, priority }: Card) => ({
  id,
  front,
  back,
  tag: tags[0] ?? null,
  priority,
});

/** What Claude sees of an active or archived card. */
const showCard = ({ front, back, tags, priority, state }: Card) =>
  JSON.stringify({ front, back, tags, priority, state });

/**
 * Marks a card's place in the order of `listCards`. It holds even once the card is gone. It ends
 * in a checksum, because a mistyped or made-up place would silently skip cards.
 */
async function placeOf({ createdAt, id }: Pick<Card, "createdAt" | "id">): Promise<string> {
  const place = `${createdAt}:${id}`;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(place));
  const checksum = [...new Uint8Array(hash, 0, 4)].map((byte) => byte.toString(16).padStart(2, "0"));
  return `${place}:${checksum.join("")}`;
}

/** Whether a card comes after a place. */
async function isAfter(place: string): Promise<(card: Card) => boolean> {
  const [, time, lastId] = /^(\d+):(.+):/.exec(place) ?? [];
  const last = { createdAt: Number(time), id: lastId ?? "" };
  if (place !== (await placeOf(last))) {
    throw new InvalidCard("No such place to continue from. Leave out after to start again.");
  }
  return ({ createdAt, id }) =>
    createdAt > last.createdAt || (createdAt === last.createdAt && id > last.id);
}

/** One page of these cards, which starts with how many there are and how to go on. */
async function showPage(cards: Card[], after: string | undefined): Promise<string> {
  const left = after === undefined ? cards : cards.filter(await isAfter(after));
  const lines: string[] = [];
  let length = 0;
  for (const card of left) {
    const line = showCard(card);
    length += line.length + 1;
    if (lines.length > 0 && length > PAGE_LENGTH) break;
    lines.push(line);
  }
  const counts = `Matching cards: ${cards.length}. On this page: ${lines.length}.`;
  const remaining = left.length - lines.length;
  const next =
    remaining === 0
      ? "None remain after it."
      : `Remaining after it: ${remaining}. To get them, use list_cards again with the same tag and after set to ${await placeOf(left[lines.length - 1]!)}`;
  return [`${counts} ${next}`, ...lines].join("\n");
}

const json = (value: unknown) => text(JSON.stringify(value, null, 2));

/** What to tell Claude about an error, or undefined for one that it can't do anything about. */
function explain(error: unknown): string | undefined {
  if (error instanceof InvalidCard || error instanceof InvalidTag) return error.message;
  if (error instanceof CardTagMissing) {
    return `No such tag: ${error.tags.join(", ")}. Nothing was saved.`;
  }
  if (error instanceof NoSuchTag) return "No such parent tag. Nothing was created.";
  if (error instanceof NoSuchCard) {
    return "No such draft. It may have been approved or discarded in the app.";
  }
  return undefined;
}

/** Runs a tool. The library would pass on the message of any error, even one from the database. */
async function answer(run: () => Promise<ReturnType<typeof text>>) {
  try {
    return await run();
  } catch (error) {
    const reason = explain(error);
    if (reason === undefined) console.error(error);
    return { ...text(reason ?? "Something went wrong."), isError: true };
  }
}

/** Says which card of the batch is refused. */
function parseDraft({ tag, ...card }: { tag?: string | undefined }, index: number) {
  try {
    return parseNewCard({ ...card, tags: tag === undefined ? [] : [tag] });
  } catch (error) {
    if (!(error instanceof InvalidCard)) throw error;
    throw new InvalidCard(`Card ${index + 1}: ${error.message}. Nothing was saved.`);
  }
}

function serverFor(env: Env): McpServer {
  const server = new McpServer(
    { name: "retain", title: "Retain", version: "1.0.0" },
    // The tools only change with a deploy. Saying so stops Claude holding a request open for news.
    { capabilities: { tools: { listChanged: false } } },
  );

  server.registerTool(
    "list_tags",
    {
      title: "List tags",
      description:
        "List every tag in Retain, the user's flashcard app. Tags are nested, and each one is given by its full path, such as cs/databases/indexing.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      answer(async () => {
        const tags = await loadTags(env.DB);
        return text(tags.length > 0 ? tags.join("\n") : "There are no tags yet.");
      }),
  );

  server.registerTool(
    "create_tag",
    {
      title: "Create a tag",
      description:
        "Create one tag in Retain. Use only for a tag the user agreed to, after checking list_tags for one that already fits. Tags are lower case and at most four levels deep. For a tag inside a new one, create the outer tag first. Answers with the tag's full path, which is the existing tag when there already is one with that name.",
      inputSchema: z.strictObject({
        name: z.string().describe("The tag's own name, without the levels above it."),
        parent: z
          .string()
          .optional()
          .describe(
            "The full path of the existing tag to put it in. Leave out for the top level.",
          ),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    ({ name, parent }) =>
      answer(async () => {
        // The app would turn these into spaces, and Claude can't rename or delete the wrong tag.
        if (/[/>]/.test(name)) {
          throw new InvalidTag("A name can't contain / or >. Put the levels above it in parent.");
        }
        return text((await createTag(env.DB, parent ?? "", name)).tag);
      }),
  );

  server.registerTool(
    "add_drafts",
    {
      title: "Add drafts",
      description: ADD_DRAFTS,
      inputSchema: z.strictObject({
        cards: z
          .array(
            z.strictObject({
              front: z.string().describe("The question or term."),
              back: z.string().describe("The answer."),
              tag: z
                .string()
                .optional()
                .describe("The full path of one existing tag, such as cs/databases/indexing."),
              priority: z
                .enum(PRIORITIES)
                .optional()
                .describe("high, medium or low. Medium when left out."),
            }),
          )
          .min(1),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    ({ cards }) =>
      answer(async () => {
        const saved = await addCards(env.DB, cards.map(parseDraft), "draft");
        return json(saved.map(showDraft));
      }),
  );

  server.registerTool(
    "list_drafts",
    {
      title: "List drafts",
      description:
        "List every flashcard draft waiting for approval in Retain, newest first, with its ID, front, back, tag and priority. Includes drafts from earlier chats and ones the user wrote in the app. Cards that are already approved are in list_cards.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      answer(async () => {
        const drafts = await listDrafts(env.DB);
        return drafts.length > 0 ? json(drafts.map(showDraft)) : text("There are no drafts.");
      }),
  );

  server.registerTool(
    "list_cards",
    {
      title: "List cards",
      description: LIST_CARDS,
      inputSchema: z.strictObject({
        tag: z
          .string()
          .optional()
          .describe(
            "The full path of one existing tag, such as cs/databases. Includes every tag nested under it. Leave out for all cards.",
          ),
        after: z
          .string()
          .optional()
          .describe(
            "Where to continue, exactly as the last page gave it. Keep the same tag. Leave out for the first page.",
          ),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ tag, after }) =>
      answer(async () => {
        if (tag !== undefined && !(await loadTags(env.DB)).includes(tag)) {
          throw new InvalidTag(`No such tag: ${tag}. Look it up with list_tags.`);
        }
        const all = await listCards(env.DB);
        const cards =
          tag === undefined
            ? all
            : all.filter(({ tags }) => tags.some((own) => isWithinTag(own, tag)));
        if (cards.length === 0 && after === undefined) {
          return text(tag === undefined ? "There are no cards yet." : `There are no cards under ${tag}.`);
        }
        return text(await showPage(cards, after));
      }),
  );

  server.registerTool(
    "edit_draft",
    {
      title: "Edit a draft",
      description:
        "Change one flashcard draft in Retain. Edit only a draft the user pointed to, and change only what they asked for. The old text can't be brought back. Fields left out stay as they are. The ID comes from add_drafts or list_drafts. Only the user can approve a draft, in the app.",
      inputSchema: z.strictObject({
        id: z.string(),
        front: z.string().optional(),
        back: z.string().optional(),
        tag: z
          .string()
          .nullable()
          .optional()
          .describe("The full path of one existing tag, or null to remove the tag."),
        priority: z.enum(PRIORITIES).optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    ({ id, tag, ...fields }) =>
      answer(async () => {
        const tags = tag === undefined ? {} : { tags: tag === null ? [] : [tag] };
        const changes = parseCardChanges({ ...fields, ...tags });
        return json(showDraft(await updateCard(env.DB, id, changes, "draft")));
      }),
  );

  server.registerTool(
    "discard_draft",
    {
      title: "Discard a draft",
      description:
        "Permanently delete one flashcard draft from Retain. This can't be undone. Discard only a draft the user pointed to. The ID comes from add_drafts or list_drafts.",
      inputSchema: z.strictObject({ id: z.string() }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    ({ id }) =>
      answer(async () => {
        await deleteCard(env.DB, id, "draft");
        return text("Discarded.");
      }),
  );

  return server;
}

/** Answers one request from a connected Claude. Nothing is kept between requests. */
export const answerClaude = (request: Request, env: Env): Promise<Response> =>
  createMcpHandler(() => serverFor(env)).fetch(request);
