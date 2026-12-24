import type { Card, CardState, Priority } from "../shared/cards.ts";
import { withParents } from "./tags.ts";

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

/** Whether a card's tag is the chosen one or nested under it. */
export const isWithinTag = (tag: string, chosen: string): boolean =>
  tag === chosen || tag.startsWith(`${chosen}/`);

/** Any choice within a group is enough, and every group has to match. */
export const matchesFilter = (card: Card, { tags, priorities, states }: CardFilter): boolean =>
  (tags.length === 0 || card.tags.some((tag) => tags.some((chosen) => isWithinTag(tag, chosen)))) &&
  (priorities.length === 0 || priorities.includes(card.priority)) &&
  (states.length === 0 || states.includes(card.state));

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

export const lastLevel = (tag: string): string => tag.split("/").at(-1)!;

export interface TagChoice {
  tag: string;
  /** The last level, or the full path when another tag has the same last level. */
  name: string;
}

/** The tags to offer: those on the cards, the levels above them, and any already chosen. */
export function tagChoices(cards: Card[], chosen: string[]): TagChoice[] {
  const inUse = withParents(cards.flatMap((card) => card.tags));
  const tags = [...new Set([...inUse, ...chosen])].sort((a, b) => a.localeCompare(b));
  const counts = new Map<string, number>();
  for (const tag of tags) counts.set(lastLevel(tag), (counts.get(lastLevel(tag)) ?? 0) + 1);
  return tags.map((tag) => ({
    tag,
    name: counts.get(lastLevel(tag)) === 1 ? lastLevel(tag) : tag,
  }));
}
