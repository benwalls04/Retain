import { describe, expect, it } from "vitest";
import {
  followTags,
  isSameFilter,
  matchesFilter,
  matchesSearch,
  noFilter,
  shortName,
  toggleTag,
  type CardFilter,
} from "../../src/filters.ts";
import { deleteMoves, renameMoves } from "../../shared/tags.ts";
import { makeCard } from "./helpers.ts";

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

describe("toggleTag", () => {
  it.each([
    [[], "cs", ["cs"]],
    [["cs", "art"], "cs", ["art"]],
    [["cs/apis", "css", "art"], "cs", ["css", "art", "cs"]],
    [["cs", "art"], "cs/apis", ["art", "cs/apis"]],
  ])("with %j, tapping %s leaves %j", (chosen, tag, result) => {
    expect(toggleTag(chosen, tag)).toEqual(result);
  });
});

describe("followTags", () => {
  const tags = ["cs", "cs/data", "cs/data/apis", "art"];

  it("follows a renamed tag", () => {
    const moves = renameMoves(tags, "cs/data", "databases")!;
    expect(followTags(["cs/data/apis", "art"], moves)).toEqual(["cs/databases/apis", "art"]);
  });

  it("leaves out a deleted tag instead of widening to its parent", () => {
    const moves = deleteMoves(tags, "cs/data");
    expect(followTags(["cs/data", "art"], moves, "cs/data")).toEqual(["art"]);
    expect(followTags(["cs/data/apis"], moves, "cs/data")).toEqual(["cs/apis"]);
  });
});

it("names a tag by its last level, or in full when another tag shares it", () => {
  const tags = ["history", "history/europe", "travel", "travel/europe"];
  expect(shortName("history", tags)).toBe("history");
  expect(shortName("travel/europe", tags)).toBe("travel > europe");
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
