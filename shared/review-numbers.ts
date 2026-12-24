// Every number behind picking and strength, in one place for tuning.

/** Got it raises strength one level at a time, up to this. */
export const MAX_STRENGTH = 5;

/** How much each priority counts toward a card's odds. */
export const PRIORITY_ODDS = { high: 4, medium: 2, low: 1 };

/** Each level of strength divides a card's odds by this. */
export const STRENGTH_DIVISOR = 2;

/** A more recent review counts as this long ago, so priority and strength still matter for repeats. */
export const MIN_DAYS_SINCE_REVIEW = 1;

/** The local hour at which a day starts. */
export const DAY_START_HOUR = 4;
