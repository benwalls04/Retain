import { Hono } from "hono";
import {
  parseDay,
  parseGoalChange,
  streakBefore,
  type DayRecord,
  type Progress,
} from "../shared/goal.ts";
import { readJson } from "./json.ts";

export const goal = new Hono<{ Bindings: Env }>();

goal.get("/progress", async (c) => {
  const day = parseDay(c.req.query("day"));
  const [settings, days] = await c.env.DB.batch([
    c.env.DB.prepare("SELECT daily_goal AS goal FROM settings"),
    c.env.DB.prepare(
      "SELECT date, review_count AS reviewCount, goal FROM days WHERE date <= ?",
    ).bind(day),
  ]);
  const records = days!.results as DayRecord[];
  const today = records.find(({ date }) => date === day);
  const progress: Progress = {
    goal: today?.goal ?? (settings!.results[0] as { goal: number }).goal,
    reviewCount: today?.reviewCount ?? 0,
    earlierStreak: streakBefore(day, records),
  };
  return c.json(progress);
});

goal.put("/goal", async (c) => {
  const change = parseGoalChange(await readJson(c.req));
  // Only that day's record changes, and only if it has one, so past days keep their goal.
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE settings SET daily_goal = ?").bind(change.goal),
    c.env.DB.prepare("UPDATE days SET goal = ? WHERE date = ?").bind(change.goal, change.day),
  ]);
  return c.body(null, 204);
});
