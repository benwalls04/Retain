import { env } from "cloudflare:workers";
import { app } from "../worker/index.ts";

export const signIn = (body: unknown = { password: "test-password" }, bindings: Partial<Env> = {}) =>
  app.request(
    "https://retain.test/api/session",
    { method: "POST", body: JSON.stringify(body) },
    { ...env, ...bindings },
  );
