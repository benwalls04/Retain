import { Hono } from "hono";
import { authorize } from "./authorize.ts";
import { protectedServer, signInServer } from "./oauth.ts";
import { answerClaude } from "./tools.ts";

/** Whether an address belongs to Claude's connection. Listed in `wrangler.jsonc` too. */
export const isConnectorPath = (path: string): boolean =>
  /^\/(mcp|authorize|oauth\/.*|\.well-known\/.*)$/.test(path);

const RESOURCE_DETAILS = "/.well-known/oauth-protected-resource/mcp";

export const connector = new Hono<{ Bindings: Env }>();

connector.route("/authorize", authorize);

connector.on(["GET", "POST", "DELETE", "OPTIONS"], ["/mcp", RESOURCE_DETAILS], (c) =>
  protectedServer(new URL(c.req.url).origin, answerClaude).fetch(
    c.req.raw,
    c.env,
    c.executionCtx as ExecutionContext,
  ),
);

connector.all("*", (c) =>
  signInServer(new URL(c.req.url).origin).fetch(
    c.req.raw,
    c.env,
    c.executionCtx as ExecutionContext,
  ),
);
