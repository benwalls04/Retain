import { isDay } from "./review.ts";

/** How far the buttons in Settings move the goal, and how low and high they go. */
export const GOAL_STEP = 5;
export const LOWEST_GOAL = 5;
export const HIGHEST_GOAL = 200;

/** A day with at least one review. A day without any has no record. */
export interface DayRecord {
  /** The local day, such as "2026-12-23". */
  date: string;
  reviewCount: number;
  /** The goal in force that day. */
  goal: number;
}

export interface Progress {
  goal: number;
  reviewCount: number;
  /** The streak up to the day before, so the app can add this day the moment its goal is met. */
  earlierStreak: number;
}

export interface GoalChange {
  goal: number;
  /** The user's local day, whose record also takes the new goal. */
  day: string;
}

export class InvalidGoal extends Error {}

function dayBefore(day: string): string {
  // Whole days in UTC, so clock changes don't matter.
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** The number of days in a row, ending the day before this one, that met their goal. */
export function streakBefore(day: string, records: DayRecord[]): number {
  const met = new Set(
    records.filter(({ reviewCount, goal }) => reviewCount >= goal).map(({ date }) => date),
  );
  let streak = 0;
  for (let date = dayBefore(day); met.has(date); date = dayBefore(date)) streak++;
  return streak;
}

/** The streak to show, which includes the day itself once its goal is met. */
export const streakOf = ({ goal, reviewCount, earlierStreak }: Progress): number =>
  earlierStreak + (reviewCount >= goal ? 1 : 0);

export function parseDay(value: unknown): string {
  if (!isDay(value)) throw new InvalidGoal("day must be a date such as 2026-12-23");
  return value;
}

export function parseGoalChange(input: unknown): GoalChange {
  const { goal, day } = (input ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(goal) || (goal as number) < 1 || (goal as number) > HIGHEST_GOAL) {
    throw new InvalidGoal(`goal must be a whole number from 1 to ${HIGHEST_GOAL}`);
  }
  return { goal: goal as number, day: parseDay(day) };
}
