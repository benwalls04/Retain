// A tag is a path, such as "cs/databases/indexing". The empty path stands for "All cards".

/** How deep new tags can go. Older ones may be deeper. */
export const MAX_LEVELS = 4;

export class InvalidTag extends Error {}

/** Where paths go when a tag is renamed or deleted, as pairs of the old and the new path. */
export type TagMoves = [from: string, to: string][];

export const depthOf = (tag: string): number => (tag === "" ? 0 : tag.split("/").length);

export const parentOf = (tag: string): string => tag.split("/").slice(0, -1).join("/");

export const lastLevel = (tag: string): string => tag.split("/").at(-1)!;

export const childTag = (parent: string, name: string): string =>
  parent === "" ? name : `${parent}/${name}`;

/** Whether a tag is the other one or nested under it. */
export const isWithinTag = (tag: string, other: string): boolean =>
  tag === other || tag.startsWith(`${other}/`);

/** A tag as shown to the user, such as "cs > databases". */
export const showPath = (tag: string): string =>
  tag === "" ? "All cards" : tag.replaceAll("/", " > ");

/** The name to store for typed text. Empty when nothing is left of it. */
export const cleanName = (text: string): string =>
  text.normalize("NFC").toLowerCase().replace(/[>/\s]+/g, " ").trim();

/** Level by level, so that a tag is followed by everything nested under it. */
function compareTags(a: string, b: string): number {
  const [first, second] = [a.split("/"), b.split("/")];
  for (let level = 0; level < Math.min(first.length, second.length); level++) {
    const [x, y] = [first[level]!, second[level]!];
    if (x !== y) return x.localeCompare(y) || (x < y ? -1 : 1);
  }
  return first.length - second.length;
}

/** These tags and every level above them, once each, in the order of the tree. */
export function withParents(tags: Iterable<string>): string[] {
  const all = new Set<string>();
  for (const tag of tags) {
    for (let level = tag; level !== ""; level = parentOf(level)) all.add(level);
  }
  return [...all].sort(compareTags);
}

/** The tag directly inside `parent` with this name. Capitals make no difference. */
export function findChild(tags: string[], parent: string, name: string): string | undefined {
  const exact = childTag(parent, name);
  if (tags.includes(exact)) return exact;
  return tags.find(
    (tag) =>
      tag !== "" &&
      parentOf(tag) === parent &&
      lastLevel(tag).toLowerCase() === name.toLowerCase(),
  );
}

/** The tags whose own name contains the text, with the levels above them. */
export function searchTags(tags: string[], text: string): string[] {
  const query = text.trim().toLowerCase();
  if (query === "") return tags;
  return withParents(tags.filter((tag) => lastLevel(tag).toLowerCase().includes(query)));
}

/** Moves a tag and everything under it to a new name. Null when a tag beside it has that name. */
export function renameMoves(tags: string[], tag: string, name: string): TagMoves | null {
  const parent = parentOf(tag);
  const others = tags.filter((other) => other !== tag);
  if (findChild(others, parent, name) !== undefined) return null;
  const renamed = childTag(parent, name);
  if (renamed === tag) return [];
  return tags
    .filter((other) => isWithinTag(other, tag))
    .map((other) => [other, renamed + other.slice(tag.length)]);
}

/**
 * Moves everything directly in a tag up one level. A tag that meets one with the same name
 * combines with it and takes its spelling.
 */
export function deleteMoves(tags: string[], tag: string): TagMoves {
  const staying = tags.filter((other) => !isWithinTag(other, tag));
  const moves = new Map([[tag, parentOf(tag)]]);
  // Parents come first, so each tag's parent has already moved.
  for (const inside of withParents(tags.filter((other) => isWithinTag(other, tag)))) {
    if (moves.has(inside) || !isWithinTag(inside, tag)) continue;
    const parent = moves.get(parentOf(inside))!;
    const name = lastLevel(inside);
    moves.set(inside, findChild(staying, parent, name) ?? childTag(parent, name));
  }
  return [...moves];
}

/** A card's tags after a rename or delete. Any that moved to "All cards" are gone. */
export function moveTags(tags: string[], moves: TagMoves): string[] {
  const to = new Map(moves);
  return [...new Set(tags.map((tag) => to.get(tag) ?? tag))].filter((tag) => tag !== "");
}
