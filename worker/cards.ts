import { Hono } from "hono";
import {
  isCardState,
  parseCardChanges,
  parseNewCard,
  type Card,
} from "../shared/cards.ts";
import { MAX_STRENGTH } from "../shared/review-numbers.ts";
import { parseReview, type SavedReview } from "../shared/review.ts";
import { readJson } from "./json.ts";
import { loadTags } from "./tags.ts";

interface CardRow {
  id: string;
  front: string;
  back: string;
  priority: Card["priority"];
  tags: string;
  state: Card["state"];
  strength: number;
  last_reviewed_at: number | null;
  created_at: number;
  updated_at: number;
}

const toCard = (row: CardRow): Card => ({
  id: row.id,
  front: row.front,
  back: row.back,
  priority: row.priority,
  tags: JSON.parse(row.tags),
  state: row.state,
  strength: row.strength,
  lastReviewedAt: row.last_reviewed_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/** Whether a card can have these tags. One may be gone since it was chosen on another device. */
const tagsExist = async (db: D1Database, tags: string[] | undefined): Promise<boolean> => {
  if (!tags?.length) return true;
  const known = await loadTags(db);
  return tags.every((tag) => known.includes(tag));
};

export const cards = new Hono<{ Bindings: Env }>();

cards.get("/", async (c) => {
  const state = c.req.query("state");
  if (state === "draft") {
    // Drafts saved together share a time, and rowid keeps the order they were written in.
    const { results } = await c.env.DB.prepare(
      "SELECT * FROM cards WHERE state = 'draft' ORDER BY created_at DESC, rowid",
    ).all<CardRow>();
    return c.json(results.map(toCard));
  }
  if (state !== undefined && !isCardState(state)) {
    return c.json({ error: "state must be active, archived or draft" }, 400);
  }
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM cards WHERE state IN (?1, ?2) ORDER BY created_at, id",
  )
    .bind(state ?? "active", state ?? "archived")
    .all<CardRow>();
  return c.json(results.map(toCard));
});

cards.post("/", async (c) => {
  const card = parseNewCard(await readJson(c.req));
  if (!(await tagsExist(c.env.DB, card.tags))) return c.json({ error: "No such tag" }, 409);
  const row = await c.env.DB.prepare(
    `INSERT INTO cards (id, front, back, priority, tags, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) RETURNING *`,
  )
    .bind(
      crypto.randomUUID(),
      card.front,
      card.back,
      card.priority,
      JSON.stringify(card.tags),
      Date.now(),
    )
    .first<CardRow>();
  return c.json(toCard(row!), 201);
});

cards.patch("/:id", async (c) => {
  const { tags, ...changes } = parseCardChanges(await readJson(c.req));
  if (!(await tagsExist(c.env.DB, tags))) return c.json({ error: "No such tag" }, 409);
  const columns: Record<string, string | number> = { ...changes, updated_at: Date.now() };
  if (tags) columns.tags = JSON.stringify(tags);
  // Column names come from parseCardChanges, never from the request.
  const assignments = Object.keys(columns).map((column) => `${column} = ?`);
  const row = await c.env.DB.prepare(
    `UPDATE cards SET ${assignments.join(", ")} WHERE id = ? RETURNING *`,
  )
    .bind(...Object.values(columns), c.req.param("id"))
    .first<CardRow>();
  return row ? c.json(toCard(row)) : c.json({ error: "No such card" }, 404);
});

/** With a state, deletes the card only while it is in that state. */
cards.delete("/:id", async (c) => {
  const { meta } = await c.env.DB.prepare(
    "DELETE FROM cards WHERE id = ?1 AND (?2 IS NULL OR state = ?2)",
  )
    .bind(c.req.param("id"), c.req.query("state") ?? null)
    .run();
  return meta.changes > 0 ? c.body(null, 204) : c.json({ error: "No such card" }, 404);
});

cards.post("/:id/reviews", async (c) => {
  const id = c.req.param("id");
  const { rating, reviewedAt, day } = parseReview(await readJson(c.req));
  // A batch saves all of it or none. Both writes skip a review the card already has, so sending
  // one twice counts once. The day goes first, because the card's update hides that check.
  // A late review, older than one from another device, counts for its day but leaves the card.
  const [, , found, counted] = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO days (date, review_count, goal)
       SELECT ?1, 1, (SELECT daily_goal FROM settings) FROM cards
       WHERE id = ?2 AND state = 'active' AND last_reviewed_at IS NOT ?3
       ON CONFLICT (date) DO UPDATE SET review_count = review_count + 1`,
    ).bind(day, id, reviewedAt),
    // The same rule as nextStrength.
    c.env.DB.prepare(
      `UPDATE cards
       SET strength = CASE ?1 WHEN 'got-it' THEN min(strength + 1, ?2) ELSE 0 END,
         last_reviewed_at = ?3
       WHERE id = ?4 AND state = 'active' AND (last_reviewed_at IS NULL OR last_reviewed_at < ?3)`,
    ).bind(rating, MAX_STRENGTH, reviewedAt, id),
    c.env.DB.prepare("SELECT * FROM cards WHERE id = ? AND state = 'active'").bind(id),
    c.env.DB.prepare("SELECT review_count FROM days WHERE date = ?").bind(day),
  ]);
  const row = found!.results[0] as CardRow | undefined;
  if (!row) return c.json({ error: "No such active card" }, 404);
  const { review_count } = (counted!.results[0] ?? { review_count: 0 }) as { review_count: number };
  const saved: SavedReview = { card: toCard(row), reviewCount: review_count };
  return c.json(saved);
});
