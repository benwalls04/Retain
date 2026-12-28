# RET-19: Connect Claude to Retain

## Goal

Ben can connect Claude to Retain from claude.ai, the phone app and Claude Code by typing the app password once. One harmless tool, listing tags, proves the connection works.

## Behavior

1. Connecting opens a Retain page that asks for the app password and has **Allow** and **Cancel**. It looks like the app's sign-in screen, in light and dark, and says what Claude can do and where access is sent: `claude.ai`, or an app on this computer. It asks for the password even in a browser signed in to Retain.
2. A wrong password shows "Wrong password", grants nothing and allows another try. **Cancel** returns to Claude without connecting.
3. After **Allow**, Claude can list every tag, by full path and in the order of the tree. With no tags, it is told there are none.
4. `/mcp` answers 401 to a request with no token or an invalid one, and points Claude to the sign-in. The app's own cookie does not open it, and Claude's token does not open `/api`.
5. Sign-in completes only when the callback address is `https://claude.ai/api/mcp/auth_callback`, or `http://localhost/callback` or `http://127.0.0.1/callback` on any port. Any other address gets an error page and is never redirected to.
6. Clients can't register themselves. Retain accepts only clients that identify themselves with a published web address, as Claude and Claude Code do.
7. A connection never expires, however long it goes unused, and Claude renews its access by itself. After the app password changes, the next request or renewal from Claude is refused and Claude has to sign in again.
8. With no app password set on the server, nobody can connect and existing connections are refused.
9. The app, its sign-in and its API behave as before.

## Approach

**Libraries:** `@cloudflare/workers-oauth-provider` 1.5.0, already chosen in the architecture. `@modelcontextprotocol/server` 2.6.0, which Ben approved with a new architecture entry. It brings `zod`, which RET-20's tools will use to describe their inputs. It speaks both the 2025 and 2026 versions of the protocol, without sessions, so nothing is kept between requests.

**`worker/connector/`**, apart from the app's routes, which all stay behind the cookie check. `worker/index.ts` sends `/mcp`, `/authorize`, `/oauth/*` and `/.well-known/*` there and everything else to the app as now. `run_worker_first` in `wrangler.jsonc` gains the same addresses.

- **OAuth:** the library's sign-in and resource roles, both in this Worker, as its documentation allows. The address they announce comes from the request, so the same code works locally and live. Client metadata documents are on, which needs the `global_fetch_strictly_public` compatibility flag. Registration is off.
- **Callback addresses:** one function holds the allowed list. `/authorize` checks it when showing the page and again when allowing, on top of the library's check against the client's own document.
- **Page:** plain HTML from the Worker, using the app's stylesheet so that colors exist once. It can't be framed. The request stays in the page's address and is checked again on **Allow**, so nothing is stored until the password is right. The library's consent helpers would store something on every visit, and strangers could use up the KV store's 1,000 free writes a day. Everything that came from the client is escaped.
- **Password changes:** each grant stores a value derived from the password, as the session cookie's key is, but with its own label. Every `/mcp` request and every renewal compares it with the current password.
- **Lifetimes:** access tokens last an hour. Renewal tokens have no expiry.
- **Tool:** `list_tags`, marked read-only, calls `loadTags` from RET-18. RET-20 adds its tools beside it.

**KV store:** bound as `OAUTH_KV`, with no ID in `wrangler.jsonc`. The first Deploy creates it and later ones reuse it, which Ben approved and which needs the Cloudflare token to have **Workers KV Storage: Edit**. It holds only hashed tokens and grants, never the password. `npm run setup` clears the local one too.

**Live check:** `scripts/check-live.mjs` also confirms that `/mcp` answers 401 and points to sign-in details that load.

No migration, and no change to stored cards or tags. The `verify` skill gains how to connect a client locally.

## Verification

"Claude Code" below is the real program, run in the cloud session against the local app, with Playwright CLI filling in the page. Claude Code and claude.ai publish their client documents, and both can be fetched here.

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Claude Code's sign-in opens the page. Screenshots at phone and laptop size, in light and dark | The page's fields and escaping |
| 2 | Type a wrong password, then the right one. Press Cancel in a second attempt | Both |
| 3 | Claude Code lists the tags, compared with the database | The tool, with and without tags |
| 4 | curl with no token, a made-up token and the app's cookie, and `/api` with Claude's token | Yes |
| 5 | Open `/authorize` for claude.ai's address and Claude Code's on two ports, then for other hosts, paths and schemes | Yes, for each address |
| 6 | The published details list no registration address, and posting to the usual one fails | Yes |
| 7 | Restart the app with a new password: Claude Code is refused, then connects again with the new one | Refused request and renewal after a change, and a renewal a year later |
| 8 | Start the app without a password | Yes |
| 9 | Sign in, review a card and open the Library in the production build | The existing tests, unchanged |

The live check runs against the local production build. The tests stand in for the claude.ai host that serves the client documents, because tests can't depend on it. The database and KV store are real local ones.

The ticket is Done once this is on `main` and real Claude Code has listed tags from the local app. After the next Deploy, Ben connects claude.ai on the laptop, uses it on the phone, and connects Claude Code to the live app. If any of those fails, the ticket is reopened.

## Out of scope

- The other tools, which come in RET-20
- Other AI apps, several users, and a disconnect button in Settings
- Limiting password attempts, which the app's own sign-in doesn't do either
