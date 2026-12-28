import {
  AuthorizationError,
  authorizationErrorRedirect,
  CimdFetchError,
} from "@cloudflare/workers-oauth-provider";
import { Hono, type Context } from "hono";
import { isPassword } from "../session.ts";
import { isClaudeCallback } from "./callbacks.ts";
import { connectionFor, signInServer } from "./oauth.ts";
import { allowPage, problemPage } from "./page.ts";

type AppEnv = { Bindings: Env };

/**
 * What Claude is asking for, checked by the library. It is all in the page's address, which the form
 * posts back to, so nothing is stored for a visitor who doesn't know the password. The password is
 * typed every time, which is also what stops another site from submitting the form.
 */
async function readRequest(c: Context<AppEnv>) {
  const oauth = signInServer(new URL(c.req.url).origin).getOAuthApi(c.env);
  const request = await oauth.parseAuthRequest(new Request(c.req.url));
  if (!isClaudeCallback(request.redirectUri)) throw new NotClaude();
  return { oauth, request };
}

class NotClaude extends Error {}

async function showPage(c: Context<AppEnv>, wrongPassword: boolean) {
  const { oauth, request } = await readRequest(c);
  const client = await oauth.describeConsent(request);
  return c.html(allowPage(client, wrongPassword), wrongPassword ? 401 : 200);
}

const problem = (c: Context<AppEnv>, text: string, status: 400 | 500 | 503) =>
  c.html(problemPage(text), status);

export const authorize = new Hono<AppEnv>();

authorize.use(async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("Content-Security-Policy", "frame-ancestors 'none'");
  c.header("X-Frame-Options", "DENY");
  if (!c.env.APP_PASSWORD) return problem(c, "The server has no password set.", 503);
  // Checked before anything else, so no answer, not even an error, goes to another address.
  if (!isClaudeCallback(c.req.query("redirect_uri") ?? "")) throw new NotClaude();
  return next();
});

authorize.get("/", (c) => showPage(c, false));

authorize.post("/", async (c) => {
  const form = await c.req.formData().catch(() => new FormData());
  if (form.get("decision") === "cancel") {
    const { request } = await readRequest(c);
    return c.redirect(authorizationErrorRedirect(request, "access_denied"));
  }
  const password = String(form.get("password") ?? "");
  if (!(await isPassword(password, c.env.APP_PASSWORD))) return showPage(c, true);

  const { oauth, request } = await readRequest(c);
  const { redirectTo } = await oauth.completeAuthorization({
    request,
    userId: "owner",
    metadata: {},
    scope: request.scope,
    props: await connectionFor(c.env.APP_PASSWORD),
  });
  return c.redirect(redirectTo);
});

authorize.onError((error, c) => {
  if (error instanceof NotClaude) {
    return problem(c, "This request didn’t come from Claude.", 400);
  }
  if (error instanceof AuthorizationError) {
    if (error.redirectTo) return c.redirect(error.redirectTo);
    return problem(c, "This request isn’t valid. Start connecting from Claude again.", 400);
  }
  if (error instanceof CimdFetchError) {
    return problem(c, "Retain couldn’t check that this is Claude. Try again.", 400);
  }
  console.error(error);
  return problem(c, "Something went wrong. Try again.", 500);
});
