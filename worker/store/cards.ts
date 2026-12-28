import type { Card, CardChanges, CardState, NewCard } from "../../shared/cards.ts";
import { loadTags } from "./tags.ts";

export interface CardRow {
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

export const toCard = (row: CardRow): Card => ({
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

export class NoSuchCard extends Error {
  override message = "No such card";
}

/** A card was given a tag that doesn't exist. */
export class CardTagMissing extends Error {
  override message = "No such tag";
  readonly tags: string[];

  constructor(tags: string[]) {
    super();
    this.tags = tags;
  }
}

/** Refuses tags that don't exist. One may be gone since it was chosen on another device. */
async function checkTags(db: D1Database, tags: string[]): Promise<void> {
  if (tags.length === 0) return;
  const known = await loadTags(db);
  const missing = new Set(tags.filter((tag) => !known.includes(tag)));
  if (missing.size > 0) throw new CardTagMissing([...missing]);
}

/** The active and archived cards, or only those in one state. */
export async function listCards(db: D1Database, state?: CardState): Promise<Card[]> {
  const { results } = await db
    .prepare("SELECT * FROM cards WHERE state IN (?1, ?2) ORDER BY created_at, id")
    .bind(state ?? "active", state ?? "archived")
    .all<CardRow>();
  return results.map(toCard);
}

export async function listDrafts(db: D1Database): Promise<Card[]> {
  // Drafts saved together share a time, and rowid keeps the order they were written in.
  const { results } = await db
    .prepare("SELECT * FROM cards WHERE state = 'draft' ORDER BY created_at DESC, rowid")
    .all<CardRow>();
  return results.map(toCard);
}

/**
 * Adds at least one card, in the order given. A batch saves all of them or none. A card given the
 * id of a draft replaces its text, tag and priority, so sending a new draft twice adds it once.
 */
export async function addCards(
  db: D1Database,
  cards: (Required<NewCard> & { id?: string })[],
  state: "active" | "draft",
): Promise<Card[]> {
  await checkTags(
    db,
    cards.flatMap(({ tags }) => tags),
  );
  const now = Date.now();
  const insert = db.prepare(
    `INSERT INTO cards (id, front, back, priority, tags, state, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
     ON CONFLICT (id) DO UPDATE
     SET front = excluded.front, back = excluded.back, priority = excluded.priority,
       tags = excluded.tags, updated_at = excluded.updated_at
     WHERE state = 'draft' AND excluded.state = 'draft'
     RETURNING *`,
  );
  const saved = await db.batch<CardRow>(
    cards.map(({ id = crypto.randomUUID(), front, back, priority, tags }) =>
      insert.bind(id, front, back, priority, JSON.stringify(tags), state, now),
    ),
  );
  return saved.map(({ results: [row] }) => {
    if (!row) throw new NoSuchCard();
    return toCard(row);
  });
}

/** With `onlyIn`, changes the card only while it is in that state. */
export async function updateCard(
  db: D1Database,
  id: string,
  { tags, ...changes }: CardChanges,
  onlyIn?: Card["state"],
): Promise<Card> {
  await checkTags(db, tags ?? []);
  const columns: Record<string, string | number> = { ...changes, updated_at: Date.now() };
  if (tags) columns.tags = JSON.stringify(tags);
  // The keys become column names, so `changes` must come from parseCardChanges, never straight from a request.
  const assignments = Object.keys(columns).map((column) => `${column} = ?`);
  const row = await db
    .prepare(
      `UPDATE cards SET ${assignments.join(", ")}
       WHERE id = ? AND state = coalesce(?, state) RETURNING *`,
    )
    .bind(...Object.values(columns), id, onlyIn ?? null)
    .first<CardRow>();
  if (!row) throw new NoSuchCard();
  return toCard(row);
}

/** With `onlyIn`, deletes the card only while it is in that state. */
export async function deleteCard(db: D1Database, id: string, onlyIn?: string): Promise<void> {
  const { meta } = await db
    .prepare("DELETE FROM cards WHERE id = ? AND state = coalesce(?, state)")
    .bind(id, onlyIn ?? null)
    .run();
  if (meta.changes === 0) throw new NoSuchCard();
}
