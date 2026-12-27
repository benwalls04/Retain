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
} from "../../shared/tags.ts";

export class NoSuchTag extends Error {
  override message = "No such tag";
}

export class TagNameTaken extends Error {
  override message = "There is already a tag with this name here";
}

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

function parseName(text: string): string {
  const name = cleanName(text);
  if (name === "") throw new InvalidTag("A tag needs a name");
  return name;
}

/**
 * Adds a tag inside `parent`, or at the top level when that is "". Gives back the existing tag
 * when there is one with this name.
 */
export async function createTag(
  db: D1Database,
  parent: string,
  text: string,
): Promise<{ tag: string; isNew: boolean }> {
  const name = parseName(text);
  const known = await loadTags(db);
  if (parent !== "" && !known.includes(parent)) throw new NoSuchTag();
  const existing = findChild(known, parent, name);
  if (existing !== undefined) return { tag: existing, isNew: false };
  if (depthOf(parent) >= MAX_LEVELS) {
    throw new InvalidTag(`Tags go at most ${MAX_LEVELS} levels deep`);
  }
  const tag = childTag(parent, name);
  await insertTags(db, [tag]).run();
  return { tag, isNew: true };
}

export async function renameTag(db: D1Database, tag: string, text: string): Promise<TagMoves> {
  const name = parseName(text);
  const known = await loadTags(db);
  if (!known.includes(tag)) throw new NoSuchTag();
  const moves = renameMoves(known, tag, name);
  if (!moves) throw new TagNameTaken();
  await saveMoves(db, moves);
  return moves;
}

export async function deleteTag(db: D1Database, tag: string): Promise<TagMoves> {
  const known = await loadTags(db);
  if (!known.includes(tag)) throw new NoSuchTag();
  const moves = deleteMoves(known, tag);
  await saveMoves(db, moves);
  return moves;
}
