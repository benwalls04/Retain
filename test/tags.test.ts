import { describe, expect, it } from "vitest";
import { addTags, finishTags, suggestTags, toPath, withParents } from "../src/tags.ts";

const known = ["cs/databases/indexing", "cs/apis", "cooking", "history/europe"];

describe("toPath", () => {
  it.each([
    ["cs > databases > indexing", "cs/databases/indexing"],
    ["cs/databases", "cs/databases"],
    ["cs > databases/ indexing ", "cs/databases/indexing"],
    [" > cs >> sql / ", "cs/sql"],
    ["machine learning", "machine learning"],
    [" > / ", ""],
    ["", ""],
  ])("turns %j into %j", (text, path) => {
    expect(toPath(text)).toBe(path);
  });
});

it("lists tags with every level above them once", () => {
  expect(withParents(["cs/databases/indexing", "cs/apis", "cs"])).toEqual([
    "cs",
    "cs/apis",
    "cs/databases",
    "cs/databases/indexing",
  ]);
});

describe("addTags", () => {
  it.each([
    ["a new tag", "finance", ["cooking", "finance"]],
    ["several between commas", "finance, art > film,", ["cooking", "finance", "art/film"]],
    ["nothing for empty text", " , > ", ["cooking"]],
    ["no duplicate", "cooking", ["cooking"]],
    ["no duplicate in other capitals", "Cooking", ["cooking"]],
    ["the spelling of a parent in use", "CS/new", ["cooking", "cs/new"]],
    ["the spelling of every level in use", "Cs > DATABASES > New", ["cooking", "cs/databases/New"]],
    ["the spelling of a tag added just before", "Art, art/film", ["cooking", "Art", "Art/film"]],
  ])("adds %s", (_, text, tags) => {
    expect(addTags(["cooking"], text, known)).toEqual(tags);
  });

  it("keeps an exact match when both spellings are in use", () => {
    expect(addTags([], "CS", ["cs", "CS"])).toEqual(["CS"]);
    expect(addTags([], "cs", ["cs", "CS"])).toEqual(["cs"]);
  });
});

it("finishes a card's tags with the typed one, matching the spelling of all of them", () => {
  expect(finishTags(["CS/new", "art"], "cooking", known)).toEqual(["cs/new", "art", "cooking"]);
  expect(finishTags(["Cooking", "cooking"], "", known)).toEqual(["cooking"]);
});

describe("suggestTags", () => {
  it.each([
    ["", []],
    ["data", ["cs/databases", "cs/databases/indexing"]],
    ["CS", ["cs", "cs/apis", "cs/databases", "cs/databases/indexing"]],
    ["cs >", ["cs/apis", "cs/databases", "cs/databases/indexing"]],
    ["cs > d", ["cs/databases", "cs/databases/indexing"]],
    ["zzz", []],
  ])("offers matches for %j", (typed, suggestions) => {
    expect(suggestTags(typed, known, [])).toEqual(suggestions);
  });

  it("puts the start of a tag, then the start of a level, before other matches", () => {
    expect(suggestTags("in", ["finance", "cs/indexing", "investing"], [])).toEqual([
      "investing",
      "cs/indexing",
      "finance",
    ]);
  });

  it("leaves out tags already on the card, and stops at six", () => {
    expect(suggestTags("cook", known, ["cooking"])).toEqual([]);
    const many = Array.from({ length: 9 }, (_, index) => `tag${index}`);
    expect(suggestTags("tag", many, [])).toHaveLength(6);
  });
});
