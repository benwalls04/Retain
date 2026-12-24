import type { Card } from "./cards.ts";
import { DAY_START_HOUR, MAX_STRENGTH } from "./review-numbers.ts";

export const RATINGS = ["forgot", "got-it"] as const;
export type Rating = (typeof RATINGS)[number];

export interface Review {
  rating: Rating;
  /** Milliseconds since 1970. Also identifies the review, so sending it twice counts once. */
  reviewedAt: number;
  /** The user's local day, such as "2026-12-23". */
  day: string;
}

/** The API's answer to a review. */
export interface SavedReview {
  card: Card;
  /** How many reviews the review's day has now. */
  reviewCount: number;
}

export class InvalidReview extends Error {}

export const nextStrength = (strength: number, rating: Rating): number =>
  rating === "got-it" ? Math.min(strength + 1, MAX_STRENGTH) : 0;

/** The local day a time belongs to, such as "2026-12-23". Days start at 4 AM. */
export function dayOf(time: number): string {
  const date = new Date(time);
  // Compares the clock instead of subtracting hours, which would be off when the clocks change.
  if (date.getHours() < DAY_START_HOUR) date.setDate(date.getDate() - 1);
  const pad = (value: number, length: number) => String(value).padStart(length, "0");
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

export const isDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // An impossible day, such as February 30, is either invalid or moves to another date.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

export function parseReview(input: unknown): Review {
  const { rating, reviewedAt, day } = (input ?? {}) as Record<string, unknown>;
  if (!RATINGS.includes(rating as Rating)) {
    throw new InvalidReview("rating must be forgot or got-it");
  }
  if (!Number.isSafeInteger(reviewedAt) || (reviewedAt as number) <= 0) {
    throw new InvalidReview("reviewedAt must be a time in milliseconds");
  }
  if (!isDay(day)) throw new InvalidReview("day must be a date such as 2026-12-23");
  return { rating: rating as Rating, reviewedAt: reviewedAt as number, day };
}
