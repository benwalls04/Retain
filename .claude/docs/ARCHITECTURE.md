# Retain: Architecture

Major technical decisions, each with what was chosen, why, and what was rejected. Any further major library or service needs a new entry here.

## Overview

```
iPhone home screen app ─┐
                        ├─ static React app (Cloudflare) ──> Supabase production project
Laptop browser ─────────┘                                    (Postgres + Auth)

GitHub Actions: Deploy (run by hand), weekly backup ──> private retain-backups repo
Agents and local development ──> their own local Supabase
```

There is no application server of our own. The app is static files that talk directly to Supabase.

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

### Cards are picked in the app

- **Chosen:** the app loads all active cards and picks the next one in memory. The picking logic is plain TypeScript, separate from the screens.
- **Why:** the next card appears instantly, the logic is easy to test and tune, and it leaves room for offline review.
- **Rejected:** picking in the database.

## Data

### Supabase holds the real copy of the cards

- **Chosen:** Supabase (hosted Postgres with sign-in) on the free plan. V1 needs a connection.
- **Why:** cards survive losing the phone, every device sees the same pool, and Supabase can host the V2 MCP server.
- **Rejected:** storing cards only on the phone, because Claude could not reach them and a lost phone loses them. Syncing phone and server copies, because it is the hardest option to build and offline use is only a stretch goal.

### Only the latest review numbers are kept

- **Chosen:** each card stores its strength and when it was last reviewed. Individual ratings are not stored.
- **Strength:** **Got it** raises it one level up to a maximum, and **Forgot** resets it to zero. A card becomes more likely with higher priority, lower strength and more time since it was last seen. The exact numbers live in one file.
- **Rejected:** a history of every rating, for simplicity. Detailed stats about past reviews therefore cannot be added retroactively.

### One record per day for the goal and streak

- **Chosen:** each day stores its number of reviews and the goal in force that day. The streak is the number of days in a row that the goal was met. It belongs to the day, never to a card.
- **Why:** the streak cannot be worked out from the cards' latest numbers, and saving the goal with the day means changing it later does not alter past days.

### Tags are paths on the card

- **Chosen:** each card stores its full tag paths, such as `cs/databases/indexing`. Filtering by `cs` matches `cs` and everything starting with `cs/`. The tag list is whatever the cards use.
- **Why:** simple. Renaming a tag updates each card that has it, which is easy at this size.
- **Rejected:** a separate tag table with parent links.

### Sign-in

- **Chosen:** email and password, with new sign-ups turned off. Row-level security on every table limits each account to its own rows.
- **Why:** the app is at a public address.
- **Rejected:** emailed sign-in links, which can open in Safari instead of the home screen app.

## Environments

- **Production** is one hosted Supabase project with the real cards. Only GitHub Actions gets admin access to it, and agents never do.
- **Local** is a Supabase started by the Supabase CLI on the laptop or inside a cloud session, with sample cards and a test login. Each checkout gets its own database, so tickets worked on in parallel never share one.

Database changes are migration files committed with the code. A local database is always built from those files, and the Deploy job applies them to production. A migration that deletes or rewrites data needs the user's approval in the spec.

The repo is public. Secrets, admin keys and card data never go in it.

### The Supabase CLI's experimental stack mode

- **Chosen:** `stack = true` under `[experimental]` in `supabase/config.toml`, without fixed ports, and with the CLI pinned to one version (2.119.0 or later).
- **Why:** it starts in seconds, uses about a tenth of the memory, runs several databases on one machine, and works without Docker on Linux. Windows needs Docker.
- **Risk:** its commands can change between releases, so upgrade the CLI only on purpose. The fallback is the standard Docker mode.
- **Rejected:** a hosted QA project, because tickets would share it and it would pause when idle.

### Risk: the production database can pause

Supabase pauses a free project after about a week of low activity and emails the owner about a week before. A few requests a day are typically enough to prevent it.

- **Symptom:** the deployed app cannot load or save anything.
- **Fix:** the user opens the project in the Supabase dashboard and selects **Resume project**. This works for up to a year after pausing.

## Testing

- Unit tests cover logic that can be quietly wrong: card picking, strength, streaks and nested tag matching.
- Screens are checked by the `verify` skill in a real browser against a local database. There is no separate suite of screen tests.
- iPhone-only behavior, such as the home screen install, is checked by the user.

## Deployment

- **Chosen:** a GitHub Action named Deploy that the user starts with **Run workflow**. It takes the latest `main`, runs the tests, applies migrations to production, then publishes the app to Cloudflare's free plan. It stops if any step fails.
- **Why:** tickets go straight to `main` without a PR, so the user decides when they reach the app they use every day.
- **Rejected:** deploying on every push to `main`.

### Backups

- **Chosen:** a weekly GitHub Action exports the production database to the private `retain-backups` repo.
- **Why:** Supabase's free plan has no automatic backups. The worst case is losing a week of changes.

## V2 direction

Details are left for when V2 starts.

- The MCP server runs on Supabase Edge Functions, with Supabase Auth handling Claude's sign-in.
- The daily reminder is sent by a scheduled Supabase job as a web push notification.

## Costs

The target is $0 a month. Pay only when a free limit gets in the way. The first likely upgrade is Supabase Pro at $25 a month, which removes pausing and adds daily backups.
