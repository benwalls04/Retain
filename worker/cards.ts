import { Hono } from "hono";
import {
  isCardState,
  parseCardChanges,
  parseNewCard,
  type Card,
  type CardState,
} from "../shared/cards.ts";

interface CardRow {
  id: string;
  front: string;
  back: string;
  priority: Card["priority"];
  tags: string;
  state: CardState;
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

/** The request's JSON, or undefined when it isn't JSON, which the parsers refuse. */
const readJson = (request: { json(): Promise<unknown> }) => request.json().catch(() => undefined);

export const cards = new Hono<{ Bindings: Env }>();

cards.get("/", async (c) => {
  const state = c.req.query("state");
  if (state !== undefined && !isCardState(state)) {
    return c.json({ error: "state must be active or archived" }, 400);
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

cards.delete("/:id", async (c) => {
  const { meta } = await c.env.DB.prepare("DELETE FROM cards WHERE id = ?")
    .bind(c.req.param("id"))
    .run();
  return meta.changes > 0 ? c.body(null, 204) : c.json({ error: "No such card" }, 404);
});
