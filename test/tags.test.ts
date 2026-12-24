import { describe, expect, it } from "vitest";
import { finishTags, matchingTags, newTag, showPath, toPath, withParents } from "../src/tags.ts";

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

it("shows a tag with its levels apart", () => {
  expect(showPath("cs/databases/indexing")).toBe("cs > databases > indexing");
});

describe("newTag", () => {
  it.each([
    ["at the top level", "", ["finance"], "finance"],
    ["with several levels", "", ["geography", "us capitals"], "geography/us capitals"],
    ["inside a tag", "cs/databases", ["sql", "joins"], "cs/databases/sql/joins"],
    ["ignoring empty names", "", ["", " geography ", " ", "us capitals"], "geography/us capitals"],
    ["with separators in a name", "", ["geography > europe/west"], "geography/europe/west"],
    ["as nothing without a name", "cs", ["", " > "], ""],
    ["with the spelling of levels in use", "", ["CS", "Databases", "New"], "cs/databases/New"],
    ["with the spelling inside a tag", "cs", ["APIs"], "cs/apis"],
  ])("makes a tag %s", (_, parent, names, tag) => {
    expect(newTag(parent, names, known)).toBe(tag);
  });

  it("keeps an exact match when both spellings are in use", () => {
    expect(newTag("", ["CS"], ["cs", "CS"])).toBe("CS");
    expect(newTag("", ["cs"], ["cs", "CS"])).toBe("cs");
  });
});

describe("finishTags", () => {
  it.each([
    ["adds a tag typed in full", ["art"], "COOKING", ["art", "cooking"]],
    ["adds a parent typed in full", [], "cs > Databases", ["cs/databases"]],
    ["drops text that is not a tag", ["art"], "cook", ["art"]],
    ["drops a new tag inside a known one", [], "cs/new", []],
    ["drops a tag followed by a comma", [], "cooking,", []],
    ["adds nothing without text", ["art"], " ", ["art"]],
    ["adds no duplicate", ["cooking"], "Cooking", ["cooking"]],
    ["matches the spelling of every tag", ["CS/new", "Cooking", "cooking"], "", ["cs/new", "cooking"]],
  ])("%s", (_, tags, typed, finished) => {
    expect(finishTags(tags, typed, known)).toEqual(finished);
  });
});

describe("matchingTags", () => {
  it.each([
    ["data", ["cs/databases", "cs/databases/indexing"]],
    ["CS", ["cs", "cs/apis", "cs/databases", "cs/databases/indexing"]],
    ["cs >", ["cs/apis", "cs/databases", "cs/databases/indexing"]],
    ["cs > d", ["cs/databases", "cs/databases/indexing"]],
    ["zzz", []],
  ])("lists matches for %j", (typed, matches) => {
    expect(matchingTags(typed, known, [])).toEqual(matches);
  });

  it("lists every tag and parent that is not on the card when nothing is typed", () => {
    expect(matchingTags("", known, ["cooking", "cs/apis"])).toEqual([
      "cs",
      "cs/databases",
      "cs/databases/indexing",
      "history",
      "history/europe",
    ]);
    const many = Array.from({ length: 60 }, (_, index) => `tag${index}`);
    expect(matchingTags("", many, [])).toHaveLength(60);
  });

  it("puts the start of a tag, then the start of a level, before other matches", () => {
    expect(matchingTags("in", ["finance", "cs/indexing", "investing"], [])).toEqual([
      "investing",
      "cs/indexing",
      "finance",
    ]);
  });
});
