export const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** The states a card can be given. A draft only ever leaves its state. */
export const CARD_STATES = ["active", "archived"] as const;
export type CardState = (typeof CARD_STATES)[number];

export interface Card {
  id: string;
  front: string;
  back: string;
  priority: Priority;
  /** The full path of its tag, such as "cs/databases/indexing". Only older cards can have several. */
  tags: string[];
  state: CardState | "draft";
  strength: number;
  /** Milliseconds since 1970, or null for a card that was never reviewed. */
  lastReviewedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface NewCard {
  front: string;
  back: string;
  priority?: Priority;
  tags?: string[];
}

export type CardChanges = Partial<
  Pick<Card, "front" | "back" | "priority" | "tags"> & { state: CardState }
>;

export class InvalidCard extends Error {}

export const isPriority = (value: unknown): value is Priority =>
  PRIORITIES.includes(value as Priority);

export const isCardState = (value: unknown): value is CardState =>
  CARD_STATES.includes(value as CardState);

/** Trims each level of a tag path. Throws InvalidCard when a level is empty. */
export function normalizeTag(tag: string): string {
  const levels = tag.split("/").map((level) => level.trim());
  if (levels.includes("")) throw new InvalidCard(`Tag "${tag}" has an empty level`);
  return levels.join("/");
}

function parseText(field: string, value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new InvalidCard(`${field} is required`);
  }
  return value.trim();
}

function parsePriority(value: unknown): Priority {
  if (!isPriority(value)) throw new InvalidCard("priority must be high, medium or low");
  return value;
}

function parseTags(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((tag) => typeof tag === "string")) {
    throw new InvalidCard("tags must be a list of text");
  }
  if (value.length > 1) throw new InvalidCard("A card has one tag at most");
  return value.map(normalizeTag);
}

function parseState(value: unknown): CardState {
  if (!isCardState(value)) throw new InvalidCard("state must be active or archived");
  return value;
}

function parseFields(input: unknown, allowed: string[]): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new InvalidCard("Expected a card");
  }
  const unknown = Object.keys(input).find((field) => !allowed.includes(field));
  if (unknown !== undefined) throw new InvalidCard(`${unknown} can't be set`);
  return input as Record<string, unknown>;
}

export function parseNewCard(input: unknown): Required<NewCard> {
  const fields = parseFields(input, ["front", "back", "priority", "tags"]);
  return {
    front: parseText("front", fields.front),
    back: parseText("back", fields.back),
    priority: fields.priority === undefined ? "medium" : parsePriority(fields.priority),
    tags: fields.tags === undefined ? [] : parseTags(fields.tags),
  };
}

export function parseCardChanges(input: unknown): CardChanges {
  const fields = parseFields(input, ["front", "back", "priority", "tags", "state"]);
  const changes: CardChanges = {};
  if (fields.front !== undefined) changes.front = parseText("front", fields.front);
  if (fields.back !== undefined) changes.back = parseText("back", fields.back);
  if (fields.priority !== undefined) changes.priority = parsePriority(fields.priority);
  if (fields.tags !== undefined) changes.tags = parseTags(fields.tags);
  if (fields.state !== undefined) changes.state = parseState(fields.state);
  if (Object.keys(changes).length === 0) throw new InvalidCard("Nothing to change");
  return changes;
}
