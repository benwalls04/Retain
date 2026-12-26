import { describe, expect, it } from "vitest";
import type { Card } from "../../shared/cards.ts";
import { noFilter } from "../../src/filters.ts";
import { leftInRun, missedCards, oddsOf, pickCard, type PickOptions } from "../../src/review/pick.ts";
import { DAY, makeCard, NOON } from "./helpers.ts";

const older = (id: string, daysAgo: number, changes: Partial<Card> = {}) =>
  makeCard(id, { lastReviewedAt: NOON - daysAgo * DAY, ...changes });

const pick = (cards: Card[], options: Partial<PickOptions> = {}) =>
  pickCard(cards, {
    now: NOON,
    repeats: false,
    newNext: false,
    lastId: null,
    random: () => 0,
    ...options,
  })?.id;

describe("odds", () => {
  const odds = (daysAgo: number, changes: Partial<Card> = {}) =>
    oddsOf(older("a", daysAgo, changes), NOON);

  it("counts high priority as 4, medium as 2 and low as 1", () => {
    expect(odds(1, { priority: "high" })).toBe(4);
    expect(odds(1, { priority: "medium" })).toBe(2);
    expect(odds(1, { priority: "low" })).toBe(1);
  });

  it("grows with the days since the last review, and counts less than one as one", () => {
    expect(odds(10)).toBe(10 * odds(1));
    expect(odds(0)).toBe(odds(1));
    expect(odds(0.5)).toBe(odds(1));
  });

  it("halves with each level of strength", () => {
    expect(odds(1, { strength: 1 })).toBe(odds(1) / 2);
    expect(odds(32, { strength: 5 })).toBe(odds(1));
  });
});

describe("picking an older card", () => {
  // Odds of 4, 6 and 10, so the shares of the random range end at 0.2, 0.5 and 1.
  const cards = [
    older("a", 1, { priority: "high" }),
    older("b", 3),
    older("c", 20, { strength: 2 }),
  ];

  it.each([
    [0, "a"],
    [0.19, "a"],
    [0.21, "b"],
    [0.49, "b"],
    [0.51, "c"],
    [0.999, "c"],
  ])("gives each card its share of the odds: %d picks %s", (random, id) => {
    expect(pick(cards, { random: () => random })).toBe(id);
  });

  it("skips cards reviewed since 4 AM, and allows ones from before it", () => {
    const at = (hour: number) => new Date(2026, 11, 23, hour).getTime();
    expect(pick([makeCard("a", { lastReviewedAt: at(4) })])).toBeUndefined();
    expect(pick([makeCard("a", { lastReviewedAt: at(3) })])).toBe("a");
  });

  it("skips cards that aren't active, even with repeats", () => {
    const archived = older("a", 9, { state: "archived" });
    expect(pick([archived])).toBeUndefined();
    expect(pick([archived], { repeats: true })).toBeUndefined();
  });
});

describe("new cards", () => {
  const cards = [
    older("old", 1),
    makeCard("newer", { createdAt: 3 }),
    makeCard("oldest", { createdAt: 2 }),
  ];

  it("come oldest first when it is their turn", () => {
    expect(pick(cards, { newNext: true })).toBe("oldest");
    expect(pick(cards, { newNext: false })).toBe("old");
  });

  it("go on alone when no older cards are left, and the other way around", () => {
    expect(pick(cards.slice(1), { newNext: false })).toBe("oldest");
    expect(pick(cards.slice(0, 1), { newNext: true })).toBe("old");
  });
});

describe("repeats", () => {
  const cards = [older("a", 0), older("b", 0)];

  it("bring back cards rated today", () => {
    expect(pick(cards)).toBeUndefined();
    expect(pick(cards, { repeats: true })).toBe("a");
  });

  it("never show a card twice in a row unless it is the only one", () => {
    expect(pick(cards, { repeats: true, lastId: "a" })).toBe("b");
    expect(pick(cards.slice(0, 1), { repeats: true, lastId: "a" })).toBe("a");
  });
});

describe("a filtered review", () => {
  const ids = (...args: Parameters<typeof leftInRun>) => leftInRun(...args).map(({ id }) => id);
  const none = new Set<string>();

  it("includes active cards that match, even when rated today, except those it is done with", () => {
    const cards = [
      older("nested", 3, { tags: ["cs/databases"] }),
      older("today", 0, { tags: ["cs"] }),
      makeCard("new", { tags: ["cooking", "cs"] }),
      older("done", 3, { tags: ["cs"] }),
      older("archived", 3, { tags: ["cs"], state: "archived" }),
      older("other", 3, { tags: ["css"] }),
      older("low", 3, { tags: ["cs"], priority: "low" }),
    ];
    const filter = { ...noFilter, tags: ["cs"] };
    expect(ids(cards, filter, new Set(["done"])).sort()).toEqual(["low", "nested", "new", "today"]);
    expect(ids(cards, { ...filter, priorities: ["low"] }, none)).toEqual(["low"]);
  });

  it("goes by strength, then priority, then time since review, then age", () => {
    const cards = [
      older("strong", 90, { strength: 2, priority: "high" }),
      older("low", 90, { priority: "low" }),
      older("recent", 1),
      older("long ago", 9),
      makeCard("newer", { createdAt: 3 }),
      makeCard("new", { createdAt: 2 }),
      older("high", 0, { priority: "high" }),
      older("weak", 0, { strength: 1, priority: "low" }),
    ];
    expect(ids(cards, noFilter, none)).toEqual([
      "high",
      "new",
      "newer",
      "long ago",
      "recent",
      "low",
      "weak",
      "strong",
    ]);
  });
});

describe("the missed cards", () => {
  it("are the active, reviewed ones with no strength, missed longest ago first", () => {
    const cards = [
      older("yesterday", 1),
      makeCard("new"),
      older("today", 0, { priority: "high" }),
      older("known", 5, { strength: 1 }),
      older("long ago", 400, { priority: "low" }),
      older("archived", 9, { state: "archived" }),
    ];
    expect(missedCards(cards).map(({ id }) => id)).toEqual(["long ago", "yesterday", "today"]);
  });
});
