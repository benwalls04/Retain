import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { archiveCard, createCard, editCard, loadCards, loadDrafts } from "../src/api/cards.ts";
import { addTag, deleteTag, loadTags, renameTag } from "../src/api/tags.ts";
import { callApiSignedIn, refusal, storeDraft } from "./helpers.ts";

callApiSignedIn();

const run = (sql: string, ...values: unknown[]) => env.DB.prepare(sql).bind(...values).run();

/** Puts a card straight into the database, as an older version of the app could have. */
const storeCard = (id: string, tags: string[], state = "active") =>
  run(
    `INSERT INTO cards (id, front, back, tags, state, created_at, updated_at)
     VALUES (?, 'a', 'b', ?, ?, 1, 1)`,
    id,
    JSON.stringify(tags),
    state,
  );

const storeTags = (...tags: string[]) =>
  run("INSERT INTO tags (path) SELECT value FROM json_each(?)", JSON.stringify(tags));

const tagsOnCards = async () =>
  Object.fromEntries((await loadCards()).map(({ id, tags }) => [id, tags]));

const storedTags = async () =>
  (await run("SELECT path FROM tags ORDER BY path")).results.map((row) => (row as { path: string }).path);

describe("adding a tag", () => {
  it("keeps it without any card, in lower case, inside its parent", async () => {
    expect(await addTag("", " Geography ")).toBe("geography");
    expect(await addTag("geography", "US > Capitals")).toBe("geography/us capitals");
    expect(await loadTags()).toEqual(["geography", "geography/us capitals"]);
  });

  it("gives back the existing tag, whatever its capitals", async () => {
    await storeTags("CS", "CS/APIs");
    expect(await addTag("", "cs")).toBe("CS");
    expect(await addTag("CS", "apis")).toBe("CS/APIs");
    expect(await loadTags()).toEqual(["CS", "CS/APIs"]);
  });

  it("stops at four levels", async () => {
    let tag = "";
    for (const name of ["a", "b", "c", "d"]) tag = await addTag(tag, name);
    expect(tag).toBe("a/b/c/d");
    expect(await refusal(addTag(tag, "e"))).toBe(400);
  });

  it("refuses an empty name and an unknown parent", async () => {
    expect(await refusal(addTag("", " / "))).toBe(400);
    expect(await refusal(addTag("nope", "a"))).toBe(404);
    expect(await loadTags()).toEqual([]);
  });
});

describe("a card's tag", () => {
  it("has to exist", async () => {
    expect(await refusal(createCard({ front: "a", back: "b", tags: ["cs"] }))).toBe(409);
    await addTag("", "cs");
    const card = await createCard({ front: "a", back: "b", tags: ["cs"] });
    expect(card.tags).toEqual(["cs"]);
    expect(await refusal(editCard(card.id, { tags: ["art"] }))).toBe(409);
    expect((await editCard(card.id, { tags: [] })).tags).toEqual([]);
    expect(await loadTags()).toEqual(["cs"]);
  });

  it("is the only one, except on an older card until its tag is changed", async () => {
    await storeTags("cs", "art");
    expect(await refusal(createCard({ front: "a", back: "b", tags: ["cs", "art"] }))).toBe(400);
    await storeCard("old", ["cs", "art"]);
    expect((await editCard("old", { front: "new" })).tags).toEqual(["cs", "art"]);
    expect((await editCard("old", { tags: ["art"] })).tags).toEqual(["art"]);
  });

  it("counts as a tag even when it is missing from the table", async () => {
    await storeCard("late", ["cs/apis"]);
    expect(await loadTags()).toEqual(["cs", "cs/apis"]);
    await renameTag("cs", "code");
    expect(await tagsOnCards()).toEqual({ late: ["code/apis"] });
    expect(await storedTags()).toEqual(["code", "code/apis"]);
  });
});

describe("renaming a tag", () => {
  it("updates every card and tag under it, and nothing else", async () => {
    await storeTags("CS", "CS/apis", "CS/empty", "CSS");
    await storeCard("own", ["CS"]);
    await storeCard("child", ["CS/apis"]);
    await storeCard("other", ["CSS"]);
    await storeCard("several", ["CSS", "CS/apis"]);
    await archiveCard("child");
    await renameTag("CS", "cs");
    expect(await tagsOnCards()).toEqual({
      own: ["cs"],
      child: ["cs/apis"],
      other: ["CSS"],
      several: ["CSS", "cs/apis"],
    });
    expect(await storedTags()).toEqual(["CSS", "cs", "cs/apis", "cs/empty"]);
  });

  it("refuses a taken name, an empty one and an unknown tag", async () => {
    await storeTags("cs", "art", "Art/film");
    expect(await refusal(renameTag("cs", "ART"))).toBe(409);
    expect(await refusal(renameTag("cs", " "))).toBe(400);
    expect(await refusal(renameTag("nope", "a"))).toBe(404);
    expect(await storedTags()).toEqual(["Art/film", "art", "cs"]);
  });

  it("works with quotes and other special characters", async () => {
    await storeTags('say "hi"', "naïve_%");
    await storeCard("a", ['say "hi"']);
    await renameTag('say "hi"', 'it\'s "ok" \\ é');
    expect(await tagsOnCards()).toEqual({ a: ['it\'s "ok" \\ é'] });
    expect(await storedTags()).toEqual(['it\'s "ok" \\ é', "naïve_%"]);
  });
});

describe("deleting a tag", () => {
  it("moves cards and tags up, combines equal names, and keeps every card", async () => {
    await storeTags("cs", "cs/apis", "cs/data", "cs/data/apis", "cs/data/apis/rest");
    await storeCard("own", ["cs/data"], "archived");
    await storeCard("child", ["cs/data/apis"]);
    await storeCard("deep", ["cs/data/apis/rest"]);
    await storeCard("both", ["cs/data", "cs"]);
    await deleteTag("cs/data");
    expect(await tagsOnCards()).toEqual({
      own: ["cs"],
      child: ["cs/apis"],
      deep: ["cs/apis/rest"],
      both: ["cs"],
    });
    expect(await storedTags()).toEqual(["cs", "cs/apis", "cs/apis/rest"]);
  });

  it("leaves cards without a tag when nothing is above", async () => {
    await storeTags("cs", "cs/apis");
    await storeCard("own", ["cs"]);
    await deleteTag("cs");
    expect(await tagsOnCards()).toEqual({ own: [] });
    expect(await storedTags()).toEqual(["apis"]);
    expect(await refusal(deleteTag("cs"))).toBe(404);
    expect(await refusal(deleteTag(""))).toBe(404);
  });
});

it("moves drafts along when a tag is renamed or deleted", async () => {
  await storeTags("cs", "cs/data", "cs/data/apis");
  await storeDraft("own", { tags: ["cs/data"] });
  await storeDraft("child", { tags: ["cs/data/apis"] });
  const draftTags = async () => (await loadDrafts()).map(({ id, tags }) => [id, tags]);
  await renameTag("cs/data", "databases");
  expect(await draftTags()).toEqual([
    ["own", ["cs/databases"]],
    ["child", ["cs/databases/apis"]],
  ]);
  await deleteTag("cs/databases");
  expect(await draftTags()).toEqual([
    ["own", ["cs"]],
    ["child", ["cs/apis"]],
  ]);
});

it("changes neither cards nor tags when one of the writes fails", async () => {
  await storeTags("cs");
  await storeCard("a", ["cs"]);
  await run("CREATE TRIGGER broken BEFORE INSERT ON tags BEGIN SELECT RAISE(ABORT, 'broken'); END");
  try {
    expect(await refusal(renameTag("cs", "code"))).toBe(500);
  } finally {
    await run("DROP TRIGGER broken");
  }
  expect(await tagsOnCards()).toEqual({ a: ["cs"] });
  expect(await storedTags()).toEqual(["cs"]);
});

it("fills the table from every card in the migration, without changing one", async () => {
  await run("DROP TABLE tags");
  await storeCard("capitals", ["CS/Data"]);
  await storeCard("deep", ["a/b/c/d/e/f"]);
  await storeCard("several", ["cs/data", "art"], "archived");
  await storeCard("draft", ["later"], "draft");
  await storeCard("none", []);
  const before = (await run("SELECT * FROM cards ORDER BY id")).results;
  const migration = env.TEST_MIGRATIONS.find(({ name }) => name === "0002_tags.sql")!;
  for (const query of migration.queries) await run(query);
  expect((await run("SELECT * FROM cards ORDER BY id")).results).toEqual(before);
  expect(await storedTags()).toEqual(
    ["CS", "CS/Data", "a", "a/b", "a/b/c", "a/b/c/d", "a/b/c/d/e", "a/b/c/d/e/f"].concat(
      ["art", "cs", "cs/data", "later"],
    ),
  );
});
