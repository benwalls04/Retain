import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../worker/index.ts";
import { createTag } from "../worker/store/tags.ts";
import { signIn, storeDraft } from "./helpers.ts";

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
    expect(text.replace(/\s+/g, " ")).toContain(
      "Claude will be able to see all your cards and tags, create tags, and add, edit and discard drafts. It can’t approve drafts or change your other cards.",
    );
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
  let token: string;

  /** What Claude reads from an answer, which may come as an event stream. */
  const ask = async (call: object, bindings?: Partial<Env>) => {
    const response = await callMcp(token, bindings, {}, call);
    expect(response.status).toBe(200);
    const body = await response.text();
    return JSON.parse(/^data: (.+)$/m.exec(body)?.[1] ?? body).result;
  };

  /** Uses a tool and gives back its text. */
  const callTool = async (name: string, args: object = {}, bindings?: Partial<Env>) => {
    const { content, isError } = await ask(
      { method: "tools/call", params: { name, arguments: args } },
      bindings,
    );
    return { text: content[0].text as string, refused: isError === true };
  };

  const succeed = async (name: string, args?: object) => {
    const { text, refused } = await callTool(name, args);
    expect(refused, text).toBe(false);
    return text;
  };

  const refuse = async (name: string, args?: object) => {
    const { text, refused } = await callTool(name, args);
    expect(refused, text).toBe(true);
    return text;
  };

  const addDrafts = async (...cards: object[]) => JSON.parse(await succeed("add_drafts", { cards }));
  const rows = async () => (await env.DB.prepare("SELECT * FROM cards ORDER BY rowid").all()).results;

  beforeEach(async () => {
    await env.DB.exec("DELETE FROM cards");
    await env.DB.exec("DELETE FROM tags");
    token = (await connect()).access_token;
  });

  it("marks what each tool can do, and none can approve", async () => {
    const { tools } = await ask({ method: "tools/list", params: {} });
    const hints = tools.map(
      (tool: { name: string; annotations: Record<string, boolean> }) =>
        [tool.name, tool.annotations["readOnlyHint"], tool.annotations["destructiveHint"]] as const,
    );
    expect(hints).toEqual([
      ["list_tags", true, undefined],
      ["create_tag", false, false],
      ["add_drafts", false, false],
      ["list_drafts", true, undefined],
      ["list_cards", true, undefined],
      ["edit_draft", false, true],
      ["discard_draft", false, true],
    ]);
  });

  it("keeps descriptions short enough that Claude Code doesn't cut them", async () => {
    const { tools } = await ask({ method: "tools/list", params: {} });
    for (const { description } of tools) expect(description.length).toBeLessThan(2000);
  });

  it("lists every tag by its full path, in the order of the tree", async () => {
    expect(await succeed("list_tags")).toBe("There are no tags yet.");
    await createTag(env.DB, "", "physics");
    await createTag(env.DB, "", "cs");
    await createTag(env.DB, "cs", "databases");
    expect(await succeed("list_tags")).toBe("cs\ncs/databases\nphysics");
  });

  it("creates tags under the app's rules", async () => {
    expect(await succeed("create_tag", { name: " CS " })).toBe("cs");
    expect(await succeed("create_tag", { name: "Databases", parent: "cs" })).toBe("cs/databases");
    expect(await succeed("create_tag", { name: "databases", parent: "cs" })).toBe("cs/databases");
    await succeed("create_tag", { name: "c", parent: "cs/databases" });
    await succeed("create_tag", { name: "d", parent: "cs/databases/c" });
    const tooDeep = await refuse("create_tag", { name: "e", parent: "cs/databases/c/d" });
    expect(tooDeep).toContain("at most 4 levels");
    expect(await refuse("create_tag", { name: "x", parent: "gone" })).toContain("No such parent");
    expect(await refuse("create_tag", { name: " " })).toContain("needs a name");
    expect(await refuse("create_tag", { name: "cs/apis" })).toContain("in parent");
    expect(await succeed("list_tags")).toBe("cs\ncs/databases\ncs/databases/c\ncs/databases/c/d");
  });

  it("adds one draft, with medium priority and no tag", async () => {
    const [draft] = await addDrafts({ front: " Front ", back: "Back" });
    expect(draft).toEqual({
      id: expect.any(String),
      front: "Front",
      back: "Back",
      tag: null,
      priority: "medium",
    });
    expect(await rows()).toMatchObject([
      { id: draft.id, state: "draft", priority: "medium", tags: "[]" },
    ]);
  });

  it("adds several drafts in order, and lists them with ones from before", async () => {
    expect(await succeed("list_drafts")).toBe("There are no drafts.");
    await storeDraft("by-hand");
    await createTag(env.DB, "", "cs");
    const added = await addDrafts(
      { front: "one", back: "1", tag: "cs", priority: "high" },
      { front: "two", back: "2" },
      { front: "three", back: "3" },
    );
    expect(added).toMatchObject([
      { front: "one", tag: "cs", priority: "high" },
      { front: "two" },
      { front: "three" },
    ]);
    expect(JSON.parse(await succeed("list_drafts"))).toEqual([
      ...added,
      { id: "by-hand", front: "a", back: "b", tag: null, priority: "medium" },
    ]);
  });

  it("saves nothing when any card of a batch is refused, and says which", async () => {
    const good = { front: "good", back: "b" };
    const batches: [object[], string][] = [
      [[], "cards"],
      [[good, { front: " ", back: "b" }], "Card 2: front is required"],
      [[good, { front: "a", back: "" }], "Card 2: back is required"],
      [[good, { ...good, tag: "gone/away" }], "No such tag: gone/away"],
      [[good, { ...good, tag: "a//b" }], "Card 2"],
      [[good, { ...good, priority: "urgent" }], "priority"],
      [[good, { ...good, state: "active" }], "state"],
    ];
    for (const [cards, reason] of batches) {
      expect(await refuse("add_drafts", { cards })).toContain(reason);
    }
    expect(await rows()).toEqual([]);
  });

  it("changes only the given fields of a draft", async () => {
    await createTag(env.DB, "", "cs");
    const [draft] = await addDrafts({ front: "f", back: "b" });
    const edit = async (changes: object) =>
      JSON.parse(await succeed("edit_draft", { id: draft.id, ...changes }));
    expect(await edit({ front: "new" })).toEqual({ ...draft, front: "new" });
    expect(await edit({ back: "newer", tag: "cs", priority: "low" })).toEqual({
      id: draft.id,
      front: "new",
      back: "newer",
      tag: "cs",
      priority: "low",
    });
    expect(await edit({ tag: null })).toMatchObject({ tag: null, priority: "low" });
    expect(await rows()).toMatchObject([{ front: "new", back: "newer", tags: "[]", state: "draft" }]);
  });

  it("refuses an edit that isn't valid, or that sets a state", async () => {
    const [{ id }] = await addDrafts({ front: "f", back: "b" });
    const before = await rows();
    expect(await refuse("edit_draft", { id })).toContain("Nothing to change");
    expect(await refuse("edit_draft", { id, front: " " })).toContain("front is required");
    expect(await refuse("edit_draft", { id, tag: "gone" })).toContain("No such tag: gone");
    expect(await refuse("edit_draft", { id, state: "active" })).toContain("state");
    expect(await rows()).toEqual(before);
  });

  it("discards a draft for good", async () => {
    const [first, second] = await addDrafts({ front: "1", back: "b" }, { front: "2", back: "b" });
    await succeed("discard_draft", { id: first.id });
    expect(await rows()).toMatchObject([{ id: second.id }]);
  });

  it("never changes or deletes a card that isn't a draft, or lists it as one", async () => {
    await storeDraft("active");
    await storeDraft("archived");
    await env.DB.exec("UPDATE cards SET state = id");
    const before = await rows();
    expect(await succeed("list_drafts")).toBe("There are no drafts.");
    for (const id of ["active", "archived", "made-up"]) {
      const answers = [
        await refuse("edit_draft", { id, front: "changed" }),
        await refuse("discard_draft", { id }),
      ];
      const gone = "No such draft. It may have been approved or discarded in the app.";
      expect(answers).toEqual([gone, gone]);
    }
    expect(await rows()).toEqual(before);
  });

  /** Puts an active card straight into the database. */
  const storeCard = async (
    id: string,
    { front = id, tags = [] as string[], state = "active", createdAt = 1 } = {},
  ) => {
    await storeDraft(id, { tags, createdAt });
    await env.DB.prepare("UPDATE cards SET front = ?, state = ? WHERE id = ?")
      .bind(front, state, id)
      .run();
  };

  /** One page of cards: its first line, the cards, and where the next page starts. */
  const listPage = async (args: object = {}) => {
    const [first, ...lines] = (await succeed("list_cards", args)).split("\n");
    return {
      first: first!,
      cards: lines.map((line) => JSON.parse(line)),
      after: / after set to (.+)$/.exec(first!)?.[1],
    };
  };
  const fronts = (cards: { front: string }[]) => cards.map(({ front }) => front);

  it("lists the active and archived cards, oldest first, and changes nothing", async () => {
    expect(await succeed("list_cards")).toBe("There are no cards yet.");
    await storeDraft("draft");
    expect(await succeed("list_cards")).toBe("There are no cards yet.");
    await storeCard("new", { createdAt: 2, tags: ["cs", "physics"] });
    await storeCard("old", { state: "archived" });
    const before = await rows();
    const { first, cards } = await listPage();
    expect(first).toBe("Matching cards: 2. On this page: 2. None remain after it.");
    expect(cards).toEqual([
      { front: "old", back: "b", tags: [], priority: "medium", state: "archived" },
      { front: "new", back: "b", tags: ["cs", "physics"], priority: "medium", state: "active" },
    ]);
    expect(await rows()).toEqual(before);
  });

  it("lists the cards under one tag, with the tags inside it", async () => {
    await storeCard("1", { tags: ["cs/security"] });
    await storeCard("2", { tags: ["cs/security/web"] });
    await storeCard("3", { tags: ["cs/security-tools"] });
    await storeCard("4", { tags: ["cs"] });
    await storeCard("5", { tags: ["physics", "cs/security"] });
    await createTag(env.DB, "", "empty");
    expect(fronts((await listPage({ tag: "cs/security" })).cards)).toEqual(["1", "2", "5"]);
    expect(await succeed("list_cards", { tag: "empty" })).toBe("There are no cards under empty.");
    expect(await refuse("list_cards", { tag: "security" })).toContain("No such tag: security");
  });

  it("gives every card once over several pages, while others come and go", async () => {
    const long = "x".repeat(15_000);
    const names = ["a", "b", "c", "d", "e"];
    // The same time for all, so that only the ID tells them apart.
    for (const id of names) await storeCard(id, { front: id + long, tags: ["cs"] });
    const page = await listPage({ tag: "cs" });
    expect(page.first).toMatch(/^Matching cards: 5\. On this page: 2\. Remaining after it: 3\. /);
    await env.DB.exec("DELETE FROM cards WHERE id IN ('a', 'b')");
    await storeCard("f", { front: "f", tags: ["cs"], createdAt: 2 });
    const second = await listPage({ tag: "cs", after: page.after });
    expect(second.first).toMatch(/^Matching cards: 4\. On this page: 2\. Remaining after it: 2\. /);
    const third = await listPage({ tag: "cs", after: second.after });
    expect(third.first).toBe("Matching cards: 4. On this page: 2. None remain after it.");
    const seen = [page, second, third].flatMap(({ cards }) => fronts(cards));
    expect(seen.map((front) => front[0])).toEqual([...names, "f"]);
  });

  it("gives a card that is longer than a page on its own", async () => {
    await storeCard("a");
    await storeCard("b", { front: "x".repeat(50_000) });
    await storeCard("c");
    const first = await listPage();
    const second = await listPage({ after: first.after });
    const third = await listPage({ after: second.after });
    expect([first, second, third].map(({ cards }) => cards.length)).toEqual([1, 1, 1]);
    expect(third.after).toBeUndefined();
  });

  it("refuses a made-up place to continue from", async () => {
    await storeCard("a", { front: "x".repeat(50_000) });
    await storeCard("b");
    const { after } = await listPage();
    const madeUp = ["page 2", "", "9999999999999:x", "1:a", `9${after}`, after!.slice(0, -1)];
    for (const place of madeUp) {
      expect(await refuse("list_cards", { after: place })).toContain("No such place");
    }
    await env.DB.exec("DELETE FROM cards");
    expect(await refuse("list_cards", { after: "page 2" })).toContain("No such place");
  });

  it("logs an unexpected failure without telling Claude about it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const prepare = () => {
      throw new Error("secret detail");
    };
    const answer = await callTool("list_drafts", {}, { DB: { prepare } as unknown as D1Database });
    expect(answer).toEqual({ text: "Something went wrong.", refused: true });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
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
