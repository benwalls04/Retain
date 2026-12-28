import { Hono } from "hono";
import { InvalidCard } from "../shared/cards.ts";
import { InvalidGoal } from "../shared/goal.ts";
import { InvalidReview } from "../shared/review.ts";
import { InvalidTag } from "../shared/tags.ts";
import { cards } from "./cards.ts";
import { connector, isConnectorPath } from "./connector/index.ts";
import { goal } from "./goal.ts";
import { isPassword, requireSession, startSession } from "./session.ts";
import { CardTagMissing, NoSuchCard } from "./store/cards.ts";
import { NoSuchTag, TagNameTaken } from "./store/tags.ts";
import { tags } from "./tags.ts";

export const app = new Hono<{ Bindings: Env }>();

// The only route in front of the sign-in check. Add every other route below it.
app.post("/api/session", async (c) => {
  if (!c.env.APP_PASSWORD) return c.json({ error: "The server has no password set" }, 503);
  const body: unknown = await c.req.json().catch(() => null);
  const password = (body as { password?: unknown } | null)?.password;
  if (typeof password !== "string" || !(await isPassword(password, c.env.APP_PASSWORD))) {
    return c.json({ error: "Wrong password" }, 401);
  }
  await startSession(c);
  return c.body(null, 204);
});

app.use(requireSession);

// The app calls this on opening, to learn whether it is signed in and to renew the cookie.
app.get("/api/session", async (c) => {
  await startSession(c);
  return c.body(null, 204);
});

app.route("/api/cards", cards);
app.route("/api/tags", tags);
app.route("/api", goal);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  if (
    error instanceof InvalidCard ||
    error instanceof InvalidGoal ||
    error instanceof InvalidReview ||
    error instanceof InvalidTag
  ) {
    return c.json({ error: error.message }, 400);
  }
  if (error instanceof NoSuchCard || error instanceof NoSuchTag) {
    return c.json({ error: error.message }, 404);
  }
  if (error instanceof CardTagMissing || error instanceof TagNameTaken) {
    return c.json({ error: error.message }, 409);
  }
  console.error(error);
  return c.json({ error: "Something went wrong" }, 500);
});

export default {
  fetch(request, env, ctx) {
    // Claude signs in its own way, so its addresses stay out of the app and its cookie check.
    const { pathname } = new URL(request.url);
    return (isConnectorPath(pathname) ? connector : app).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
