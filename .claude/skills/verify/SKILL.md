---
name: verify
description: Prove that a ticket's acceptance criteria hold in the running app. Use after implementing or rebasing a ticket, or when asked to verify a change.
---

1. Launch the app as described under Launch.
2. Exercise every criterion in the ticket's spec (`.claude/specs/<ticket-id>.md`) against the running app, using its Verification section. Automated tests support this and do not replace it.
3. Run the full test suite.
4. Report each criterion as pass or fail with the evidence you observed: a response, a screenshot, a database row. Anything you could not exercise is a fail.
5. Stop whatever you started.

## Keeping this skill current

The sections below hold what every ticket needs in order to run and check the app. Edit them in place when that changes. Checks for a single ticket belong in its spec. Everything here must work from a fresh clone on Linux, because tickets run in cloud sessions.

Edits may change how a check is run, never lower what counts as a pass. When a check fails, fix the code. If the check itself is wrong, ask the user before changing it. Mention every edit to this skill in the ticket's final summary.

## Launch

Run these from the repo root with Node 22.22 or later. Nothing needs a Cloudflare account.

1. `npm ci`
2. `npm run setup` writes the test password to `.dev.vars` if that file is missing, then deletes the local database and rebuilds it from `migrations/` with the cards in `seed/sample-cards.sql`. Run it before every check, with the app stopped.
3. `npm run dev` in the background. The app and API are both at `http://localhost:5173`, ready once `curl -sf http://localhost:5173` succeeds.

To check the production build instead, run `npm run preview`, which serves it at `http://localhost:4173` with the same database.

Automated checks: `npm test` runs every test, `npm test -- test/cards.test.ts` runs one file, and `npm run check` type-checks and lints. Tests in `test/app/` cover app logic and run in Node, set to New York time so clock changes can be tested. The rest run in the Workers runtime, which only knows UTC.

To stop, run `npx playwright-cli close` and end the `npm run dev` process you started.

## Drive

The test password is `retain-local-test`.

**Browser:** use Playwright CLI for every browser check. Its commands are in the `playwright-cli` skill; run them as `npx playwright-cli`. It runs without a window. To sign in and look around at phone size:

```bash
npx playwright-cli open http://localhost:5173
npx playwright-cli resize 390 844
npx playwright-cli fill "input[type=password]" retain-local-test --submit
npx playwright-cli click "text=Library"
npx playwright-cli snapshot
npx playwright-cli screenshot --filename=.playwright-cli/library.png
```

`resize` alone still acts as a laptop with a mouse. The forms behave differently under a finger, so check those with `open --device="iPhone 15"` and tap with `npx playwright-cli run-code "async page => page.getByLabel('Choose tag').tap()"`, because `click` still acts as a mouse.

To drag with a finger, such as swiping a card, open a session in `run-code` with `page.context().newCDPSession(page)` and send `Input.dispatchTouchEvent` with `touchStart`, several `touchMove` and `touchEnd`. Playwright's `mouse` only drags as a mouse.

The Library's **Drafts** side has no address of its own, so open it with `npx playwright-cli click "label:has-text('Drafts')"`. Drafts save when a field loses the focus, when the side is left and when the page is hidden, and a discard reaches the database after five seconds. **New draft** adds a box to the list, which is first saved once front and back both have text. To add a draft without the app, send `PUT /api/cards/<a new UUID>`.

The tag tree's checkboxes are drawn over hidden ones, so tick a tag by clicking its text.

Use `resize 1440 900` for a wide screen and `set-color-scheme dark` for dark. The screens are `/`, `/library`, `/settings`, the add form, `/add`, and the edit form, `/library/<card-id>`, or `/edit/<card-id>` from review. Compare the look with `.claude/docs/mockup.html`.

**API:** sign in with curl and keep the cookie:

```bash
curl -s -c /tmp/retain-cookie -H 'content-type: application/json' -d '{"password":"retain-local-test"}' http://localhost:5173/api/session
curl -s -b /tmp/retain-cookie http://localhost:5173/api/cards
```

`/api/cards` leaves out drafts. Read them with `/api/cards?state=draft`.

**Claude's connector:** connect the real Claude Code to `/mcp`, with its own settings folder so that nothing else on the machine changes. Signing in needs `claude.ai` to be reachable, because the app fetches the document there by which Claude Code identifies itself.

```bash
mkdir -p /tmp/retain-claude && cd /tmp/retain-claude
export CLAUDE_CONFIG_DIR=/tmp/retain-claude/config
claude mcp add --transport http retain http://localhost:5173/mcp
(sleep 300 | script -qfc "claude mcp login --no-browser retain" login.log > /dev/null 2>&1 &)
sleep 8; grep -ao 'http://localhost:5173/authorize?[A-Za-z0-9%&=_.~-]*' login.log | head -1
```

Open the printed address with Playwright CLI and fill in the password. The browser ends on Claude Code's own page, and `login.log` says "Authenticated". `claude mcp list`, run in the same folder with the same `CLAUDE_CONFIG_DIR`, then shows the app as connected. In a cloud session this Claude Code has no account, so it can't be asked to use a tool, but a hook makes it call one without a model. The answer is in the `hook_response` line, and an authentication error after it is expected:

```bash
timeout 40 claude -p hi --output-format stream-json --verbose --include-hook-events < /dev/null --settings '{"hooks":{"UserPromptSubmit":[{"hooks":[{"type":"mcp_tool","server":"retain","tool":"list_tags","input":{}}]}]}}' | grep hook_response
```

`npm run setup` also deletes every connection.

**Shared app functions:** the dev server serves the source, so the browser can call them directly: `npx playwright-cli eval "async () => (await import('/src/api/cards.ts')).loadCards('archived')"`.

**Database:** `npx wrangler d1 execute retain --local --command "SELECT * FROM cards"`. Always pass `--local`. It works while the app runs.

## Gotchas

- Port 5173 is fixed, and `npm run dev` fails if it is taken, so a check never runs against another checkout. When one is running, use `npm run dev -- --port 5174`.
- A browser route such as `**/api/cards*` also blocks the app's own source file `/src/api/cards.ts`, which leaves the page blank. Match `localhost:5173/api/` instead. Routes last until they are removed or the browser closes.
- Running `npm run setup` while the app is running leaves the app on the deleted database, and fails on Windows.
- A signed-out page logs a 401 for `/api/session` in the browser console. That is expected.
- In cloud sessions, Wrangler and the app warn about a proxy and may log refused connections to `workers.cloudflare.com` and `sparrow.cloudflare.com`. Both are harmless.
- `@cloudflare/vite-plugin` stays on version 1. Version 2 ignores `wrangler.jsonc` and needs Cloudflare's separate `cf` tool.
