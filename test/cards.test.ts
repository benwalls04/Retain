import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import {
  archiveCard,
  createCard,
  createDraft,
  deleteCard,
  deleteDraft,
  editCard,
  loadCards,
  loadDrafts,
  reviewCard,
  unarchiveCard,
} from "../src/api/cards.ts";
import { addTag } from "../src/api/tags.ts";
import { refusal, callApiSignedIn, storeDraft } from "./helpers.ts";

callApiSignedIn();

describe("cards", () => {
  it("creates an active, never reviewed card with defaults", async () => {
    const card = await createCard({ front: " What? ", back: "That." });
    expect(card).toMatchObject({
      front: "What?",
      back: "That.",
      priority: "medium",
      tags: [],
      state: "active",
      strength: 0,
      lastReviewedAt: null,
    });
    expect(await loadCards()).toEqual([card]);
  });

  it("edits only the given fields", async () => {
    await addTag("", "x");
    await addTag("x", "y");
    const card = await createCard({ front: "a", back: "b", priority: "low", tags: ["x"] });
    const edited = await editCard(card.id, { back: "c", tags: ["x/y"] });
    expect(edited).toEqual({ ...card, back: "c", tags: ["x/y"], updatedAt: edited.updatedAt });
    expect(await loadCards()).toEqual([edited]);
  });

  it("archives, unarchives and filters by state", async () => {
    const kept = await createCard({ front: "a", back: "b" });
    const { id } = await createCard({ front: "c", back: "d" });
    expect((await archiveCard(id)).state).toBe("archived");
    expect((await loadCards("active")).map((card) => card.id)).toEqual([kept.id]);
    expect((await loadCards("archived")).map((card) => card.id)).toEqual([id]);
    expect(await loadCards()).toHaveLength(2);
    expect((await unarchiveCard(id)).state).toBe("active");
    expect(await loadCards("active")).toHaveLength(2);
  });

  it("deletes only the given card", async () => {
    const kept = await createCard({ front: "a", back: "b" });
    const { id } = await createCard({ front: "c", back: "d" });
    await deleteCard(id);
    expect(await loadCards()).toEqual([kept]);
  });

  it("answers 404 for an unknown card", async () => {
    expect(await refusal(editCard("nope", { front: "a" }))).toBe(404);
    expect(await refusal(deleteCard("nope"))).toBe(404);
  });

  it.each([
    {},
    { front: "a" },
    { front: " ", back: "b" },
    { front: "a", back: "" },
    { front: "a", back: "b", priority: "urgent" },
    { front: "a", back: "b", tags: "cs" },
    { front: "a", back: "b", tags: ["cs//sql"] },
    { front: "a", back: "b", tags: [""] },
    { front: "a", back: "b", strength: 3 },
    [],
  ])("refuses to create %j", async (card) => {
    expect(await refusal(createCard(card as never))).toBe(400);
    expect(await loadCards()).toEqual([]);
  });

  it.each([{}, { front: "" }, { state: "draft" }, { priority: null }, { lastReviewedAt: 1 }])(
    "refuses to change a card to %j",
    async (changes) => {
      const card = await createCard({ front: "a", back: "b" });
      expect(await refusal(editCard(card.id, changes as never))).toBe(400);
      expect(await loadCards()).toEqual([card]);
    },
  );

  it("refuses an unknown state filter and a body that isn't JSON", async () => {
    expect(await refusal(loadCards("nope" as never))).toBe(400);
    const response = await fetch("/api/cards", { method: "POST", body: "nope" });
    expect(response.status).toBe(400);
  });
});

describe("drafts", () => {
  it("load apart from the other cards", async () => {
    const active = await createCard({ front: "a", back: "b" });
    const { id } = await createCard({ front: "c", back: "d" });
    const archived = await archiveCard(id);
    await storeDraft("draft");
    expect((await loadDrafts()).map((card) => card.id)).toEqual(["draft"]);
    expect(await loadCards("active")).toEqual([active]);
    expect(await loadCards("archived")).toEqual([archived]);
    expect((await loadCards()).map((card) => card.id).sort()).toEqual([active.id, id].sort());
  });

  const id = "0b5f0c57-6b0e-4b6e-9a39-3f1a2b4c5d6e";

  it("can be created, and stay out of the other cards until approved", async () => {
    await storeDraft("older");
    const draft = await createDraft(id, { front: " a ", back: "b" });
    expect(draft).toMatchObject({
      id,
      front: "a",
      back: "b",
      priority: "medium",
      tags: [],
      state: "draft",
      strength: 0,
      lastReviewedAt: null,
    });
    const [newest, ...older] = await loadDrafts();
    expect(newest).toEqual(draft);
    expect(older.map(({ id }) => id)).toEqual(["older"]);
    expect(await loadCards()).toEqual([]);
    const approved = await editCard(draft.id, { state: "active" });
    expect(await loadCards("active")).toEqual([approved]);
  });

  it("are created once when sent again, with the latest text", async () => {
    const first = await createDraft(id, { front: "a", back: "b" });
    const again = await createDraft(id, { front: "a", back: "c", priority: "high" });
    expect(again).toMatchObject({ back: "c", priority: "high", createdAt: first.createdAt });
    expect(await loadDrafts()).toEqual([again]);
  });

  it("can't be created again once approved", async () => {
    await createDraft(id, { front: "a", back: "b" });
    const approved = await editCard(id, { state: "active" });
    expect(await refusal(createDraft(id, { front: "new", back: "b" }))).toBe(404);
    expect(await loadDrafts()).toEqual([]);
    expect(await loadCards()).toEqual([approved]);
  });

  it("aren't created without text, with a missing tag or with another kind of id", async () => {
    expect(await refusal(createDraft(id, { front: "", back: "b" }))).toBe(400);
    expect(await refusal(createDraft(id, { front: "a", back: " " }))).toBe(400);
    expect(await refusal(createDraft(id, { front: "a", back: "b", tags: ["gone"] }))).toBe(409);
    expect(await refusal(createDraft("new", { front: "a", back: "b" }))).toBe(400);
    const response = await fetch("/api/cards?state=draft", {
      method: "POST",
      body: JSON.stringify({ front: "a", back: "b" }),
    });
    expect(response.status).toBe(400);
    expect(await loadDrafts()).toEqual([]);
    expect(await loadCards()).toEqual([]);
  });

  it("come newest first, and in the order written when saved together", async () => {
    await storeDraft("old", { createdAt: 1 });
    for (const id of ["z", "a", "m"]) await storeDraft(id, { createdAt: 2 });
    const ids = async () => (await loadDrafts()).map((card) => card.id);
    expect(await ids()).toEqual(["z", "a", "m", "old"]);
    await editCard("a", { front: "new" });
    expect(await ids()).toEqual(["z", "a", "m", "old"]);
  });

  it("stay drafts when edited", async () => {
    await storeDraft("draft");
    const edited = await editCard("draft", { front: "new", priority: "high" });
    expect(edited).toMatchObject({ front: "new", priority: "high", state: "draft" });
    expect(await loadDrafts()).toEqual([edited]);
  });

  it("become active together with their last edits, and never drafts again", async () => {
    await storeDraft("draft");
    const approved = await editCard("draft", { back: "new", state: "active" });
    expect(approved).toMatchObject({
      back: "new",
      state: "active",
      strength: 0,
      lastReviewedAt: null,
    });
    expect(await loadDrafts()).toEqual([]);
    expect(await loadCards("active")).toEqual([approved]);
    expect(await refusal(editCard("draft", { state: "draft" as never }))).toBe(400);
  });

  it("are discarded only while they are drafts", async () => {
    await storeDraft("draft");
    await storeDraft("approved");
    const approved = await editCard("approved", { state: "active" });
    await deleteDraft("draft");
    expect(await refusal(deleteDraft("approved"))).toBe(404);
    expect(await loadDrafts()).toEqual([]);
    expect(await loadCards()).toEqual([approved]);
  });

  it("can't be rated", async () => {
    await storeDraft("draft");
    const [draft] = await loadDrafts();
    const review = { rating: "got-it", reviewedAt: 5, day: "2026-12-23" } as const;
    expect(await refusal(reviewCard("draft", review))).toBe(404);
    expect(await loadDrafts()).toEqual([draft]);
    const { results } = await env.DB.prepare("SELECT * FROM days WHERE date = ?")
      .bind(review.day)
      .all();
    expect(results).toEqual([]);
  });
});
