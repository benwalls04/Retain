import type { Card } from "../../shared/cards.ts";
import { streakOf, type Progress } from "../../shared/goal.ts";
import { dayOf, nextStrength, type Rating, type Review } from "../../shared/review.ts";
import { isFiltering, matchesFilter, noFilter, type CardFilter } from "../filters.ts";
import { isMissed, leftInRun, missedCards, pickCard } from "./pick.ts";

/** The two sides of Review: the endless or filtered review, and the cards last rated Forgot. */
export type ReviewList = "all" | "missed";

export interface ReviewState {
  list: ReviewList;
  /** How many cards are missed, with the one on screen. */
  missed: number;
  /** The card on screen, or null when none are left. */
  currentId: string | null;
  /** Goes up with every pick, so the same card shown again counts as a new turn. */
  turn: number;
  /** What the filtered review is narrowed to. Without any choices, the review is endless. */
  filter: CardFilter;
  /** Goes up whenever a filtered review starts or ends. */
  run: number;
  /** How many cards the filtered review has left, with the one on screen. */
  left: number;
  /** Whether the filtered review ended after at least one rating. */
  finished: boolean;
  /** Whether ratings are waiting after a failed save. */
  saveFailed: boolean;
  /** The latest known day's progress, with waiting ratings counted. Null until it is loaded. */
  progress: DayProgress | null;
  /** The streak to celebrate, from the rating that reached the goal until the user moves on. */
  celebration: number | null;
}

export interface DayProgress extends Progress {
  day: string;
}

/**
 * Saves a review. Returns its day's review count once it is saved, or nothing when it can never
 * be. Throws when it is worth another try.
 */
export type SendReview = (cardId: string, review: Review) => Promise<number | undefined>;

/** The endless review, any filtered review that interrupts it, and the missed cards. It outlives the screen, so leaving and returning keeps its place. */
export class ReviewSession {
  #state: ReviewState = {
    list: "all",
    missed: 0,
    currentId: null,
    turn: 0,
    filter: noFilter,
    run: 0,
    left: 0,
    finished: false,
    saveFailed: false,
    progress: null,
    celebration: null,
  };
  readonly #listeners = new Set<() => void>();
  #cards: Card[] = [];
  /** Ratings made here, laid over loaded cards that may be older than them. */
  readonly #rated = new Map<string, Pick<Card, "strength" | "lastReviewedAt">>();
  #newNext = true;
  #lastId: string | null = null;
  /** The day on which the user chose Go again. */
  #repeatsDay: string | null = null;
  /** The cards rated in this filtered review, which don't come back in it. */
  #runRated = new Set<string>();
  /** The endless review's card to return to after filtering, unless it is rated meanwhile. */
  #endlessId: string | null = null;
  /** The card to return to in All while Missed is shown, unless it is rated meanwhile. */
  #allId: string | null = null;
  readonly #queue: { cardId: string; review: Review }[] = [];
  #sending = false;
  /** Progress as saved on the server, without the waiting ratings. */
  #saved: DayProgress | null = null;
  /** Ratings made before their day's progress was known. */
  #uncounted = { day: "", ratings: 0 };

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
    else this.#update({ left: this.#countLeft(), missed: missedCards(this.#cards).length });
  }

  /** Switches between All and Missed. All keeps its place. */
  showList(list: ReviewList): void {
    if (list === this.#state.list) return;
    if (list === "missed") this.#allId = this.#state.currentId;
    this.#update({ list, currentId: null });
    if (list === "all") this.#returnTo(this.#allId);
    else this.#pick();
  }

  /**
   * Starts a filtered review of every matching card, even when the filter is the same as before.
   * Without any choices, returns to the endless review.
   */
  applyFilter(filter: CardFilter): void {
    const wasFiltering = isFiltering(this.#state.filter);
    if (!wasFiltering && !isFiltering(filter)) return;
    if (!wasFiltering) this.#endlessId = this.#state.currentId;
    this.#runRated = new Set();
    this.#update({ filter, run: this.#state.run + 1, currentId: null });
    this.#returnTo(isFiltering(filter) ? null : this.#endlessId);
  }

  /** Follows a renamed or deleted tag, without starting over unless nothing is left to filter by. */
  updateFilter(change: (filter: CardFilter) => CardFilter): void {
    const { filter } = this.#state;
    if (!isFiltering(filter)) return;
    const changed = change(filter);
    if (isFiltering(changed)) {
      this.#update({ filter: changed });
    } else if (this.#state.list === "missed") {
      // Only All's place changes, not the card on screen.
      this.#allId = this.#endlessId;
      this.#runRated = new Set();
      this.#update({ filter: changed, run: this.#state.run + 1 });
    } else {
      this.applyFilter(changed);
    }
  }

  /** Takes freshly loaded progress. */
  setProgress(progress: DayProgress): void {
    const known = this.#saved?.day === progress.day ? this.#saved : null;
    // While ratings are being sent, the loaded count may already include one of them. The count
    // known before is right. Without one, progress waits for the last answer, which updates it.
    const waiting = this.#waitingOn(progress.day) > 0;
    if (waiting && !known) return;
    this.#saved = waiting ? { ...progress, reviewCount: known!.reviewCount } : progress;
    this.#updateProgress();
    if (known || this.#uncounted.day !== progress.day) return;
    this.#celebrateIfReached(progress.reviewCount - this.#uncounted.ratings);
  }

  rate(rating: Rating): void {
    const card = this.#current();
    if (!card) return;
    const reviewedAt = this.now();
    const rated = { strength: nextStrength(card.strength, rating), lastReviewedAt: reviewedAt };
    this.#rated.set(card.id, rated);
    this.#cards = this.#cards.map((each) => (each === card ? { ...card, ...rated } : each));
    this.#queue.push({ cardId: card.id, review: { rating, reviewedAt, day: dayOf(reviewedAt) } });
    this.#countRating(dayOf(reviewedAt));
    const { filter, list } = this.#state;
    // In All, the card on screen belongs to the run even when an edit stopped it from matching.
    if (isFiltering(filter) && (list === "all" || matchesFilter(card, filter))) {
      this.#runRated.add(card.id);
    }
    this.#lastId = card.id;
    if (card.id === this.#endlessId) this.#endlessId = null;
    if (card.id === this.#allId) this.#allId = null;
    this.#pick();
    void this.sendWaiting();
  }

  /** Leaves the celebration for the next card. */
  endCelebration(): void {
    this.#update({ celebration: null });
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
        const { cardId, review } = this.#queue[0];
        const reviewCount = await this.send(cardId, review);
        this.#queue.shift();
        if (this.#saved?.day === review.day && reviewCount !== undefined) {
          this.#saved = { ...this.#saved, reviewCount };
        }
        this.#updateProgress();
      }
    } catch {
      this.#update({ saveFailed: true });
    } finally {
      this.#sending = false;
    }
  }

  #waitingOn(day: string): number {
    return this.#queue.filter(({ review }) => review.day === day).length;
  }

  #updateProgress(): void {
    const saved = this.#saved;
    if (!saved) return;
    const progress = { ...saved, reviewCount: saved.reviewCount + this.#waitingOn(saved.day) };
    this.#update({ progress });
  }

  /** Call right after a rating is added to the queue. */
  #countRating(day: string): void {
    if (this.#saved?.day === day) {
      const before = this.#state.progress!.reviewCount;
      this.#updateProgress();
      this.#celebrateIfReached(before);
    } else {
      const ratings = this.#uncounted.day === day ? this.#uncounted.ratings : 0;
      this.#uncounted = { day, ratings: ratings + 1 };
    }
  }

  /** Celebrates when ratings made here took the count from below the goal to it. */
  #celebrateIfReached(before: number): void {
    const progress = this.#state.progress!;
    if (before < progress.goal && progress.reviewCount >= progress.goal) {
      this.#update({ celebration: streakOf(progress) });
    }
  }

  #current(): Card | undefined {
    const card = this.#activeCard(this.#state.currentId);
    // Getting a card right on another device takes it out of Missed.
    return card && this.#state.list === "missed" && !isMissed(card) ? undefined : card;
  }

  #activeCard(id: string | null): Card | undefined {
    return this.#cards.find((card) => card.id === id && card.state === "active");
  }

  #leftInRun(): Card[] {
    const { filter } = this.#state;
    return isFiltering(filter) ? leftInRun(this.#cards, filter, this.#runRated) : [];
  }

  /** The card on screen counts even when an edit stopped it from matching. */
  #countLeft(): number {
    if (!isFiltering(this.#state.filter)) return 0;
    const { currentId } = this.#state;
    const others = this.#leftInRun().filter(({ id }) => id !== currentId);
    return others.length + (this.#current() ? 1 : 0);
  }

  /** Puts a card on screen for a new turn, or nothing when none are left. */
  #show(card: Card | undefined): void {
    const { turn } = this.#state;
    this.#update({ currentId: card?.id ?? null, turn: card ? turn + 1 : turn });
    this.#update({
      left: this.#countLeft(),
      finished: !card && this.#runRated.size > 0,
      missed: missedCards(this.#cards).length,
    });
  }

  /** Shows a card that was interrupted, or the next one if it was rated or is gone. */
  #returnTo(id: string | null): void {
    const card = this.#activeCard(id);
    if (!card) return this.#pick();
    this.#lastId = card.id;
    this.#show(card);
  }

  #pick(): void {
    if (this.#state.list === "missed") return this.#show(missedCards(this.#cards)[0]);
    if (isFiltering(this.#state.filter)) return this.#show(this.#leftInRun()[0]);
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
    }
    this.#show(card);
  }

  #update(changes: Partial<ReviewState>): void {
    const next = { ...this.#state, ...changes };
    const keys = Object.keys(changes) as (keyof ReviewState)[];
    if (keys.every((key) => next[key] === this.#state[key])) return;
    this.#state = next;
    for (const listener of this.#listeners) listener();
  }
}
