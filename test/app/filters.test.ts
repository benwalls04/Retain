import { describe, expect, it } from "vitest";
import {
  isSameFilter,
  isWithinTag,
  matchesFilter,
  matchesSearch,
  noFilter,
  tagChoices,
  type CardFilter,
} from "../../src/filters.ts";
import { makeCard } from "./helpers.ts";

describe("isWithinTag", () => {
  it.each([
    ["cs", "cs", true],
    ["cs/databases", "cs", true],
    ["cs/databases/indexing", "cs", true],
    ["cs/databases/indexing", "cs/databases", true],
    ["css", "cs", false],
    ["css/grid", "cs", false],
    ["cs", "cs/databases", false],
    ["cs/databases-old", "cs/databases", false],
    ["school/cs", "cs", false],
  ])("%s within %s: %s", (tag, chosen, within) => {
    expect(isWithinTag(tag, chosen)).toBe(within);
  });
});

describe("matchesFilter", () => {
  const card = makeCard("a", { tags: ["cs/databases", "work"], priority: "high" });

  it.each<[string, Partial<CardFilter>, boolean]>([
    ["nothing chosen", {}, true],
    ["a parent tag", { tags: ["cs"] }, true],
    ["any of several tags", { tags: ["cooking", "work"] }, true],
    ["only other tags", { tags: ["cooking", "css"] }, false],
    ["any of several priorities", { priorities: ["low", "high"] }, true],
    ["another priority", { priorities: ["low"] }, false],
    ["its state", { states: ["active"] }, true],
    ["another state", { states: ["archived"] }, false],
    ["every group", { tags: ["cs"], priorities: ["high"], states: ["active"] }, true],
    ["one group that doesn't match", { tags: ["cs"], priorities: ["low"] }, false],
  ])("%s", (_, filter, matches) => {
    expect(matchesFilter(card, { ...noFilter, ...filter })).toBe(matches);
  });

  it("leaves out a card without tags when a tag is chosen", () => {
    expect(matchesFilter(makeCard("b"), { ...noFilter, tags: ["cs"] })).toBe(false);
  });
});

it.each([
  ["", true],
  ["  ", true],
  ["treaty", true],
  [" WESTPHALIA ", true],
  ["years' war", true],
  ["years’ war", true],
  ['"peace"', true],
  ["treaty peace", false],
])("searches front and back for %j: %s", (search, matches) => {
  const card = makeCard("a", {
    front: "Which treaty ended the Thirty Years’ War?",
    back: "The “Peace” of Westphalia",
  });
  expect(matchesSearch(card, search)).toBe(matches);
});

describe("tagChoices", () => {
  const cards = [
    makeCard("a", { tags: ["history/europe", "cs/databases"] }),
    makeCard("b", { tags: ["travel/europe"], state: "archived" }),
  ];

  it("offers tags and their parents in order, by full path when a last level is shared", () => {
    expect(tagChoices(cards, [])).toEqual([
      { tag: "cs", name: "cs" },
      { tag: "cs/databases", name: "databases" },
      { tag: "history", name: "history" },
      { tag: "history/europe", name: "history/europe" },
      { tag: "travel", name: "travel" },
      { tag: "travel/europe", name: "travel/europe" },
    ]);
  });

  it("keeps a chosen tag that no card uses", () => {
    expect(tagChoices([], ["art/film"])).toEqual([{ tag: "art/film", name: "film" }]);
  });
});

describe("isSameFilter", () => {
  const filter: CardFilter = { ...noFilter, tags: ["cs", "work"], priorities: ["high"] };

  it.each<[string, Partial<CardFilter>, boolean]>([
    ["the same choices in another order", { tags: ["work", "cs"] }, true],
    ["one choice fewer", { tags: ["cs"] }, false],
    ["another tag", { tags: ["cs", "cooking"] }, false],
    ["another priority", { priorities: ["low"] }, false],
    ["a state", { states: ["active"] }, false],
  ])("%s", (_, changes, same) => {
    expect(isSameFilter(filter, { ...filter, ...changes })).toBe(same);
  });
});
