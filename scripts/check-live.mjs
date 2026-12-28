// Checks a running copy of the app: it loads, refuses unsigned requests, the password signs in,
// and Claude is sent to the sign-in page.
// Deploy runs this and its log is public, so it never prints the password, a cookie or a response.
// Run it after npm run build, because it expects the page that was just built.
// Usage: APP_PASSWORD=... node scripts/check-live.mjs <address>
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const RETRY_FOR_MS = Number(process.env.RETRY_FOR_MS ?? 120_000);
const RETRY_EVERY_MS = 5_000;

const address = process.argv[2];
const password = process.env.APP_PASSWORD;

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!address || !URL.canParse(address)) stop("Give the app's address, such as https://example.com");
if (!password) stop("APP_PASSWORD is not set");

const builtPage = readFileSync(new URL("../dist/client/index.html", import.meta.url), "utf8");

class CheckFailed extends Error {}

async function request(path, options) {
  const url = new URL(path, address);
  try {
    const response = await fetch(url, {
      ...options,
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    return { status: response.status, headers: response.headers, text: await response.text() };
  } catch {
    throw new CheckFailed(`${path} could not be reached`);
  }
}

function expectStatus(response, status, what) {
  if (response.status !== status) {
    throw new CheckFailed(`${what}: expected ${status}, got ${response.status}`);
  }
}

async function requestJson(path) {
  const response = await request(path);
  expectStatus(response, 200, "Loading Claude's sign-in details");
  try {
    return JSON.parse(response.text);
  } catch {
    throw new CheckFailed("Loading Claude's sign-in details: the answer is not JSON");
  }
}

async function check() {
  const page = await request("/");
  expectStatus(page, 200, "Loading the app");
  if (page.text !== builtPage) {
    throw new CheckFailed("Loading the app: the page is not the version that was just built");
  }

  expectStatus(await request("/api/cards"), 401, "Asking for cards while signed out");

  const signIn = await request("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  expectStatus(signIn, 204, "Signing in with the password");

  const cookie = signIn.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  const session = await request("/api/session", { headers: { cookie } });
  expectStatus(session, 204, "Using the sign-in cookie");

  // Claude finds the sign-in page by following these addresses.
  const refused = await request("/mcp", { method: "POST" });
  expectStatus(refused, 401, "Asking for Claude's tools without a token");
  const details = /resource_metadata="([^"]+)"/.exec(refused.headers.get("www-authenticate"))?.[1];
  if (!details) throw new CheckFailed("Asking for Claude's tools: no address for signing in");
  const [server] = (await requestJson(details)).authorization_servers ?? [];
  const signInDetails = await requestJson("/.well-known/oauth-authorization-server");
  if (server !== new URL(address).origin || signInDetails.issuer !== server) {
    throw new CheckFailed("Claude's sign-in details are for another address");
  }
  if (!signInDetails.client_id_metadata_document_supported) {
    throw new CheckFailed("Claude's sign-in details don't let Claude identify itself");
  }
}

console.log(`Checking ${new URL(address).origin}`);
// A new address or version can take a moment to be served everywhere.
const deadline = Date.now() + RETRY_FOR_MS;
for (;;) {
  try {
    await check();
    break;
  } catch (error) {
    if (!(error instanceof CheckFailed)) stop("The check failed unexpectedly");
    if (Date.now() + RETRY_EVERY_MS > deadline) stop(`Failed: ${error.message}`);
    console.log(`Not ready: ${error.message}. Trying again.`);
    await sleep(RETRY_EVERY_MS);
  }
}
console.log(
  "The app loads, refuses requests that are not signed in, accepts the password, and tells Claude where to sign in.",
);
