import { env } from "cloudflare:workers";
import { expect, it } from "vitest";

const run = (sql: string) => env.DB.prepare(sql).run();

const insertCard = (values: Record<string, string>) => {
  const card = { id: "'x'", front: "'a'", back: "'b'", created_at: "1", updated_at: "1", ...values };
  return run(`INSERT INTO cards (${Object.keys(card)}) VALUES (${Object.values(card)})`);
};

it("starts with a daily goal of 20, in the only settings row allowed", async () => {
  const { results } = await run("SELECT * FROM settings");
  expect(results).toEqual([{ id: 1, daily_goal: 20 }]);
  await expect(run("INSERT INTO settings (id) VALUES (2)")).rejects.toThrow(/CHECK/);
});

it("accepts a draft card", async () => {
  await expect(insertCard({ state: "'draft'" })).resolves.toBeDefined();
});

it.each([
  { priority: "'urgent'" },
  { state: "'deleted'" },
  { strength: "-1" },
  { tags: "'cs'" },
  { front: "''" },
] as Record<string, string>[])("refuses a card with %j", async (values) => {
  await expect(insertCard(values)).rejects.toThrow(/CHECK/);
});

it("keeps one record per day", async () => {
  const insert = "INSERT INTO days (date, review_count, goal) VALUES ('2026-12-23', 1, 20)";
  await run(insert);
  await expect(run(insert)).rejects.toThrow(/UNIQUE/);
  await expect(run("INSERT INTO days (date, goal) VALUES ('23 Dec', 20)")).rejects.toThrow(/CHECK/);
});
