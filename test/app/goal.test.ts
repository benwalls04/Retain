import { describe, expect, it } from "vitest";
import { streakBefore, streakOf, type DayRecord } from "../../shared/goal.ts";
import { dayOf } from "../../shared/review.ts";

const day = (date: string, reviewCount = 20, goal = 20): DayRecord => ({ date, reviewCount, goal });

describe("the streak", () => {
  it.each<[string, DayRecord[], number]>([
    ["is 0 without any days", [], 0],
    ["counts days in a row, in any order", [day("2026-12-22"), day("2026-12-23"), day("2026-12-21")], 3],
    ["leaves out the day itself", [day("2026-12-23"), day("2026-12-24")], 1],
    ["stops at a missed day", [day("2026-12-20"), day("2026-12-22"), day("2026-12-23")], 2],
    ["stops at a day below its goal", [day("2026-12-21"), day("2026-12-22", 19), day("2026-12-23")], 1],
    ["is 0 when yesterday was missed", [day("2026-12-21"), day("2026-12-22")], 0],
    [
      "holds each day to its own goal",
      [day("2026-12-20", 20, 30), day("2026-12-21", 10, 10), day("2026-12-22", 20, 20), day("2026-12-23", 50, 50)],
      3,
    ],
  ])("%s", (_, records, streak) => {
    expect(streakBefore("2026-12-24", records)).toBe(streak);
  });

  it("runs across months, years and clock changes", () => {
    expect(streakBefore("2027-01-02", [day("2026-12-31"), day("2027-01-01")])).toBe(2);
    expect(streakBefore("2028-03-01", [day("2028-02-28"), day("2028-02-29")])).toBe(2);
    expect(streakBefore("2026-03-10", ["07", "08", "09"].map((d) => day(`2026-03-${d}`)))).toBe(3);
    expect(streakBefore("2026-11-03", ["01", "02"].map((d) => day(`2026-11-${d}`)))).toBe(2);
  });

  it("lasts until 4 AM on the day after a missed day", () => {
    const records = [day("2026-12-22"), day("2026-12-23")];
    const at = (date: number, hour: number, minute = 0) =>
      streakBefore(dayOf(new Date(2026, 11, date, hour, minute).getTime()), records);
    expect([at(24, 4), at(25, 3, 59), at(25, 4)]).toEqual([2, 2, 0]);
  });

  it("adds today once its goal is met", () => {
    const shown = (reviewCount: number) => streakOf({ goal: 20, reviewCount, earlierStreak: 6 });
    expect([shown(0), shown(19), shown(20), shown(23)]).toEqual([6, 6, 7, 7]);
  });
});
