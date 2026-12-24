import type { Card } from "../../shared/cards.ts";
import { dayOf, nextStrength, type Rating, type Review } from "../../shared/review.ts";
import { pickCard } from "./pick.ts";

export interface ReviewState {
  /** The card on screen, or null when none are left. */
  currentId: string | null;
  /** Goes up with every pick, so the same card shown again counts as a new turn. */
  turn: number;
  /** Whether ratings are waiting after a failed save. */
  saveFailed: boolean;
}

/** Saves a review. Returns once it is saved or can never be, and throws when it is worth another try. */
export type SendReview = (cardId: string, review: Review) => Promise<void>;

/** One run of the unfiltered review. It outlives the screen, so leaving and returning keeps its place. */
export class ReviewSession {
  #state: ReviewState = { currentId: null, turn: 0, saveFailed: false };
  readonly #listeners = new Set<() => void>();
  #cards: Card[] = [];
  /** Ratings made here, laid over loaded cards that may be older than them. */
  readonly #rated = new Map<string, Pick<Card, "strength" | "lastReviewedAt">>();
  #newNext = true;
  #lastId: string | null = null;
  /** The day on which the user chose Go again. */
  #repeatsDay: string | null = null;
  readonly #queue: { cardId: string; review: Review }[] = [];
  #sending = false;

  constructor(
    private readonly send: SendReview,
    private readonly now: () => number = Date.now,
    private readonly random: () => number = Math.random,
  ) {}

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  readonly getState = () => this.#state;

  /** Takes freshly loaded cards. Keeps the current card unless it is gone. */
  setCards(cards: Card[]): void {
    this.#cards = cards.map((card) => {
      const rated = this.#rated.get(card.id);
      return rated && rated.lastReviewedAt! > (card.lastReviewedAt ?? 0)
        ? { ...card, ...rated }
        : card;
    });
    if (!this.#current()) this.#pick();
  }

  rate(rating: Rating): void {
    const card = this.#current();
    if (!card) return;
    const reviewedAt = this.now();
    const rated = { strength: nextStrength(card.strength, rating), lastReviewedAt: reviewedAt };
    this.#rated.set(card.id, rated);
    this.#cards = this.#cards.map((each) => (each === card ? { ...card, ...rated } : each));
    this.#queue.push({ cardId: card.id, review: { rating, reviewedAt, day: dayOf(reviewedAt) } });
    this.#pick();
    void this.sendWaiting();
  }

  /** Allows repeats until the day ends. */
  goAgain(): void {
    // A new day may have started since the screen said that no cards were left.
    this.#pick();
    if (this.#current()) return;
    this.#repeatsDay = dayOf(this.now());
    this.#pick();
  }

  /** Sends the waiting ratings one at a time, in order. Stops at the first that fails. */
  async sendWaiting(): Promise<void> {
    if (this.#sending) return;
    this.#sending = true;
    this.#update({ saveFailed: false });
    try {
      while (this.#queue[0]) {
        await this.send(this.#queue[0].cardId, this.#queue[0].review);
        this.#queue.shift();
      }
    } catch {
      this.#update({ saveFailed: true });
    } finally {
      this.#sending = false;
    }
  }

  #current(): Card | undefined {
    return this.#cards.find(
      (card) => card.id === this.#state.currentId && card.state === "active",
    );
  }

  #pick(): void {
    const now = this.now();
    const card = pickCard(this.#cards, {
      now,
      repeats: this.#repeatsDay === dayOf(now),
      newNext: this.#newNext,
      lastId: this.#lastId,
      random: this.random,
    });
    if (card) {
      this.#newNext = card.lastReviewedAt !== null;
      this.#lastId = card.id;
      this.#update({ currentId: card.id, turn: this.#state.turn + 1 });
    } else {
      this.#update({ currentId: null });
    }
  }

  #update(changes: Partial<ReviewState>): void {
    const next = { ...this.#state, ...changes };
    const keys = Object.keys(changes) as (keyof ReviewState)[];
    if (keys.every((key) => next[key] === this.#state[key])) return;
    this.#state = next;
    for (const listener of this.#listeners) listener();
  }
}
