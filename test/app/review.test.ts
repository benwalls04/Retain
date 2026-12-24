import { describe, expect, it } from "vitest";
import { dayOf, nextStrength } from "../../shared/review.ts";

describe("strength", () => {
  it("goes up one level for Got it, up to 5", () => {
    expect([0, 1, 4, 5].map((strength) => nextStrength(strength, "got-it"))).toEqual([1, 2, 5, 5]);
  });

  it("goes back to zero for Forgot", () => {
    expect([0, 3, 5].map((strength) => nextStrength(strength, "forgot"))).toEqual([0, 0, 0]);
  });
});

describe("the local day", () => {
  it("runs in a time zone with clock changes", () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(300);
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(240);
  });

  it.each([
    ["3:59 AM belongs to the day before", new Date(2026, 11, 23, 3, 59, 59, 999), "2026-12-22"],
    ["4 AM starts the day", new Date(2026, 11, 23, 4), "2026-12-23"],
    ["just before midnight", new Date(2026, 11, 23, 23, 59), "2026-12-23"],
    ["after midnight on the first of a month", new Date(2026, 2, 1, 1), "2026-02-28"],
    ["after midnight on New Year's Day", new Date(2027, 0, 1, 2), "2026-12-31"],
    ["3:59 AM after clocks go forward", new Date(2026, 2, 8, 3, 59), "2026-03-07"],
    ["4 AM after clocks go forward", new Date(2026, 2, 8, 4), "2026-03-08"],
    ["3:59 AM after clocks go back", new Date(2026, 10, 1, 3, 59), "2026-10-31"],
    ["4 AM after clocks go back", new Date(2026, 10, 1, 4), "2026-11-01"],
  ])("%s", (_, time, day) => {
    expect(dayOf(time.getTime())).toBe(day);
  });
});
