import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { html } from "hono/html";
import styles from "../../src/styles.css?url";

// `html` escapes every value put into it. The client's name comes from outside.

type Content = ReturnType<typeof html>;

const page = (title: string, content: Content) => html`<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <title>${title}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <meta name="color-scheme" content="light dark" />
      <meta name="robots" content="noindex" />
      <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      <link rel="stylesheet" href="${styles}" />
    </head>
    <body>
      <main class="mx-auto flex min-h-dvh max-w-[430px] flex-col justify-center px-6 py-10">
        ${content}
      </main>
    </body>
  </html>`;

/** Laid out like the app's sign-in screen. */
export const allowPage = (client: ConsentDescription, wrongPassword: boolean) =>
  page(
    "Connect Claude to Retain",
    html`<h1 class="mb-3.5 text-center text-4xl leading-tight font-semibold text-balance">
        Connect Claude to Retain
      </h1>
      <p class="text-center text-balance">
        Claude will be able to see all your cards and tags, create tags, and add, edit and discard
        drafts. It can’t approve drafts or change your other cards.
      </p>
      <p class="mt-3.5 mb-[22px] text-center text-sm text-balance text-muted">
        ${client.redirectIsLoopback
          ? html`Access goes to <b>${client.clientName}</b> by ${client.clientDomain}, an app on this
              computer (${client.redirectHost}). Allow it only if you just started connecting from there.`
          : html`Access goes to <b>${client.clientName}</b> at <b>${client.redirectHost}</b>.`}
      </p>
      <form method="post" class="flex flex-col gap-3.5">
        <!-- Password managers save a password under a username. -->
        <input type="text" autocomplete="username" value="retain" readonly hidden />
        <input
          type="password"
          name="password"
          autocomplete="current-password"
          aria-label="Password"
          aria-invalid="${String(wrongPassword)}"
          placeholder="Password"
          required
          class="field"
        />
        <button name="decision" value="allow" class="btn">Allow</button>
        <button name="decision" value="cancel" formnovalidate class="btn bg-chip text-ink">
          Cancel
        </button>
        <p role="alert" class="min-h-[1.4em] text-center text-danger">
          ${wrongPassword ? "Wrong password" : ""}
        </p>
      </form>`,
  );

export const problemPage = (problem: string) =>
  page(
    "Can’t connect",
    html`<h1 class="mb-3.5 text-center text-4xl font-semibold">Can’t connect</h1>
      <p class="text-center text-balance">${problem}</p>`,
  );
