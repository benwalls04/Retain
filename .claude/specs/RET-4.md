# RET-4: App skeleton

## Goal

The base every other V1 ticket builds on: sign in, move between three empty screens, and store cards through an API, all running locally from a fresh clone.

## Behavior

1. A signed-out visitor sees only the sign-in screen, whatever address they open. The test password signs in. A wrong password shows "Wrong password" and does not. A reload keeps the user signed in.
2. Every `/api` route except `POST /api/session` answers 401 without a valid cookie, including unknown routes. A missing, altered or expired cookie is not valid. If the server has no password set, nobody can sign in.
3. The sign-in cookie is HTTP-only, lasts 400 days and renews each time the app is opened. Changing the password makes old cookies invalid.
4. A signed-in user can move between Review (`/`), Library (`/library`) and Settings (`/settings`) from the top bar, at phone size and on a wide screen. The current screen is marked in the bar, and reload and the back button work. On a wide screen the app is a centered column about as wide as a large phone.
5. Colors, type, spacing and corner sizes match the mockup in light and dark. Light and dark follow the device.
6. One command deletes the local database, rebuilds it from the committed migrations alone and adds the sample cards.
7. The tables hold every V1 field listed under Data, and refuse an unknown priority or state and a negative strength.
8. The shared app functions load, create, edit, archive, unarchive and delete cards through the API. A new card is active, has strength 0 and has never been reviewed. An empty front or back, an unknown priority, a state other than active or archived, or a malformed tag is refused with 400. An unknown card is 404.
9. The app has what iOS needs for the home screen: a web manifest, a 180 px touch icon, full-screen display, and layout that stays clear of the notch and home bar.
10. The Launch, Drive and Gotchas sections of the `verify` skill work from a fresh clone on Linux, without a Cloudflare account.
11. Following that skill, Playwright CLI signs in, visits the three screens and takes a screenshot, in a cloud thread and on the Windows laptop.
12. The user has been given the setup script, environment variable names and network access for the cloud environment settings.

## Approach

### Libraries

Approved by the user: Hono for API routing and the signed cookie, React Router for navigation, and Vitest with Cloudflare's test add-on, now named `@cloudflare/vitest-plugin`, for tests against a real local D1. Each gets an entry in `ARCHITECTURE.md`. Tooling: Cloudflare's Vite plugin, so one command serves the app and API on one port, and oxlint. The Vite plugin stays on version 1, because version 2 no longer reads `wrangler.jsonc` and needs a separate tool. Every version is pinned exactly.

### Layout

- `worker/`: the API, its sign-in check and card queries.
- `src/`: the React app. `src/api/` holds the shared functions and their TanStack Query hooks, and `src/screens/` the screens.
- `shared/`: the card types and validation that both sides use.
- `migrations/`: D1 migrations. `seed/`: sample cards.
- `scripts/`: Node scripts, so the commands also work on Windows.

### Sign-in

- `POST /api/session` takes the password, compares it in constant time and sets the cookie. `GET /api/session` answers 204 and renews it. The app calls it on opening to choose between the sign-in screen and the app.
- One check runs in front of all of `/api`, so a route added later is covered without doing anything.
- The cookie holds its issue time and a signature. The signing key is derived from `APP_PASSWORD`. The server also enforces the 400 days. The cookie is `SameSite=Strict`, and `Secure` over HTTPS.
- Any 401 returns the app to the sign-in screen. If the server can't be reached, the app says so and offers to try again.
- There is no sign-out button. The sign-in screen uses the mockup's parts: the name, one password field that works with saved passwords, and a teal button.

### Data

`cards`

| Column | Notes |
| --- | --- |
| `id` | Random ID made by the server |
| `front`, `back` | Text, required |
| `priority` | `high`, `medium` (default) or `low` |
| `tags` | JSON list of full paths, such as `["cs/databases/indexing"]` |
| `state` | `active` (default), `archived` or `draft`. The V1 API refuses `draft`; it is allowed here so V2 need not rebuild the table |
| `strength` | Whole number from 0, default 0 |
| `last_reviewed_at` | Milliseconds, empty until the first review, which is what makes a card new |
| `created_at`, `updated_at` | Milliseconds |

`days`: `date` (the local day, such as `2026-12-23`, worked out by the app because the server doesn't know the time zone), `review_count`, `goal`.

`settings`: always exactly one row, with `daily_goal`, starting at 20.

This ticket creates `days` and `settings`. The tickets that use them add their routes. No existing data is touched.

### Card routes

- `GET /api/cards`, with an optional `state` of `active` or `archived`
- `POST /api/cards`
- `PATCH /api/cards/:id` for front, back, priority, tags and state. Archiving is a change of state.
- `DELETE /api/cards/:id`

Strength and last reviewed time can't be set here. RET-7 adds rating. Tag paths have their spaces trimmed and duplicates removed, and an empty level such as `cs//sql` is refused.

### Styles

The mockup's color variables become Tailwind theme colors, switched by the device's setting. Figtree is served by the app instead of Google. The top bar keeps the mockup's height and leaves the space for the add button, which RET-5 adds. The screens are blank below the bar. The icon is a white card on the mockup's teal, easy to replace later.

### Local setup

- `npm run setup` writes the test password to the git-ignored `.dev.vars` and rebuilds the database. `npm run dev` starts everything. The test password is in the repo because it only works locally.
- About 12 sample cards cover every priority, nested tags, no tags, new, reviewed and archived cards, and a long answer.
- `wrangler.jsonc` names the production database by its ID, which is not secret. Local commands always pass `--local`.
- Playwright CLI is a pinned dev dependency, with its own skill copied to `.claude/skills/playwright-cli`.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: open each address signed out, try a wrong password, sign in, reload | Sign-in responses |
| 2 | curl each route without a cookie and with an altered one | Yes: every registered route, plus expired cookie and missing password |
| 3 | Read the cookie's flags and expiry in the browser | Renewal, expiry and password change |
| 4 | Click through at 390×844 and 1440×900, then reload and go back | No |
| 5 | Screenshots beside the mockup in light and dark, and computed colors and sizes compared with its CSS | No |
| 6 | Run setup twice, then list tables and count cards | Tests build their database from the migrations too |
| 7 | Read the schema, and try bad inserts with Wrangler | Yes |
| 8 | Call the shared functions in the browser and check the rows with Wrangler | Yes |
| 9 | Check the manifest, icons and tags as served by the production build. The user checks the install after the first Deploy | No |
| 10 | Follow the skill in a new clone in the cloud | No |
| 11 | Cloud: follow the skill. Laptop: the user runs the same steps after the push, and the ticket stays In Progress until they pass | No |
| 12 | Sent in the final summary | No |

## Out of scope

- What the three screens show, the add button and the add form
- Rating, picking, goal and streak logic, and routes for `days` and `settings`
- Deploying, backups, and anything in production
