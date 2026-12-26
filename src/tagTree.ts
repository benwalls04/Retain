import { moveTags, parentOf, type TagMoves } from "../shared/tags.ts";

/** The tags that show on the tag page. Top-level ones always do. */
export function visibleTags(tags: string[], expanded: string[]): string[] {
  const open = new Set(["", ...expanded]);
  const shown = new Set([""]);
  // Parents come first, so it is already known whether a tag's parent shows.
  return tags.filter((tag) => {
    const parent = parentOf(tag);
    const shows = shown.has(parent) && open.has(parent);
    if (shows) shown.add(tag);
    return shows;
  });
}

/**
 * The expanded tags after a rename or delete. A tag that combined with an existing one leaves
 * that one as it was. `before` holds the tags from before the change.
 */
export function followExpanded(
  expanded: string[],
  moves: TagMoves,
  before: string[],
  deleted?: string,
): string[] {
  const moved = new Map(moves);
  const combined = (tag: string) => {
    const to = moved.get(tag);
    return to !== undefined && !moved.has(to) && before.includes(to);
  };
  return moveTags(
    expanded.filter((tag) => tag !== deleted && !combined(tag)),
    moves,
  );
}
