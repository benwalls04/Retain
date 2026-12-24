import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { Review } from "../shared/review.ts";
import { archiveCard, createCard, loadCards, reviewCard } from "../src/api/cards.ts";
import { refusal, callApiSignedIn } from "./helpers.ts";

callApiSignedIn();

beforeEach(async () => {
  await env.DB.exec("DELETE FROM days");
  await env.DB.exec("UPDATE settings SET daily_goal = 20");
});

const review = (reviewedAt: number, changes: Partial<Review> = {}): Review => ({
  rating: "got-it",
  reviewedAt,
  day: "2026-12-23",
  ...changes,
});

const days = async () => (await env.DB.prepare("SELECT * FROM days ORDER BY date").all()).results;

describe("reviews", () => {
  it("raises strength up to 5 for Got it and resets it for Forgot", async () => {
    const card = await createCard({ front: "a", back: "b" });
    const strengths = [];
    for (let time = 1; time <= 6; time++) {
      strengths.push((await reviewCard(card.id, review(time))).card.strength);
    }
    expect(strengths).toEqual([1, 2, 3, 4, 5, 5]);

    const { card: forgotten } = await reviewCard(card.id, review(7, { rating: "forgot" }));
    expect(forgotten).toEqual({ ...card, strength: 0, lastReviewedAt: 7 });
    expect(await loadCards()).toEqual([forgotten]);
  });

  it("counts every review on its day, with the goal in force at the day's first one", async () => {
    const { id } = await createCard({ front: "a", back: "b" });
    await reviewCard(id, review(1));
    await env.DB.exec("UPDATE settings SET daily_goal = 35");
    expect((await reviewCard(id, review(2))).reviewCount).toBe(2);
    expect((await reviewCard(id, review(3, { day: "2026-12-24" }))).reviewCount).toBe(1);
    expect(await days()).toEqual([
      { date: "2026-12-23", review_count: 2, goal: 20 },
      { date: "2026-12-24", review_count: 1, goal: 35 },
    ]);
  });

  it("counts a review sent twice only once", async () => {
    const { id } = await createCard({ front: "a", back: "b" });
    const first = await reviewCard(id, review(1));
    expect(await reviewCard(id, review(1))).toEqual(first);
    expect(await days()).toEqual([{ date: "2026-12-23", review_count: 1, goal: 20 }]);
  });

  it("counts a late review without undoing a newer one", async () => {
    const { id } = await createCard({ front: "a", back: "b" });
    const newer = await reviewCard(id, review(5));
    expect(await reviewCard(id, review(4, { rating: "forgot" }))).toEqual({
      ...newer,
      reviewCount: 2,
    });
    expect(await days()).toEqual([{ date: "2026-12-23", review_count: 2, goal: 20 }]);
  });

  it("changes nothing for an archived or unknown card", async () => {
    const { id } = await createCard({ front: "a", back: "b" });
    const archived = await archiveCard(id);
    expect(await refusal(reviewCard(id, review(1)))).toBe(404);
    expect(await refusal(reviewCard("nope", review(1)))).toBe(404);
    expect(await loadCards()).toEqual([archived]);
    expect(await days()).toEqual([]);
  });

  it.each([
    null,
    {},
    review(1, { rating: "easy" as never }),
    review(0),
    review(1.5),
    review("1" as never),
    review(1, { day: "23 Dec" }),
    review(1, { day: "2026-02-30" }),
    review(1, { day: "2026-13-01" }),
  ])("refuses %j", async (body) => {
    const card = await createCard({ front: "a", back: "b" });
    expect(await refusal(reviewCard(card.id, body as never))).toBe(400);
    expect(await loadCards()).toEqual([card]);
    expect(await days()).toEqual([]);
  });
});
