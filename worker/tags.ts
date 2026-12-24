import { Hono } from "hono";
import {
  childTag,
  cleanName,
  deleteMoves,
  depthOf,
  findChild,
  InvalidTag,
  MAX_LEVELS,
  renameMoves,
  withParents,
  type TagMoves,
} from "../shared/tags.ts";
import { readJson } from "./json.ts";

/**
 * Every tag, in the order of the tree. Counts the tags on cards too, because a card saved while
 * the migration was being deployed may have one that isn't in the table.
 */
export async function loadTags(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT path FROM tags UNION SELECT value FROM cards, json_each(cards.tags)")
    .all<{ path: string }>();
  return withParents(results.map(({ path }) => path));
}

const insertTags = (db: D1Database, tags: string[]) =>
  db
    .prepare("INSERT OR IGNORE INTO tags (path) SELECT value FROM json_each(?)")
    .bind(JSON.stringify(withParents(tags)));

/** Moves the cards and the tags together. A batch saves all of it or none. */
async function saveMoves(db: D1Database, moves: TagMoves): Promise<void> {
  if (moves.length === 0) return;
  const pairs = JSON.stringify(moves);
  await db.batch([
    db
      .prepare(
        `WITH moves AS (
           SELECT json_extract(value, '$[0]') AS old, json_extract(value, '$[1]') AS new
           FROM json_each(?1)
         )
         UPDATE cards SET updated_at = ?2, tags = (
           SELECT json_group_array(DISTINCT coalesce(new, value))
           FROM json_each(cards.tags) LEFT JOIN moves ON old = value
           WHERE coalesce(new, value) <> ''
         )
         WHERE EXISTS (SELECT 1 FROM json_each(cards.tags) JOIN moves ON old = value)`,
      )
      .bind(pairs, Date.now()),
    db
      .prepare("DELETE FROM tags WHERE path IN (SELECT json_extract(value, '$[0]') FROM json_each(?))")
      .bind(pairs),
    insertTags(
      db,
      moves.map(([, to]) => to),
    ),
  ]);
}

async function readFields(request: { json(): Promise<unknown> }, ...names: string[]) {
  const body = (await readJson(request)) as Record<string, unknown> | null | undefined;
  return names.map((name) => {
    const value = body?.[name];
    if (typeof value !== "string") throw new InvalidTag(`${name} must be text`);
    return value;
  });
}

function parseName(text: string): string {
  const name = cleanName(text);
  if (name === "") throw new InvalidTag("A tag needs a name");
  return name;
}

export const tags = new Hono<{ Bindings: Env }>();

tags.get("/", async (c) => c.json(await loadTags(c.env.DB)));

/** Adds a tag inside `parent`, or at the top level when that is "". Answers with its path. */
tags.post("/", async (c) => {
  const [parent, text] = (await readFields(c.req, "parent", "name")) as [string, string];
  const name = parseName(text);
  const known = await loadTags(c.env.DB);
  if (parent !== "" && !known.includes(parent)) return c.json({ error: "No such tag" }, 404);
  const existing = findChild(known, parent, name);
  if (existing !== undefined) return c.json({ tag: existing });
  if (depthOf(parent) >= MAX_LEVELS) {
    throw new InvalidTag(`Tags go at most ${MAX_LEVELS} levels deep`);
  }
  const tag = childTag(parent, name);
  await insertTags(c.env.DB, [tag]).run();
  return c.json({ tag }, 201);
});

tags.patch("/", async (c) => {
  const [tag, text] = (await readFields(c.req, "tag", "name")) as [string, string];
  const name = parseName(text);
  const known = await loadTags(c.env.DB);
  if (!known.includes(tag)) return c.json({ error: "No such tag" }, 404);
  const moves = renameMoves(known, tag, name);
  if (!moves) return c.json({ error: "There is already a tag with this name here" }, 409);
  await saveMoves(c.env.DB, moves);
  return c.json({ moves });
});

tags.delete("/", async (c) => {
  const tag = c.req.query("tag") ?? "";
  const known = await loadTags(c.env.DB);
  if (!known.includes(tag)) return c.json({ error: "No such tag" }, 404);
  const moves = deleteMoves(known, tag);
  await saveMoves(c.env.DB, moves);
  return c.json({ moves });
});
