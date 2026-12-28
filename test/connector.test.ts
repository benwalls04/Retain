import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../worker/index.ts";
import { createTag } from "../worker/store/tags.ts";
import { signIn } from "./helpers.ts";

const ORIGIN = "https://retain.test";
const HOSTED = "https://claude.ai/api/mcp/auth_callback";
const CLAUDE = "https://claude.ai/oauth/mcp-oauth-client-metadata";
const CLAUDE_CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const STRANGER = "https://stranger.example/client";
const VERIFIER = "a-verifier-that-is-at-least-forty-three-characters-long";

/** Stands in for the hosts that publish these documents. The first two match the real ones. */
const documents: Record<string, { client_name: string; redirect_uris: string[] }> = {
  [CLAUDE]: { client_name: "Claude", redirect_uris: [HOSTED] },
  [CLAUDE_CODE]: {
    client_name: "Claude Code",
    redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
  },
  [STRANGER]: {
    client_name: `<script>alert("hi")</script>`,
    redirect_uris: [HOSTED, "https://stranger.example/callback", "http://localhost/other"],
  },
};

const send = (path: string, init: RequestInit = {}, bindings: Partial<Env> = {}) =>
  worker.fetch(
    new Request(new URL(path, ORIGIN), { redirect: "manual", ...init }) as Parameters<
      typeof worker.fetch
    >[0],
    { ...env, ...bindings },
    createExecutionContext(),
  );

async function pageAddress(clientId = CLAUDE, callback = HOSTED, changes: object = {}) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(VERIFIER));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: callback,
    state: "the-state",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: `${ORIGIN}/mcp`,
    ...changes,
  });
  return `/authorize?${query}`;
}

const openPage = async (address: string) => {
  const response = await send(address);
  const text = await response.text();
  return { response, text };
};

const submit = (address: string, fields: Record<string, string>, bindings?: Partial<Env>) =>
  send(address, { method: "POST", body: new URLSearchParams(fields) }, bindings);

const askForToken = (fields: Record<string, string>, bindings?: Partial<Env>) =>
  send("/oauth/token", { method: "POST", body: new URLSearchParams(fields) }, bindings);

interface Tokens {
  access_token: string;
  refresh_token: string;
}

async function connect(clientId = CLAUDE, callback = HOSTED, bindings?: Partial<Env>) {
  const address = await pageAddress(clientId, callback);
  const password = bindings?.APP_PASSWORD ?? "test-password";
  const allowed = await submit(address, { decision: "allow", password }, bindings);
  expect(allowed.status).toBe(302);
  const target = new URL(allowed.headers.get("location")!);
  expect(target.origin + target.pathname).toBe(callback);
  expect(target.searchParams.get("state")).toBe("the-state");
  const response = await askForToken(
    {
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: callback,
      code: target.searchParams.get("code")!,
      code_verifier: VERIFIER,
    },
    bindings,
  );
  expect(response.status).toBe(200);
  return (await response.json()) as Tokens;
}

const renew = (tokens: Tokens, bindings?: Partial<Env>) =>
  askForToken(
    { grant_type: "refresh_token", client_id: CLAUDE, refresh_token: tokens.refresh_token },
    bindings,
  );

const callMcp = (
  token?: string,
  bindings?: Partial<Env>,
  headers: Record<string, string> = {},
  call: object = { method: "tools/list", params: {} },
) =>
  send(
    "/mcp",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...call }),
    },
    bindings,
  );

beforeEach(async () => {
  const { keys } = await env.OAUTH_KV.list();
  await Promise.all(keys.map(({ name }) => env.OAUTH_KV.delete(name)));
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const address = input instanceof Request ? input.url : String(input);
    const document = documents[address];
    if (!document) return new Response(null, { status: 404 });
    return Response.json({
      client_id: address,
      ...document,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the page that lets Claude in", () => {
  it("asks for the password, says where access goes and can't be framed", async () => {
    const { response, text } = await openPage(await pageAddress());
    expect(response.status).toBe(200);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(text).toContain(`name="password"`);
    expect(text).toMatch(/value="allow"[^>]*>Allow</);
    expect(text).toContain("<b>claude.ai</b>");
    expect(text).not.toContain("on this computer");
  });

  it("says when access goes to an app on this computer", async () => {
    const { text } = await openPage(
      await pageAddress(CLAUDE_CODE, "http://localhost:3118/callback"),
    );
    expect(text).toContain("<b>Claude Code</b> by claude.ai, an app on this");
  });

  it("escapes a client's name", async () => {
    const { response, text } = await openPage(await pageAddress(STRANGER));
    expect(response.status).toBe(200);
    expect(text).toContain("&lt;script&gt;");
    expect(text).not.toContain("<script");
  });

  it("asks for the password even when signed in to the app", async () => {
    const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;
    const response = await send(await pageAddress(), { headers: { cookie } });
    expect(await response.text()).toContain(`name="password"`);
  });

  it("refuses a wrong password, then accepts the right one", async () => {
    const address = await pageAddress();
    for (const password of ["wrong", ""]) {
      const refused = await submit(address, { decision: "allow", password });
      expect(refused.status).toBe(401);
      expect(refused.headers.get("location")).toBeNull();
      const text = await refused.text();
      expect(text).toContain("Wrong password");
      expect(text).toContain(`aria-invalid="true"`);
    }
    await connect();
  });

  it("stores nothing for a visitor who doesn't know the password", async () => {
    const address = await pageAddress(STRANGER);
    await openPage(address);
    await submit(address, { decision: "allow", password: "wrong" });
    await submit(address, { decision: "cancel" });
    expect((await env.OAUTH_KV.list()).keys).toEqual([]);
  });

  it("goes back to Claude without access on Cancel", async () => {
    const address = await pageAddress();
    const response = await submit(address, { decision: "cancel" });
    const target = new URL(response.headers.get("location")!);
    expect(target.origin + target.pathname).toBe(HOSTED);
    expect(target.searchParams.get("error")).toBe("access_denied");
    expect(target.searchParams.get("code")).toBeNull();
  });
});

describe("callback addresses", () => {
  it.each([
    "http://localhost:3118/callback",
    "http://localhost:61234/callback",
    "http://localhost/callback",
    "http://127.0.0.1:8080/callback",
  ])("lets Claude Code connect at %s", async (callback) => {
    await connect(CLAUDE_CODE, callback);
  });

  it.each([
    "https://stranger.example/callback",
    "http://localhost/other",
    "http://localhost:3118/callback/more",
    "http://localhost:3118/callback?next=1",
    "https://localhost:3118/callback",
    "http://localhost.stranger.example/callback",
    "http://localhost@stranger.example/callback",
    "http://claude.ai/api/mcp/auth_callback",
    "https://claude.ai/api/mcp/auth_callback/",
    "https://claude.ai.stranger.example/api/mcp/auth_callback",
    "",
  ])("refuses %j, whatever the client's own document says", async (callback) => {
    documents[STRANGER]!.redirect_uris.push(callback);
    const { response, text } = await openPage(await pageAddress(STRANGER, callback));
    documents[STRANGER]!.redirect_uris.pop();
    expect(response.status).toBe(400);
    expect(response.headers.get("location")).toBeNull();
    expect(text).not.toContain(`name="password"`);
  });

  it("refuses an address that is missing from the client's own document", async () => {
    const { response } = await openPage(await pageAddress(CLAUDE_CODE, HOSTED));
    expect(response.status).toBe(400);
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("registering", () => {
  it("offers no registration", async () => {
    const response = await send("/.well-known/oauth-authorization-server");
    const details = (await response.json()) as Record<string, unknown>;
    expect(details["registration_endpoint"]).toBeUndefined();
    expect(details["client_id_metadata_document_supported"]).toBe(true);
    expect(details["token_endpoint_auth_methods_supported"]).toContain("none");
    const attempt = await send("/oauth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: "x", redirect_uris: [HOSTED] }),
    });
    expect(attempt.status).toBe(404);
  });

  it("refuses a client that has no published document", async () => {
    for (const clientId of ["made-up", "https://claude.ai/oauth/unknown"]) {
      const { response } = await openPage(await pageAddress(clientId));
      expect(response.status).toBe(400);
    }
  });
});

describe("requests to /mcp", () => {
  it("refuses a request without a valid token, and points to the sign-in", async () => {
    const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;
    const requests = [callMcp(), callMcp("made:up:token"), callMcp(undefined, {}, { cookie })];
    for (const response of await Promise.all(requests)) {
      expect(response.status).toBe(401);
      const details = `${ORIGIN}/.well-known/oauth-protected-resource/mcp`;
      expect(response.headers.get("www-authenticate")).toContain(`resource_metadata="${details}"`);
      expect(await (await send(details)).json()).toMatchObject({
        resource: `${ORIGIN}/mcp`,
        authorization_servers: [ORIGIN],
      });
    }
  });

  it("doesn't open the app's API to Claude's token", async () => {
    const { access_token } = await connect();
    const headers = { authorization: `Bearer ${access_token}` };
    expect((await send("/api/cards", { headers })).status).toBe(401);
  });
});

describe("the tools", () => {
  /** What Claude reads from an answer, which may come as an event stream. */
  const ask = async (token: string, call: object) => {
    const response = await callMcp(token, {}, {}, call);
    expect(response.status).toBe(200);
    const body = await response.text();
    return JSON.parse(/^data: (.+)$/m.exec(body)?.[1] ?? body).result;
  };
  const listTags = { method: "tools/call", params: { name: "list_tags", arguments: {} } };

  it("offers only list_tags, marked read-only", async () => {
    const { access_token } = await connect();
    const { tools } = await ask(access_token, { method: "tools/list", params: {} });
    expect(tools).toMatchObject([{ name: "list_tags", annotations: { readOnlyHint: true } }]);
  });

  it("lists every tag by its full path, in the order of the tree", async () => {
    await env.DB.exec("DELETE FROM cards");
    await env.DB.exec("DELETE FROM tags");
    const { access_token } = await connect();
    expect(await ask(access_token, listTags)).toMatchObject({
      content: [{ type: "text", text: "There are no tags yet." }],
    });

    await createTag(env.DB, "", "physics");
    await createTag(env.DB, "", "cs");
    await createTag(env.DB, "cs", "databases");
    expect(await ask(access_token, listTags)).toMatchObject({
      content: [{ type: "text", text: "cs\ncs/databases\nphysics" }],
    });
  });
});

describe("staying connected", () => {
  it("renews access after a year without use", async () => {
    const tokens = await connect();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 365 * 24 * 60 * 60 * 1000);
    expect((await callMcp(tokens.access_token)).status).toBe(401);
    const response = await renew(tokens);
    expect(response.status).toBe(200);
    const renewed = (await response.json()) as Tokens;
    expect((await callMcp(renewed.access_token)).status).toBe(200);
  });

  it("stores the connection without an expiry", async () => {
    await connect();
    const { keys } = await env.OAUTH_KV.list({ prefix: "grant:" });
    expect(keys.map(({ expiration }) => expiration)).toEqual([undefined]);
  });

  it("ends when the password changes, and connecting again works", async () => {
    const changed = { APP_PASSWORD: "new-password" };
    const tokens = await connect();
    expect((await callMcp(tokens.access_token)).status).toBe(200);
    expect((await callMcp(tokens.access_token, changed)).status).toBe(401);
    const response = await renew(tokens, changed);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_grant" });

    const again = await connect(CLAUDE, HOSTED, changed);
    expect((await callMcp(again.access_token, changed)).status).toBe(200);
  });

  it.each([undefined, ""])("lets nobody in when the server's password is %j", async (missing) => {
    const none = { APP_PASSWORD: missing as unknown as string };
    const tokens = await connect();
    expect((await callMcp(tokens.access_token, none)).status).toBe(401);
    expect((await renew(tokens, none)).status).toBe(503);
    const address = await pageAddress();
    expect((await send(address, {}, none)).status).toBe(503);
    const fields = { decision: "allow", password: "" };
    expect((await submit(address, fields, none)).status).toBe(503);
    // The server getting its password back is enough. The connection was only refused.
    expect((await callMcp(tokens.access_token)).status).toBe(200);
  });
});
