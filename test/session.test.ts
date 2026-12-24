import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../worker/index.ts";
import { SESSION_SECONDS } from "../worker/session.ts";
import { signIn } from "./helpers.ts";

const session = (cookie: string, bindings: Partial<Env> = {}) =>
  app.request("/api/session", { headers: { cookie } }, { ...env, ...bindings });

afterEach(() => vi.useRealTimers());

describe("signing in", () => {
  it("sets a long-lived, HTTP-only cookie for the right password", async () => {
    const response = await signIn();
    expect(response.status).toBe(204);
    const cookie = response.headers.get("set-cookie");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
  });

  it.each([{ password: "wrong" }, { password: "" }, { password: 1 }, {}, null, "test-password"])(
    "refuses %j",
    async (body) => {
      const response = await signIn(body);
      expect(response.status).toBe(401);
      expect(response.headers.get("set-cookie")).toBeNull();
    },
  );

  it.each([undefined, ""])("lets nobody in when the server's password is %j", async (missing) => {
    const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;
    const noPassword = { APP_PASSWORD: missing as unknown as string };
    expect((await signIn({ password: "" }, noPassword)).status).toBe(503);
    expect((await signIn({ password: "undefined" }, noPassword)).status).toBe(503);
    expect((await session(cookie, noPassword)).status).toBe(401);
  });
});

describe("the sign-in check", () => {
  // Read from the app itself, so a route added later is covered without editing this test.
  const routes = app.routes
    .filter(({ method }) => method !== "ALL")
    .map(({ method, path }) => ({ method, path }))
    .filter(({ method, path }) => !(method === "POST" && path === "/api/session"));

  it("finds the routes to check", () => {
    expect(routes).toContainEqual({ method: "DELETE", path: "/api/cards/:id" });
    expect(routes.length).toBeGreaterThanOrEqual(5);
  });

  it.each([...routes, { method: "GET", path: "/api/unknown" }, { method: "GET", path: "/api" }])(
    "refuses $method $path without a valid cookie",
    async ({ method, path }) => {
      const cookies = ["", "retain_session=", `retain_session=${Date.now()}.forged`];
      for (const cookie of cookies) {
        const response = await app.request(path, { method, headers: { cookie } }, env);
        expect(response.status).toBe(401);
      }
    },
  );

  it("refuses an altered cookie", async () => {
    const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;
    expect((await session(cookie)).status).toBe(204);
    const later = cookie.replace(/=(\d+)/, (_, issued) => `=${Number(issued) + 1}`);
    expect(later).not.toBe(cookie);
    expect((await session(later)).status).toBe(401);
  });

  it("refuses a cookie after the password changes", async () => {
    const cookie = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;
    expect((await session(cookie, { APP_PASSWORD: "new-password" })).status).toBe(401);
  });

  it("refuses an expired cookie, and opening the app renews it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const first = (await signIn()).headers.get("set-cookie")!.split(";")[0]!;

    vi.setSystemTime(Date.now() + (SESSION_SECONDS - 1) * 1000);
    const renewal = await session(first);
    expect(renewal.status).toBe(204);
    const renewed = renewal.headers.get("set-cookie")!.split(";")[0]!;

    vi.setSystemTime(Date.now() + 1000);
    expect((await session(first)).status).toBe(401);
    expect((await session(renewed)).status).toBe(204);
  });
});
