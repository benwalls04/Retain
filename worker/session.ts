import type { Context, MiddlewareHandler } from "hono";
import { getSignedCookie, setSignedCookie } from "hono/cookie";

type AppEnv = { Bindings: Env };

const COOKIE = "retain_session";
/** 400 days, the longest a browser keeps a cookie. */
export const SESSION_SECONDS = 400 * 24 * 60 * 60;

const encoder = new TextEncoder();

/**
 * A key derived from the password, so whatever it protects stops working when the password changes.
 * Each use has its own label, so that no key can stand in for another.
 */
export async function keyFromPassword(password: string, label: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", key, encoder.encode(label));
}

const signingKey = (password: string) => keyFromPassword(password, "retain session cookie");

export async function isPassword(candidate: string, password: string): Promise<boolean> {
  // Hashing first gives both sides the same length, which timingSafeEqual needs.
  const [a, b] = await Promise.all(
    [candidate, password].map((text) => crypto.subtle.digest("SHA-256", encoder.encode(text))),
  );
  return crypto.subtle.timingSafeEqual(a!, b!);
}

/** Sets a cookie holding its issue time, or replaces it with a fresh one. */
export async function startSession(c: Context<AppEnv>): Promise<void> {
  await setSignedCookie(c, COOKIE, String(Date.now()), await signingKey(c.env.APP_PASSWORD), {
    path: "/",
    httpOnly: true,
    sameSite: "Strict",
    secure: new URL(c.req.url).protocol === "https:",
    maxAge: SESSION_SECONDS,
  });
}

export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  const password = c.env.APP_PASSWORD;
  if (password) {
    const issuedAt = await getSignedCookie(c, await signingKey(password), COOKIE);
    if (issuedAt && Date.now() - Number(issuedAt) < SESSION_SECONDS * 1000) return next();
  }
  return c.json({ error: "Not signed in" }, 401);
};
