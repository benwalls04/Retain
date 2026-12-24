import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  archiveCard,
  createCard,
  deleteCard,
  editCard,
  loadCards,
  unarchiveCard,
} from "../src/api/cards.ts";
import { ApiError } from "../src/api/client.ts";
import { app } from "../worker/index.ts";
import { signIn } from "./helpers.ts";

/** Sends the app's own fetch calls to the Worker, signed in. */
beforeEach(async () => {
  await env.DB.exec("DELETE FROM cards");
  const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;
  vi.stubGlobal("fetch", (path: string, init: RequestInit) =>
    app.request(path, { ...init, headers: { ...(init.headers as object), cookie } }, env),
  );
});

const refusal = async (request: Promise<unknown>) => {
  const error = await request.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(ApiError);
  return (error as ApiError).status;
};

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

  it("cleans up tags", async () => {
    const tags = ["cs / databases/indexing", "cs/databases/indexing", "cooking "];
    const card = await createCard({ front: "a", back: "b", tags });
    expect(card.tags).toEqual(["cs/databases/indexing", "cooking"]);
  });

  it("edits only the given fields", async () => {
    const card = await createCard({ front: "a", back: "b", priority: "low", tags: ["x"] });
    const edited = await editCard(card.id, { back: "c", tags: ["y/z"] });
    expect(edited).toEqual({ ...card, back: "c", tags: ["y/z"], updatedAt: edited.updatedAt });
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
    expect(await refusal(loadCards("draft" as never))).toBe(400);
    const response = await fetch("/api/cards", { method: "POST", body: "nope" });
    expect(response.status).toBe(400);
  });
});
