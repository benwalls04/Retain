import type { Card, CardState, Priority } from "../shared/cards.ts";
import {
  isWithinTag,
  lastLevel,
  moveTags,
  showPath,
  type TagMoves,
} from "../shared/tags.ts";

/** Which cards to show. An empty list sets no limit. */
export interface CardFilter {
  tags: string[];
  priorities: Priority[];
  states: CardState[];
}

export const noFilter: CardFilter = { tags: [], priorities: [], states: [] };

export const isFiltering = ({ tags, priorities, states }: CardFilter): boolean =>
  tags.length + priorities.length + states.length > 0;

const sameChoices = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((choice) => b.includes(choice));

/** Whether two filters have the same choices, in any order. */
export const isSameFilter = (a: CardFilter, b: CardFilter): boolean =>
  sameChoices(a.tags, b.tags) &&
  sameChoices(a.priorities, b.priorities) &&
  sameChoices(a.states, b.states);

/** Ticks a tag, or unticks it. A tick includes everything under the tag, so none is needed there. */
export const toggleTag = (chosen: string[], tag: string): string[] =>
  chosen.includes(tag)
    ? chosen.filter((other) => other !== tag)
    : [...chosen.filter((other) => !isWithinTag(other, tag) && !isWithinTag(tag, other)), tag];

/** Tags chosen before a rename or delete, as they are after it. Leaves out the deleted one. */
export const followTags = (chosen: string[], moves: TagMoves, deleted?: string): string[] =>
  moveTags(
    chosen.filter((tag) => tag !== deleted),
    moves,
  );

/** Any choice within a group is enough, and every group has to match. */
export const matchesFilter = (card: Card, { tags, priorities, states }: CardFilter): boolean =>
  (tags.length === 0 || card.tags.some((tag) => tags.some((chosen) => isWithinTag(tag, chosen)))) &&
  (priorities.length === 0 || priorities.includes(card.priority)) &&
  (states.length === 0 || states.some((state) => state === card.state));

/** iPhones type curly quotes and laptops straight ones, so both count as the same. */
const simplify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');

export function matchesSearch(card: Card, search: string): boolean {
  const text = simplify(search.trim());
  return simplify(card.front).includes(text) || simplify(card.back).includes(text);
}

/** The last level, or the full path when another tag has the same last level. */
export const shortName = (tag: string, tags: string[]): string =>
  tags.some((other) => other !== tag && lastLevel(other) === lastLevel(tag))
    ? showPath(tag)
    : lastLevel(tag);
