# RET-18: Move card, draft and tag logic into shared functions

## Goal

Move the card and tag queries and rules out of the API routes into functions that `/api` and the coming `/mcp` can both call. Nothing changes for the user.

## Behavior

1. Drafts can be added, listed, edited and discarded, and tags listed and created, by calling functions with a database and plain values, without an HTTP request.
2. Several drafts can be added in one call. They share one `created_at`, keep the order they were given in, and are saved completely or not at all. If any of their tags doesn't exist, nothing is saved.
3. Editing and deleting can be limited to one state, so a caller limited to drafts can't change or delete an active or archived card.
4. The API routes for cards and tags call these functions. No query or rule exists twice.
5. Every API request gives the same status, message and result as before. The existing API tests pass with no change to them.
6. The app behaves as before.

## Approach

No new library, migration or change to stored data.

**`worker/store/cards.ts`**

- `listCards(db, state?)` and `listDrafts(db)`: today's two queries and orders.
- `addCards(db, cards, state)`: checks the tags, then inserts all cards in one batch, which D1 saves completely or not at all. The API adds one active card with it.
- `updateCard(db, id, changes, onlyIn?)` and `deleteCard(db, id, onlyIn?)`: `onlyIn` is the state the card must be in. The API passes it only for deleting, as now.
- The conversion from a database row to a `Card`, which the ratings route also uses.

**`worker/store/tags.ts`**

- `loadTags(db)`, `createTag(db, parent, name)`, `renameTag(db, tag, name)` and `deleteTag(db, tag)`, with the rules on names, levels and equal names.
- `createTag` also says whether the tag is new, because the API answers 201 or 200.
- Renaming and deleting move only so that the queries and rules they share with creating exist once.

**Input and refusals**

- Callers check input with the existing parsers in `shared/cards.ts`. The functions enforce the rules that need the database, and tag names.
- The functions throw typed errors that know nothing about HTTP: no such card, no such tag, a card's tag that doesn't exist, and a tag name already taken. `worker/index.ts` turns them into today's statuses and messages, beside the ones it already handles.

**Routes:** `worker/cards.ts` and `worker/tags.ts` keep only reading the request, calling a function and answering. Ratings and the daily goal keep their queries, because the connector never uses them.

`updateCard` accepts a state change, because approving in the app needs it. RET-20's edit tool must not offer one.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | None, because nothing in the app calls them this way yet | Direct tests add drafts and edit one. The other functions are covered through the API tests |
| 2 | None, for the same reason | Direct tests: order and shared time, and a missing tag saves nothing |
| 3 | Discard a draft in the app | Direct test: editing limited to drafts leaves an active card alone. The existing API test covers deleting |
| 4 | Read the diff: the card and tag routes contain no SQL except the ratings one | No |
| 5 | Send the same requests, including refused ones, to the Worker before and after the change, and compare statuses and bodies | The existing API tests, unchanged |
| 6 | Playwright CLI: add, edit, archive and delete a card, approve and discard a draft, and create, rename and delete a tag, reading the database after each | No |

## Out of scope

- The `/mcp` address, sign-in and tools
- New behavior, and support for several users
- Moving the ratings and daily goal queries
