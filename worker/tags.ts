import { Hono } from "hono";
import { InvalidTag } from "../shared/tags.ts";
import { readJson } from "./json.ts";
import { createTag, deleteTag, loadTags, renameTag } from "./store/tags.ts";

async function readFields(request: { json(): Promise<unknown> }, ...names: string[]) {
  const body = (await readJson(request)) as Record<string, unknown> | null | undefined;
  return names.map((name) => {
    const value = body?.[name];
    if (typeof value !== "string") throw new InvalidTag(`${name} must be text`);
    return value;
  });
}

export const tags = new Hono<{ Bindings: Env }>();

tags.get("/", async (c) => c.json(await loadTags(c.env.DB)));

/** Adds a tag inside `parent`, or at the top level when that is "". Answers with its path. */
tags.post("/", async (c) => {
  const [parent, name] = (await readFields(c.req, "parent", "name")) as [string, string];
  const { tag, isNew } = await createTag(c.env.DB, parent, name);
  return c.json({ tag }, isNew ? 201 : 200);
});

tags.patch("/", async (c) => {
  const [tag, name] = (await readFields(c.req, "tag", "name")) as [string, string];
  return c.json({ moves: await renameTag(c.env.DB, tag, name) });
});

tags.delete("/", async (c) =>
  c.json({ moves: await deleteTag(c.env.DB, c.req.query("tag") ?? "") }),
);
