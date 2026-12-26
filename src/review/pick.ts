import { PRIORITIES, type Card } from "../../shared/cards.ts";
import {
  MIN_DAYS_SINCE_REVIEW,
  PRIORITY_ODDS,
  STRENGTH_DIVISOR,
} from "../../shared/review-numbers.ts";
import { dayOf } from "../../shared/review.ts";
import { matchesFilter, type CardFilter } from "../filters.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface PickOptions {
  now: number;
  /** Whether cards already rated today may come back. */
  repeats: boolean;
  /** Whether a new card goes before an older one. */
  newNext: boolean;
  /** The card just shown, which only comes back at once when it is the only one. */
  lastId: string | null;
  /** From 0 up to but not including 1, like Math.random. */
  random: () => number;
}

/** How likely an already reviewed card is to be picked, relative to the others. */
export function oddsOf(card: Card, now: number): number {
  const days = (now - (card.lastReviewedAt ?? now)) / DAY_MS;
  return (
    (PRIORITY_ODDS[card.priority] * Math.max(days, MIN_DAYS_SINCE_REVIEW)) /
    STRENGTH_DIVISOR ** card.strength
  );
}

function pickByOdds(cards: Card[], now: number, random: () => number): Card | undefined {
  const odds = cards.map((card) => oddsOf(card, now));
  let point = random() * odds.reduce((sum, each) => sum + each, 0);
  // Falls back to the last card in case rounding leaves the point just past the end.
  return cards.find((_, index) => (point -= odds[index]!) < 0) ?? cards.at(-1);
}

/** The next card to review, or undefined when none are left for the day. */
export function pickCard(cards: Card[], options: PickOptions): Card | undefined {
  const { now, repeats, newNext, lastId, random } = options;
  const today = dayOf(now);
  const allowed = cards.filter(
    ({ state, lastReviewedAt }) =>
      state === "active" &&
      (repeats || lastReviewedAt === null || dayOf(lastReviewedAt) !== today),
  );
  const others = allowed.filter((card) => card.id !== lastId);
  const pool = others.length > 0 ? others : allowed;

  const oldestNew = pool
    .filter((card) => card.lastReviewedAt === null)
    .reduce<Card | undefined>(
      (oldest, card) => (oldest && oldest.createdAt <= card.createdAt ? oldest : card),
      undefined,
    );
  const older = pickByOdds(
    pool.filter((card) => card.lastReviewedAt !== null),
    now,
    random,
  );
  return newNext ? (oldestNew ?? older) : (older ?? oldestNew);
}

/** Weakest first. Equal cards go by priority, then longest since reviewed, then oldest. */
const byWeakness = (a: Card, b: Card): number =>
  a.strength - b.strength ||
  PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) ||
  (a.lastReviewedAt ?? 0) - (b.lastReviewedAt ?? 0) ||
  a.createdAt - b.createdAt;

/** The cards still to come in a filtered review, in order. `rated` holds the ids it is done with. */
export const leftInRun = (cards: Card[], filter: CardFilter, rated: ReadonlySet<string>): Card[] =>
  cards
    .filter(
      (card) => card.state === "active" && !rated.has(card.id) && matchesFilter(card, filter),
    )
    .sort(byWeakness);

/** Whether a card's latest rating was Forgot. Only Forgot leaves a reviewed card at strength 0. */
export const isMissed = (card: Card): boolean =>
  card.state === "active" && card.lastReviewedAt !== null && card.strength === 0;

/** The missed cards, starting with the one missed longest ago. */
export const missedCards = (cards: Card[]): Card[] =>
  cards.filter(isMissed).sort((a, b) => a.lastReviewedAt! - b.lastReviewedAt!);
