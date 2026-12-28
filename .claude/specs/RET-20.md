# RET-20: Let Claude draft cards

## Goal

Claude can add, list, edit and discard drafts and create tags in Retain, guided by tool descriptions that lead it to write good cards. Only Ben can approve a draft, and only in the app.

## Behavior

Enforced by the server:

1. Claude can add one or many drafts in one call. They are saved in the order given, completely or not at all. An empty list, an empty front or back, or a tag that doesn't exist refuses the whole call, and the answer says which card or tag is the problem.
2. A draft has medium priority and no tag unless Claude gives them.
3. Claude can list every draft, newest first, including ones from earlier chats and ones Ben wrote in the app. With no drafts, it is told there are none.
4. Claude can change a draft's front, back, tag and priority. Fields it leaves out stay as they are, and a null tag removes the tag. The draft stays a draft.
5. Claude can discard a draft, which deletes it permanently.
6. Claude can create a tag at the top level or inside an existing one, under the app's rules: lower case, at most four levels, and an equal name gives back the existing tag. A name containing `/` or `>` is refused, because Claude likely meant a full path.
7. No tool can approve a draft, or read, change or delete an active or archived card. The ID of such a card gets the same answer as an ID that doesn't exist: "No such draft. It may have been approved or discarded in the app."
8. Adding, listing and editing answer with each draft's ID, front, back, tag and priority.
9. An unexpected failure is logged on the server, and Claude is told only that something went wrong.
10. The page that lets Claude in says: "Claude will be able to see and create tags, and add, see, edit and discard drafts. It can't see your other cards."

Guided by the descriptions, and checked by Ben in real Claude after deploying:

11. Quick add: one card requested mid-chat is saved straight away, then shown. If no tag fits, it is saved without one and Claude suggests a tag.
12. Brain dump, summary or source: numbered cards with their tags are shown first and saved after one go-ahead. New tags are marked as new and created with that go-ahead.
13. A card with substantial information from outside the chat is always shown first, with what was added. An explanation Claude gave earlier in the chat counts as inside it. A term the chat never explained counts as outside.
14. When cards look wrong, Claude says which and why before saving. Ben can have them removed and gets an updated batch. If he accepts without asking for that, the whole batch is saved. A single card that looks wrong is shown with the warning first, instead of being saved straight away.
15. Claude edits or discards only the drafts Ben points to.

## Tool descriptions

**add_drafts**, "Add drafts"

> Save flashcard drafts to Retain, the user's flashcard app. Use only when the user asks to make or save cards. Drafts wait in the app for the user's approval.
>
> When to save:
> - One card requested mid-chat: save it right away, then show it briefly. If no existing tag fits, save it without one and suggest a tag.
> - Brain dump, summary or source: show numbered cards with their tags first, marking new tags as new. After the user agrees, create the new tags, then save.
> - Substantial information from outside the chat: always show the card first and say what you added, even for a single card. Your own earlier explanations count as part of the chat. A term the chat hasn't explained does not. Fixing grammar or filling an obvious gap doesn't count.
> - Something looks wrong: before saving, show the cards and warn which ones look wrong and why. If the user asks to remove or fix any, show the updated batch. If they accept without that, save the whole batch.
>
> How to write a card:
> - Put one idea on each card, with a specific front that makes sense without the chat and a short back.
> - Use one of: term → definition, definition → term, list, steps, single fact.
> - Make one card per term, in the more useful direction, usually term → definition. Do both directions only when the user asks.
> - On a list or steps card, say on the front how many items there are. Split it when there are more than about five.
> - Write plain text, with list items on separate lines. The app shows Markdown and LaTeX as typed.
>
> How many: one for a quick request, one per idea in a brain dump, and usually 10 or fewer for a long source unless the user asks for more.
>
> Look up the tags with list_tags first and pick the most specific one that fits. Leave priority out unless the user sets it.

Inputs: `cards`, a list of
- `front`: "The question or term."
- `back`: "The answer."
- `tag`, optional: "The full path of one existing tag, such as cs/databases/indexing."
- `priority`, optional: "high, medium or low. Medium when left out."

**list_drafts**, "List drafts"

> List every flashcard draft waiting for approval in Retain, newest first, with its ID, front, back, tag and priority. Includes drafts from earlier chats and ones the user wrote in the app. Cards that are already approved can't be seen.

**edit_draft**, "Edit a draft"

> Change one flashcard draft in Retain. Edit only a draft the user pointed to, and change only what they asked for. The old text can't be brought back. Fields left out stay as they are. The ID comes from add_drafts or list_drafts. Only the user can approve a draft, in the app.

Inputs: `id`, and optionally `front`, `back`, `tag` ("The full path of one existing tag, or null to remove the tag.") and `priority`.

**discard_draft**, "Discard a draft"

> Permanently delete one flashcard draft from Retain. This can't be undone. Discard only a draft the user pointed to. The ID comes from add_drafts or list_drafts.

Input: `id`.

**create_tag**, "Create a tag"

> Create one tag in Retain. Use only for a tag the user agreed to, after checking list_tags for one that already fits. Tags are lower case and at most four levels deep. For a tag inside a new one, create the outer tag first. Answers with the tag's full path, which is the existing tag when there already is one with that name.

Inputs: `name` ("The tag's own name, without the levels above it.") and `parent`, optional ("The full path of the existing tag to put it in. Leave out for the top level.").

**list_tags** keeps its description.

## Approach

No migration, and no change to stored cards. `zod`, which Ben approved with the MCP library, becomes a direct dependency at the installed version.

- **`worker/connector/tools.ts`** gains the five tools. Each checks its input with `parseNewCard` or `parseCardChanges` and calls the shared functions from RET-18. Editing and discarding pass "draft" as the state the card must be in. Fields a tool doesn't list, such as a state, are refused.
- **Errors:** one wrapper turns the shared functions' known errors into answers Claude can act on, and hides the rest. `CardTagMissing` also carries the missing tags, so Claude learns which one to fix. The API's answers don't change.
- **Permission hints:** the two list tools are read-only. Editing and discarding are marked destructive, so Claude asks Ben first. Adding drafts and creating a tag are not.
- **Same draft edited in two places:** the last save wins, as between two devices today.
- **Length:** the add-drafts description stays under 2,000 characters, because Claude Code reportedly cuts longer ones. A test guards it.
- **`page.ts`** gets the sentence in 10.
- **`VISION.md`:** Ben's answer on doubtful cards replaces the bullet "When something I said looks wrong, Claude points it out and holds that card until I answer." with "When a card looks wrong, Claude warns me before saving. I can have it removed or fixed, and if I accept the cards as they are, they are saved."
- **`verify` skill:** how to call a tool with inputs, if the current hook command doesn't already cover it.

## Verification

Real Claude Code, connected to the local app as the `verify` skill describes, calls the tools. Each result is compared with the database and the Drafts side in the browser.

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Add one draft, then several, then a batch with a missing tag and count the rows | Yes, including an empty list and empty text |
| 2 | Read the row of a draft added without them | Yes |
| 3 | List after adding a draft by hand in the app, and with none | Yes |
| 4 | Change each field, remove the tag, and see it in the app | Yes |
| 5 | Discard one and look for its row | Yes |
| 6 | Create a top-level, a nested and an existing tag, and see them in the app's tree | Yes, including a fifth level and a missing parent |
| 7 | Edit and discard with an active and an archived card's ID, and compare the rows before and after | Yes, and that a state is refused |
| 8 | Read the answers in 1, 3 and 4 | Yes |
| 9 | None, because the running app can't be made to fail this way | Yes |
| 10 | Screenshot in light and dark | The text |
| 11 to 15 | Ben, in real Claude after the next Deploy. The local check only confirms that Claude Code receives the descriptions whole | The add-drafts description's length |

The ticket is Done once this is on `main` and 1 to 10 pass. If 11 to 15 disappoint, the wording is adjusted in a new ticket.

## Out of scope

- Searching cards and checking for duplicates
- Ready-made prompts in the connector
- Storing the kind of card
