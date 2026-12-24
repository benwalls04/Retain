import type { Card } from "../../shared/cards.ts";

export const DAY = 24 * 60 * 60 * 1000;
/** Noon on December 23, local time. */
export const NOON = new Date(2026, 11, 23, 12).getTime();

/** An active card, new unless given a review time. */
export const makeCard = (id: string, changes: Partial<Card> = {}): Card => ({
  id,
  front: `${id} front`,
  back: `${id} back`,
  priority: "medium",
  tags: [],
  state: "active",
  strength: 0,
  lastReviewedAt: null,
  createdAt: 1,
  updatedAt: 1,
  ...changes,
});
