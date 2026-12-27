import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { parseNewCard } from "../shared/cards.ts";
import { addCards, CardTagMissing, listDrafts, NoSuchCard, updateCard } from "../worker/store/cards.ts";
import { createTag } from "../worker/store/tags.ts";

// Only what the API can't reach. The API tests cover the rest of these functions.

beforeEach(async () => {
  await env.DB.exec("DELETE FROM cards");
  await env.DB.exec("DELETE FROM tags");
});

const newCard = (front: string, tags: string[] = []) => parseNewCard({ front, back: "b", tags });

it("adds drafts together, in the order given and with one time", async () => {
  const { tag } = await createTag(env.DB, "", "cs");
  const fronts = ["one", "two", "three", "four", "five"];
  const added = await addCards(env.DB, fronts.map((front) => newCard(front, [tag])), "draft");
  expect(added.map(({ front }) => front)).toEqual(fronts);
  expect(new Set(added.map(({ createdAt }) => createdAt)).size).toBe(1);
  expect(added[0]).toMatchObject({ state: "draft", priority: "medium", tags: ["cs"] });
  expect(await listDrafts(env.DB)).toEqual(added);
});

it("adds none of the drafts when a tag is missing", async () => {
  await createTag(env.DB, "", "cs");
  const drafts = [newCard("one", ["cs"]), newCard("two", ["gone"])];
  await expect(addCards(env.DB, drafts, "draft")).rejects.toThrow(CardTagMissing);
  expect(await listDrafts(env.DB)).toEqual([]);
});

it("adds none of the drafts when one can't be saved", async () => {
  const broken = { ...newCard("two"), priority: "urgent" as "high" };
  await expect(addCards(env.DB, [newCard("one"), broken], "draft")).rejects.toThrow();
  expect(await listDrafts(env.DB)).toEqual([]);
});

it("edits a card limited to drafts only while it is one", async () => {
  const [draft] = await addCards(env.DB, [newCard("draft")], "draft");
  const [active] = await addCards(env.DB, [newCard("active")], "active");
  const edited = await updateCard(env.DB, draft!.id, { back: "new" }, "draft");
  expect(edited).toMatchObject({ front: "draft", back: "new", state: "draft" });
  await expect(updateCard(env.DB, active!.id, { back: "new" }, "draft")).rejects.toThrow(NoSuchCard);
  const row = await env.DB.prepare("SELECT back FROM cards WHERE id = ?").bind(active!.id).first();
  expect(row).toEqual({ back: "b" });
});
