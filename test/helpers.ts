import { env } from "cloudflare:workers";
import { beforeEach, expect, vi } from "vitest";
import { ApiError } from "../src/api/client.ts";
import { app } from "../worker/index.ts";

export const signIn = (body: unknown = { password: "test-password" }, bindings: Partial<Env> = {}) =>
  app.request(
    "https://retain.test/api/session",
    { method: "POST", body: JSON.stringify(body) },
    { ...env, ...bindings },
  );

/** Before each test, removes every card and tag, and sends the app's own fetch calls to the Worker, signed in. */
export const callApiSignedIn = () =>
  beforeEach(async () => {
    await env.DB.exec("DELETE FROM cards");
    await env.DB.exec("DELETE FROM tags");
    const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;
    vi.stubGlobal("fetch", (path: string, init: RequestInit) =>
      app.request(path, { ...init, headers: { ...(init.headers as object), cookie } }, env),
    );
  });

/** Puts a draft straight into the database, because the API can't create one. */
export const storeDraft = (id: string, { tags = [] as string[], createdAt = 1 } = {}) =>
  env.DB.prepare(
    `INSERT INTO cards (id, front, back, tags, state, created_at, updated_at)
     VALUES (?1, 'a', 'b', ?2, 'draft', ?3, ?3)`,
  )
    .bind(id, JSON.stringify(tags), createdAt)
    .run();

/** The status of a request that the API refuses. */
export const refusal = async (request: Promise<unknown>) => {
  const error = await request.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(ApiError);
  return (error as ApiError).status;
};
