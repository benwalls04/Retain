# RET-23: Let Claude read existing cards

## Goal

Claude can read Ben's active and archived cards through the connector, all of them or those under one tag, so that it can help him find gaps and decide what to study next. It still can't change them.

## Behavior

Enforced by the server:

1. A new tool, `list_cards`, gives every active and archived card, oldest first. Drafts are not included.
2. Each card shows its front, back, tags, priority and state, and nothing else. An older card with several tags shows all of them.
3. With a tag, only the cards with that tag or one nested under it are given. `cs/security` doesn't match `cs/security-tools`.
4. A tag that doesn't exist is refused with "No such tag", naming it. With no matching cards, Claude is told there are none.
5. Cards come in pages of whole cards, about 40,000 characters each. Every page starts with the total number of matches. While cards remain, it also says how many, and how to get the next page. A card too long for a page comes on a page of its own.
6. Going through the pages gives every matching card exactly once, even if the last card given is deleted or another card is added in between. A place to continue from that Claude made up is refused.
7. Reading changes nothing. No tool can approve a draft, or change or delete an active or archived card.
8. The page that lets Claude in says: "Claude will be able to see all your cards and tags, create tags, and add, edit and discard drafts. It can't approve drafts or change your other cards." A Claude that is already connected gets the tool without connecting again.
9. The list-drafts description no longer says that approved cards can't be seen.

Guided by the description, and checked by Ben in real Claude after deploying:

10. Asking for gaps under `cs/security` gives suggestions based on the cards that are there. Claude reads every page first, and suggests topics in the chat without saving drafts.

## Tool descriptions

**list_cards**, "List cards", marked read-only

> List the user's active and archived flashcards in Retain, oldest first, with their front, back, tags, priority and state. Use only when the user asks about their cards or what to study next, such as finding gaps in a topic. These cards can't be changed from here.
>
> Long lists come in pages. Each page says how many cards match and whether any remain. Get every page before saying what is missing.
>
> To find gaps, pick the tag with list_tags, and check list_drafts for cards already waiting for approval. Archived cards count as covered. Suggest topics in the chat, and add drafts only when the user asks for them.

Inputs, both optional:
- `tag`: "The full path of one existing tag, such as cs/databases. Includes every tag nested under it. Leave out for all cards."
- `after`: "Where to continue, exactly as the last page gave it. Keep the same tag. Leave out for the first page."

**list_drafts**: the last sentence, "Cards that are already approved can't be seen.", becomes "Cards that are already approved are in list_cards."

## Approach

No migration, no change to stored cards, and no new dependency. `ARCHITECTURE.md` doesn't change.

- **`worker/connector/tools.ts`** gains the tool. It loads the cards with the existing `listCards`, matches tags with the existing `isWithinTag`, and cuts the page in memory. The app already loads all its cards this way.
- **Paging:** `after` is made from the last card's creation time and ID, the order `listCards` already uses. It marks a position rather than a count, so changes to other cards don't shift it. It ends in a checksum, so a mistyped or made-up place is refused instead of skipping cards.
- **Format:** a line with the counts first, then one card per line as compact JSON, so that more cards fit on a page.
- **Page size:** Anthropic documents limits of about 150,000 characters in the Claude apps and 25,000 tokens in Claude Code. 40,000 characters of English is well inside both.
- **A card that changes between pages**, such as an old draft that is approved or a card given another tag, may be missed or counted differently. The total on each page is always current.
- **`worker/connector/page.ts`** gets the text in 8.
- **`VISION.md`**: "It cannot see or change active or archived cards." becomes "It can read active and archived cards, such as to find gaps in a topic, but it cannot change them."

## Verification

Real Claude Code, connected to the local app as the `verify` skill describes, calls the tools. Each result is compared with the local database.

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | List all cards, and compare with the active and archived rows | Yes |
| 2 | Read the answer in 1 | Yes, including a card with several tags |
| 3 | List a tag that has nested tags, and compare with the rows | Yes, including a tag with a similar name |
| 4 | Ask for a missing tag and for an empty one | Yes |
| 5 | Add enough cards for several pages, and read each page's first line | Yes, including a card longer than a page |
| 6 | Follow the pages to the end, and compare with the rows | Yes, including a delete and an add in between, and a made-up place |
| 7 | Compare all rows before and after 1 to 6, and try to edit and discard an active card | Yes |
| 8 | Screenshot in light and dark. Connect before the change and call the tool after it | The text |
| 9 | Read the description Claude Code receives | Yes |
| 10 | Ben, in real Claude after the next Deploy | The description's length |

The ticket is Done once this is on `main` and 1 to 9 pass. If 10 disappoints, the wording is adjusted in a new ticket.

## Out of scope

- Changing, archiving or deleting existing cards through Claude
- Checking for duplicates when adding drafts
- Text search, and filters for priority or state
- How well Ben knows a card, or when he last reviewed it
- A gap-finding feature inside the app
