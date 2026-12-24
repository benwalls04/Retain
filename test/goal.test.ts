import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createCard, reviewCard } from "../src/api/cards.ts";
import { changeGoal, loadProgress } from "../src/api/goal.ts";
import { callApiSignedIn, refusal } from "./helpers.ts";

callApiSignedIn();

const TODAY = "2026-12-24";

beforeEach(async () => {
  await env.DB.exec("DELETE FROM days");
  await env.DB.exec("UPDATE settings SET daily_goal = 20");
});

const addDay = (date: string, reviewCount: number, goal: number) =>
  env.DB.prepare("INSERT INTO days (date, review_count, goal) VALUES (?, ?, ?)")
    .bind(date, reviewCount, goal)
    .run();

const days = async () => (await env.DB.prepare("SELECT * FROM days ORDER BY date").all()).results;

describe("progress", () => {
  it("starts at zero with a goal of 20", async () => {
    expect(await loadProgress(TODAY)).toEqual({ goal: 20, reviewCount: 0, earlierStreak: 0 });
  });

  it("gives today's count and the streak before today", async () => {
    await addDay("2026-12-21", 5, 20);
    await addDay("2026-12-22", 10, 10);
    await addDay("2026-12-23", 21, 20);
    await addDay(TODAY, 4, 20);
    expect(await loadProgress(TODAY)).toEqual({ goal: 20, reviewCount: 4, earlierStreak: 2 });
  });

  it.each(["", "today", "2026-02-30"])("refuses the day %j", async (day) => {
    expect(await refusal(loadProgress(day))).toBe(400);
  });
});

describe("changing the goal", () => {
  it("applies to today and leaves past days alone", async () => {
    await addDay("2026-12-23", 20, 20);
    await addDay(TODAY, 25, 20);
    await changeGoal({ goal: 30, day: TODAY });
    expect(await loadProgress(TODAY)).toEqual({ goal: 30, reviewCount: 25, earlierStreak: 1 });
    expect(await days()).toEqual([
      { date: "2026-12-23", review_count: 20, goal: 20 },
      { date: TODAY, review_count: 25, goal: 30 },
    ]);
  });

  it("makes no record for a day without reviews, whose first rating then takes the goal", async () => {
    await changeGoal({ goal: 35, day: TODAY });
    expect(await days()).toEqual([]);
    expect((await loadProgress(TODAY)).goal).toBe(35);

    const { id } = await createCard({ front: "a", back: "b" });
    await reviewCard(id, { rating: "got-it", reviewedAt: 1, day: TODAY });
    expect(await days()).toEqual([{ date: TODAY, review_count: 1, goal: 35 }]);
  });

  it.each([
    null,
    {},
    { goal: 0, day: TODAY },
    { goal: 201, day: TODAY },
    { goal: 12.5, day: TODAY },
    { goal: "20", day: TODAY },
    { goal: 25 },
    { goal: 25, day: "24 Dec" },
  ])("refuses %j", async (body) => {
    expect(await refusal(changeGoal(body as never))).toBe(400);
    expect((await loadProgress(TODAY)).goal).toBe(20);
  });
});
