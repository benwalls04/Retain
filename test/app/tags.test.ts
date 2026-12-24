import { describe, expect, it } from "vitest";
import {
  cleanName,
  deleteMoves,
  isWithinTag,
  moveTags,
  renameMoves,
  searchTags,
  showPath,
  withParents,
} from "../../shared/tags.ts";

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
  ])("%s within %s: %s", (tag, other, within) => {
    expect(isWithinTag(tag, other)).toBe(within);
  });
});

it.each([
  ["US Capitals", "us capitals"],
  ["  us   capitals ", "us capitals"],
  ["us > capitals", "us capitals"],
  ["us/capitals", "us capitals"],
  [" > / ", ""],
])("cleans the name %j to %j", (text, name) => {
  expect(cleanName(text)).toBe(name);
});

it("shows a tag with its levels apart", () => {
  expect(showPath("cs/databases/indexing")).toBe("cs > databases > indexing");
});

it("lists every level once, each followed by what is nested under it", () => {
  expect(withParents(["cs-theory", "cs/databases/indexing", "cs/apis", "Art/film", "cs"])).toEqual([
    "Art",
    "Art/film",
    "cs",
    "cs/apis",
    "cs/databases",
    "cs/databases/indexing",
    "cs-theory",
  ]);
});

describe("searchTags", () => {
  const tags = withParents(["cs/databases/indexing", "cs/APIs", "cooking"]);

  it.each([
    ["", tags],
    ["index", ["cs", "cs/databases", "cs/databases/indexing"]],
    [" DATA ", ["cs", "cs/databases"]],
    ["apis", ["cs", "cs/APIs"]],
    ["zzz", []],
  ])("finds %j", (text, found) => {
    expect(searchTags(tags, text)).toEqual(found);
  });
});

describe("renameMoves", () => {
  const tags = withParents(["CS/databases/indexing", "css", "history/europe", "travel/europe"]);

  it("moves the tag and everything under it", () => {
    expect(renameMoves(tags, "CS/databases", "data")).toEqual([
      ["CS/databases", "CS/data"],
      ["CS/databases/indexing", "CS/data/indexing"],
    ]);
  });

  it("lets a tag change only its capitals", () => {
    expect(renameMoves(tags, "CS", "cs")).toEqual([
      ["CS", "cs"],
      ["CS/databases", "cs/databases"],
      ["CS/databases/indexing", "cs/databases/indexing"],
    ]);
  });

  it("changes nothing for the same name", () => {
    expect(renameMoves(tags, "css", "css")).toEqual([]);
  });

  it("refuses a name taken in the same place, whatever its capitals", () => {
    expect(renameMoves(tags, "css", "cs")).toBeNull();
    expect(renameMoves(["cs", "CS"], "CS", "cs")).toBeNull();
    expect(renameMoves(tags, "history", "europe")).not.toBeNull();
  });
});

describe("deleteMoves", () => {
  it("moves everything up one level", () => {
    const tags = withParents(["cs/databases/indexing/b-trees", "cs/apis"]);
    expect(deleteMoves(tags, "cs/databases")).toEqual([
      ["cs/databases", "cs"],
      ["cs/databases/indexing", "cs/indexing"],
      ["cs/databases/indexing/b-trees", "cs/indexing/b-trees"],
    ]);
  });

  it("moves a top-level tag's cards to All cards", () => {
    expect(deleteMoves(["cs", "cs/apis", "css"], "cs")).toEqual([
      ["cs", ""],
      ["cs/apis", "apis"],
    ]);
  });

  it("combines tags with the same name at every level, keeping the spelling that was there", () => {
    const tags = withParents(["cs/data/apis/rest/http", "cs/data/apis/soap", "cs/APIs/REST"]);
    expect(deleteMoves(tags, "cs/data")).toEqual([
      ["cs/data", "cs"],
      ["cs/data/apis", "cs/APIs"],
      ["cs/data/apis/rest", "cs/APIs/REST"],
      ["cs/data/apis/rest/http", "cs/APIs/REST/http"],
      ["cs/data/apis/soap", "cs/APIs/soap"],
    ]);
  });

  it("lets a child take the deleted tag's own name", () => {
    expect(deleteMoves(["cs", "cs/cs", "cs/cs/a"], "cs")).toEqual([
      ["cs", ""],
      ["cs/cs", "cs"],
      ["cs/cs/a", "cs/a"],
    ]);
  });
});

it("moves each of a card's tags once, dropping All cards and doubles", () => {
  const moves = deleteMoves(["cs", "cs/apis", "apis"], "cs");
  expect(moveTags(["cs", "cs/apis", "apis", "art"], moves)).toEqual(["apis", "art"]);
});
