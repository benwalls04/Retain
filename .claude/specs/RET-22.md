# RET-22: Write new drafts directly in the drafts list

## Goal

Let the user write a new draft in a box in the drafts list, the way they edit any draft, instead of in the separate form RET-21 added.

## Behavior

1. "New draft" is centered text above the drafts list, without the plus icon. It stays in place while the list scrolls, and also shows when there are no drafts.
2. Tapping it adds an empty box at the top of the list, scrolls there and puts the cursor in its front. The address doesn't change and no form opens. The box looks like any other draft, with no tag and medium priority.
3. The box saves itself as a draft once front and back both have text and the cursor leaves a field, or the tag or priority changes, or the app is hidden, or the user leaves Drafts. There is no Save button and no "Saved" message. It is then an ordinary draft, first in the list.
4. Saving doesn't move the box, take the cursor from the field the user went to, or lose what they type meanwhile.
5. If saving fails, the box keeps its text and says "Can't save." with **Try again**, or "That tag has changed. Choose it again.", as when editing a draft. Trying again never makes a second draft, even when the first try was saved but its answer was lost.
6. An unfinished box is still there after leaving Drafts and returning, until the app reloads. One with no text goes away on leaving. An unsaved box isn't counted beside Drafts or by the dot beside Library.
7. Tapping "New draft" while a box is unfinished, or couldn't be saved, puts the cursor in the front of that box. Otherwise it opens another box above.
8. Approve is dimmed until front and back both have text. Approving straight from the box gives exactly one active card, even while the first save is still running.
9. Discarding a box with text shows "Discarded" with Undo, which brings back its text, tag and priority. An empty box just goes away.
10. "Front is required" and "Back is required" don't show in a box until it has been saved once.
11. The draft follows the existing rules: it can be edited, approved and discarded, and never appears in Review or under Cards until approved.
12. The separate form is gone, and its old address, `/library/new`, leads to the Library. Add card and the round + work as before.
13. It fits the existing style in light and dark, at 390×844 and on a wide screen, and `mockup.html` shows it.

## Approach

No new library, no migration, and no change to stored cards.

**One id from the start.** The app picks the draft's random id when the box opens. The box therefore stays the same one on screen when it is saved, and sending it twice can't make two drafts.

**API**

- `PUT /api/cards/:id` saves a new draft under that id. Sending it again updates the draft, and it is refused with 404 once the card is no longer a draft. The id must be a UUID.
- It replaces `POST /api/cards?state=draft`, which only the old form used. `POST /api/cards` adds an active card, as before, and refuses a state, so an app left open from before this change can't add its draft as an active card.
- `addCards` accepts an optional id for each card. Calls without one, such as RET-20's, behave as they do now.

**App**

- `src/useDrafts.ts` keeps the ids of boxes not saved yet beside the edits. Their text, tag and priority are ordinary edits, so saving in order, failures, approving, discarding, Undo and renamed tags reuse what exists. The first save sends the whole card with `PUT`, and later ones send changes as now. Approving an unsaved box does both, in order.
- `src/screens/Drafts.tsx` shows those boxes above the loaded drafts, in the same list. They keep their order after saving, until the user leaves Drafts.
- `App.tsx` and `AddCard.tsx` go back to serving only Add card, and the `/library/new` route goes away.

**Docs**

- `mockup.html`: the centered text, a phone with a new box, and a working New draft in the one that can be tried.
- `verify` skill: how to add a draft in the app and through the API.
- `VISION.md` already says "I can also write a draft myself, with **New draft** on the Drafts side", which stays true.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Scroll a long list, and discard every draft | No |
| 2 | Tap it while scrolled down, and read the address, the focused field and the box | No |
| 3 | Save in each of the five ways, and read the rows | API: the saved draft, its defaults, and first in the list |
| 4 | Slow the request down, type in another field meanwhile, and compare the cursor, the box's place, the text and the row | No |
| 5 | Block the request, then unblock it. Save it but drop the answer, try again and count the rows. Delete the chosen tag through the API and save | API: the same id twice gives one draft, and a missing tag saves nothing |
| 6 | Leave with a half-written and with an empty box, and return. Read the count and the dot | No |
| 7 | Tap with an unfinished box, right after filling one in, and after a failed save | No |
| 8 | Approve before and during a slowed first save, and count the rows | API: refused with 404 once approved |
| 9 | Discard and undo a box with text, let one run out, and discard an empty one | No |
| 10 | Read a new box after leaving its fields empty, then empty a field after it was saved | No |
| 11 | Edit, approve and discard one, looking for it in Review and Cards before and after | API: left out of the other cards until approved |
| 12 | Open `/library/new`, and add a card with + from Drafts | The existing API tests |
| 13 | Screenshots in light and dark at 390×844 and 1440×900, posted in the thread, and open the mockup | No |

Opening the keyboard on a real iPhone is for Ben to check after the next Deploy.

## Out of scope

- The connector and its tools (RET-20)
- Keeping an unfinished box after the app reloads
- Changes to how existing drafts are edited
