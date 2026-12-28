import { Hono } from "hono";
import { isCardState, parseCardChanges, parseNewCard } from "../shared/cards.ts";
import { MAX_STRENGTH } from "../shared/review-numbers.ts";
import { parseReview, type SavedReview } from "../shared/review.ts";
import { readJson } from "./json.ts";
import {
  addCards,
  deleteCard,
  listCards,
  listDrafts,
  toCard,
  updateCard,
  type CardRow,
} from "./store/cards.ts";

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

export const cards = new Hono<{ Bindings: Env }>();

cards.get("/", async (c) => {
  const state = c.req.query("state");
  if (state === "draft") return c.json(await listDrafts(c.env.DB));
  if (state !== undefined && !isCardState(state)) {
    return c.json({ error: "state must be active, archived or draft" }, 400);
  }
  return c.json(await listCards(c.env.DB, state));
});

cards.post("/", async (c) => {
  // An app left open from before RET-22 asks for a draft this way, which must not become active.
  if (c.req.query("state") !== undefined) return c.json({ error: "state can't be set" }, 400);
  const card = parseNewCard(await readJson(c.req));
  const [saved] = await addCards(c.env.DB, [card], "active");
  return c.json(saved, 201);
});

/** Saves a new draft under an id the app picked. Refused once the card is no longer a draft. */
cards.put("/:id", async (c) => {
  const id = c.req.param("id");
  if (!UUID.test(id)) return c.json({ error: "id must be a UUID" }, 400);
  const card = parseNewCard(await readJson(c.req));
  const [saved] = await addCards(c.env.DB, [{ ...card, id }], "draft");
  return c.json(saved);
});

cards.patch("/:id", async (c) => {
  const changes = parseCardChanges(await readJson(c.req));
  return c.json(await updateCard(c.env.DB, c.req.param("id"), changes));
});

/** With a state, deletes the card only while it is in that state. */
cards.delete("/:id", async (c) => {
  await deleteCard(c.env.DB, c.req.param("id"), c.req.query("state"));
  return c.body(null, 204);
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
