# Retain: Architecture

Major technical decisions, each with what was chosen, why, and what was rejected. Any further major library or service needs a new entry here.

## Overview

```
iPhone home screen app ─┐
                        ├─> Cloudflare Worker ──> Cloudflare D1 production database
Laptop browser ─────────┤   (static React app + small API)
Claude ─────────────────┘   (connector at /mcp) ──> Cloudflare KV (Claude's sign-in)

GitHub Actions: Deploy (run by hand), weekly backup ──> private retain-backups repo
Agents and local development ──> their own local D1 database
```

One Cloudflare Worker serves the app's static files and a small API under `/api`. Only the API and the connector talk to the database.

## App

### Web app installed on the iPhone home screen

- **Chosen:** a web app added to the home screen, which also works in a laptop browser. The layout is designed for the phone and stays clean on a wide screen, with keyboard shortcuts for flipping, rating and saving a card.
- **Why:** it costs nothing, never expires, updates without reinstalling, and makes adding cards from a laptop easy.
- **Rejected:** Expo, because installing its cloud builds on an iPhone needs the $99/year Apple Developer Program. Swift, because it needs a Mac and cloud agents on Linux could not run the app.
- **Cost of this choice:** no home screen widget or Siri, and reminders have to be sent by a server. iOS may clear the app's stored data after long disuse, which at worst means signing in again.

### React, TypeScript and Vite

- **Chosen:** React with TypeScript, built by Vite into static files.
- **Why:** widely used, and agents know it well.
- **Rejected:** Next.js, because its server features are not needed.

### Tailwind CSS and TanStack Query

- **Chosen:** Tailwind for styling. TanStack Query for loading and saving data, including refreshing when the app regains focus, so cards added on the laptop show up on the phone.

### Hono for the API

- **Chosen:** Hono, a small library for routing requests in a Worker, which also signs and checks cookies.
- **Why:** one check can sit in front of every route, and later tickets add routes without extending code of our own.
- **Rejected:** routing by hand, which each ticket would have to keep extending.

### React Router for navigation

- **Chosen:** React Router, used only to match addresses to screens. Data loading stays with TanStack Query.
- **Why:** each screen has its own address, and reload and the back button work.
- **Rejected:** our own small router, for the same reason as with the API.

### Cards are picked in the app

- **Chosen:** the app loads all active cards and picks the next one in memory. The picking logic is plain TypeScript, separate from the screens.
- **Why:** the next card appears instantly, the logic is easy to test and tune, and it leaves room for offline review.
- **Rejected:** picking in the database.

## Data

### Cloudflare D1 holds the real copy of the cards

- **Chosen:** Cloudflare D1, a hosted SQLite database, on the free plan, reached through a small TypeScript API in the same Worker that serves the app. V1 needs a connection.
- **Why:** cards survive losing the phone, and every device sees the same pool. The app needs a Cloudflare account anyway, so hosting, API and database are one service, deployed together. It can also host the V2 MCP server.
- **Rejected:** Supabase, because the user has no free project slots left and Pro costs $25 a month. Neon, because its sign-in and data API have no local version for agents to test against. Firebase, because it is not SQL. Storing cards only on the phone, because Claude could not reach them and a lost phone loses them. Syncing phone and server copies, because it is the hardest option to build and offline use is only a stretch goal.
- **Cost of this choice:** we maintain the API and its sign-in check ourselves.

### Only the latest review numbers are kept

- **Chosen:** each card stores its strength and when it was last reviewed. Individual ratings are not stored.
- **Strength:** **Got it** raises it one level up to a maximum, and **Forgot** resets it to zero. A card becomes more likely with higher priority, lower strength and more time since it was last seen. The exact numbers live in one file.
- **Rejected:** a history of every rating, for simplicity. Detailed stats about past reviews therefore cannot be added retroactively.

### One record per day for the goal and streak

- **Chosen:** each day stores its number of reviews and the goal in force that day. The streak is the number of days in a row that the goal was met. It belongs to the day, never to a card. The current goal is in a settings table with a single row.
- **Why:** the streak cannot be worked out from the cards' latest numbers, and saving the goal with the day means changing it later does not alter past days.

### Tags are paths on the card

- **Chosen:** each card stores its tag's full path, such as `cs/databases/indexing`. A small `tags` table lists the path of every tag, so a tag can exist without cards. Filtering by `cs` matches `cs` and everything starting with `cs/`.
- **Why:** simple. Renaming or deleting a tag updates its cards and the table in one transaction, which is easy at this size.
- **One tag per card:** the API refuses more. The card's column is still a list, from when a card could have several, so no card had to be rewritten and an older card with several keeps them until the user chooses one.
- **Rejected:** a tag table with parent links.

### A draft is a card with a state

- **Chosen:** a draft is a row in the cards table whose state is `draft`. Approving it changes the state to active, and nothing can become a draft again. The app loads drafts separately from the other cards.
- **Why:** drafts have the same fields and follow renamed tags like any card, and approving is one small update.
- **Rejected:** a separate table, because it would repeat the same fields and copy a row on every approval.

### Sign-in

- **Chosen:** one long generated password, kept as a Worker secret. Signing in sets a long-lived, signed, HTTP-only cookie. Its signing key is derived from the password, so changing the password signs out every device. One check in front of the whole API refuses any request without a valid cookie, except signing in. There are no accounts, so tables have no owner column.
- **Why:** the app is at a public address and has one user. A long random password cannot realistically be guessed, and needs no user table or password hashing.
- **Rejected:** user accounts, because there is only one user. Emailed sign-in links, which can open in Safari instead of the home screen app.

## Environments

- **Production** is one D1 database with the real cards. Only GitHub Actions gets admin access to it, and agents never do.
- **Local** is a D1 database run by Wrangler, Cloudflare's command line tool, on the laptop or inside a cloud session, with sample cards and a test password. It is a file inside the checkout and needs no Docker or Cloudflare account. Tickets worked on in parallel never share one.

Database changes are migration files committed with the code. A local database is always built from those files, and the Deploy job applies them to production. A migration that deletes or rewrites data needs the user's approval in the spec.

The repo is public. Secrets, admin keys and card data never go in it.

## Testing

- Unit tests cover logic that can be quietly wrong: card picking, strength, streaks and nested tag matching.
- Screens are checked by the `verify` skill in a real browser against a local database. There is no separate suite of screen tests.
- iPhone-only behavior, such as the home screen install, is checked by the user.

### Vitest runs the tests

- **Chosen:** Vitest with `@cloudflare/vitest-plugin`, Cloudflare's add-on that runs tests inside the Workers runtime against a real local D1 database built from the migrations.
- **Why:** API tests exercise the real SQL and sign-in check, with nothing mocked.
- **Rejected:** plain Vitest with a mocked database, which would not catch a wrong query.

### Playwright CLI drives the browser

- **Chosen:** Playwright CLI, pinned to one version in the repo, with its skill committed under `.claude/skills`. The `verify` skill uses it for every browser check, on the laptop and in cloud threads, which come with Chrome.
- **Why:** agents can click, type and take screenshots step by step without writing scripts, and it uses less context than an MCP server.
- **Rejected:** Playwright MCP, because cloud threads in a Claude project do not load MCP servers from the repo. ChromeDriver, because every check needs a script, though it is the fallback if Playwright CLI does not work in the cloud.

## Deployment

- **Chosen:** a GitHub Action named Deploy that the user starts with **Run workflow**. It takes the latest `main`, runs the tests, applies migrations to production, then publishes the Worker to Cloudflare's free plan and checks that the live app loads, accepts the password and tells Claude where to sign in. It stops if any step fails.
- **Why:** tickets go straight to `main` without a PR, so the user decides when they reach the app they use every day.
- **Rejected:** deploying on every push to `main`.

### Backups

- **Chosen:** a weekly GitHub Action exports the production database to the private `retain-backups` repo. Each run first restores the export into a throwaway local database, so a backup that cannot be restored is never saved, and enables its own schedule again, because GitHub turns schedules off after 60 quiet days.
- **Why:** it keeps a copy outside Cloudflare. D1 can also be rolled back to any point in the last 7 days on the free plan, which covers recent mistakes.

## V2 direction

### The Claude connector shares the app's Worker and functions

- **Chosen:** an MCP server at `/mcp` in the existing Worker. The logic for cards, drafts and tags moves out of the API routes into shared functions that `/api` and `/mcp` both call.
- **Why:** the rules exist once, and there is one deployment.
- **Rejected:** a separate Worker with its own SQL, because the rules could drift apart. Calling `/api` over HTTP, because the Worker would call itself and need a second sign-in. Cloudflare recommends separate Workers for sign-in and MCP, which is more than one user needs.

### Claude signs in with OAuth

- **Chosen:** Cloudflare's OAuth library, with a Retain page that asks for the app password and an **Allow** button. Only Claude's own callback addresses are accepted, including Claude Code's on localhost. Changing the password disconnects Claude. Grants and tokens are kept in a Cloudflare KV store, which the first Deploy creates.
- **Why:** Claude never sees the password, access can be ended, and it would carry over if the app ever had several users.
- **Rejected:** a fixed token pasted into Claude, which is less to build but works until replaced if it leaks.

### The official MCP library answers Claude

- **Chosen:** `@modelcontextprotocol/server`, with `zod` to describe what each tool takes. It answers each request on its own, so nothing is kept between requests.
- **Why:** Claude's apps speak more than one version of the protocol, and the library handles each of them and follows its changes.
- **Rejected:** writing the protocol by hand, which we would have to maintain. Cloudflare's `agents` package, which brings much more than one small connector needs.

### Daily reminder

- Details are left for when it starts. The daily reminder is sent by a scheduled Worker as a web push notification.

## Costs

The target is $0 a month. Pay only when a free limit gets in the way. The first likely upgrade is Cloudflare's Workers Paid plan at $5 a month, which raises the daily limits.
