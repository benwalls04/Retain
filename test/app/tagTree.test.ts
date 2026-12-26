import { describe, expect, it } from "vitest";
import { deleteMoves, renameMoves } from "../../shared/tags.ts";
import { followExpanded, visibleTags } from "../../src/tagTree.ts";

const tags = ["art", "cs", "cs/apis", "cs/data", "cs/data/apis", "cs2"];

describe("visibleTags", () => {
  it.each<[string, string[], string[]]>([
    ["only top-level tags when nothing is expanded", [], ["art", "cs", "cs2"]],
    ["one level at a time", ["cs"], ["art", "cs", "cs/apis", "cs/data", "cs2"]],
    ["everything along expanded tags", ["cs/data", "cs"], tags],
    ["nothing inside a collapsed tag", ["cs/data"], ["art", "cs", "cs2"]],
    ["nothing more for a tag with nothing inside", ["art"], ["art", "cs", "cs2"]],
  ])("shows %s", (_, expanded, shown) => {
    expect(visibleTags(tags, expanded)).toEqual(shown);
  });
});

describe("followExpanded", () => {
  it("keeps a renamed tag and the tags inside it expanded", () => {
    const moves = renameMoves(tags, "cs", "computing")!;
    expect(followExpanded(["cs", "cs/data", "art"], moves, tags)).toEqual([
      "computing",
      "computing/data",
      "art",
    ]);
  });

  it("keeps a child expanded when its parent is deleted, but not the parent's own place", () => {
    const moves = deleteMoves(tags, "cs");
    expect(followExpanded(["cs", "cs/data"], moves, tags, "cs")).toEqual(["data"]);
  });

  it("leaves an existing tag as it was when a deleted tag's child combines with it", () => {
    const moves = deleteMoves(tags, "cs/data");
    expect(followExpanded(["cs", "cs/data/apis"], moves, tags, "cs/data")).toEqual(["cs"]);
    expect(followExpanded(["cs", "cs/apis"], moves, tags, "cs/data")).toEqual(["cs", "cs/apis"]);
  });

  it("follows a child that has the deleted tag's name", () => {
    const nested = ["a", "a/a", "a/a/b"];
    const moves = deleteMoves(nested, "a");
    expect(followExpanded(["a", "a/a"], moves, nested, "a")).toEqual(["a"]);
    expect(followExpanded(["a"], moves, nested, "a")).toEqual([]);
  });
});
