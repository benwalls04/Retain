# RET-17: Drafts tab

## Goal

Give the Library a Drafts side where the user checks, edits, approves or discards drafts before they become real cards. Claude will create the drafts later, through the connector.

## Behavior

1. The Library's switch has three sides: **Cards**, **Drafts** and **Tags**. The number of drafts shows beside Drafts, on every side. With no drafts there is no number.
2. While drafts are waiting, a dot shows beside **Library** in the top bar on every main screen. Screen readers hear that drafts are waiting.
3. Drafts lists every draft with its full front, back, tag and all three priorities. There is no search, filter or approve-all button.
4. Drafts saved most recently come first. Drafts saved together keep the order they were written in. Editing a draft doesn't move it.
5. Tapping the front or back puts the cursor in it. The text looks plain until then, and its box grows so nothing is cut off.
6. Text saves when the user leaves the field, leaves Drafts or puts the app in the background. A tag or priority saves as soon as it is chosen. The draft stays a draft.
7. The tag opens the same Choose tag page as the add form, where tags can also be created. The × removes the tag. A draft without one says "Choose tag".
8. If the front or back is empty, that version isn't saved, "Front is required" or "Back is required" shows under it, and Approve is unavailable. Leaving Drafts brings back the last saved text.
9. If an edit can't be saved, the draft says "Can't save." with a **Try again** button, and keeps what the user entered while they move around the app. If its tag was renamed or deleted elsewhere, it says "That tag has changed. Choose it again."
10. **Approve** saves any unsaved edits and makes the draft active in one step, without asking and without Undo. The draft then leaves the list, appears under Cards, and comes up in Review as a new card. If that fails, it stays a draft and says "Can't approve. Try again."
11. **Discard** takes the draft out of the list and the count at once, and shows "Discarded" with **Undo** for five seconds. Undo puts it back in the same place. The draft is permanently deleted when the time ends, when another draft is discarded, or when the user leaves Drafts.
12. If the app closes before then, the draft is still there next time. If the deletion fails, the draft returns and says "Can't discard. Try again."
13. Discarding never deletes a card that was approved on another device in the meantime.
14. With no drafts, the side says "No drafts" and "Cards you ask Claude for wait here until you approve them."
15. New drafts appear when the user opens Drafts or returns to the app. A refresh never replaces text being edited. A draft approved or discarded on another device leaves the list.
16. Drafts never appear in Review, under Cards or in its search and filters, and can't be rated.
17. Renaming or deleting a tag moves its drafts too. The question before deleting one counts them separately, such as "1 card, 2 drafts and 1 tag inside it move up to cs. No cards are deleted."
18. The screens match the approved mockup in light and dark, at 390×844 and in the centered column on a wide screen. Discard is plain red text on the left and Approve is plain teal text on the right.
19. `mockup.html` shows the new screens, and `VISION.md`, `ARCHITECTURE.md` and the `verify` skill describe drafts.

## Approach

No new library and no migration. A draft is a card whose `state` is `draft`, which the database already allows. No existing card is changed.

**API**

- `GET /api/cards?state=draft` returns the drafts, ordered by `created_at` descending, then `rowid`. Without a state it still returns only active and archived cards.
- Drafts saved together share one `created_at`, and `rowid` keeps the order they were written in. RET-20 must save a batch that way.
- `PATCH /api/cards/:id` works on drafts. Approving sends `state: "active"` with any unsaved edits. It still refuses `state: "draft"`, so nothing can turn back into a draft.
- `DELETE /api/cards/:id?state=draft` deletes the card only if it is still a draft. This gives 13.
- Reviews already accept only active cards.

**App**

- `src/api/queries.ts`: drafts are loaded separately from the other cards. Changing a loaded draft keeps its place, and never adds it to the list of active and archived cards. Saves for one draft are sent in order, so an older one can't win.
- A new hook, used above the screens, holds unsaved edits and the draft being discarded, so the count and the dot agree with the list.
- A new `src/screens/Drafts.tsx` holds the list and one draft.
- `Library.tsx` gains the third side, `Layout.tsx` the dot, and `TagPage.tsx` the drafts in its question.
- `TagField` and `Segments` get a compact look for use inside a draft. Their other uses don't change.

**Samples:** `seed/sample-cards.sql` gains a few local drafts: some saved together, one without a tag, one with a high priority and one with a long back.

**Docs**

- `VISION.md`: drafts are a side of the Library, edited in place, with Undo for a discard. The number of drafts and the dot are described.
- `ARCHITECTURE.md`: a short entry says that a draft is a card with a state. A separate table is rejected, because it would repeat the same fields and copy a row on every approval.

One difference from the mockup: **Try again** in 9 is a button, because the text has no Save button to press again.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1, 2 | Playwright CLI: read the number and the dot on each side and screen, with drafts and with none | No |
| 3 | Compare the list with the `cards` rows, including the long back | API: which cards each request returns |
| 4 | Compare the order with the samples, edit a draft, then reload | API: the order |
| 5 | Tap each field at iPhone size and type several lines | No |
| 6 | Read `cards` after leaving a field, choosing a tag and a priority, leaving Drafts while typing, and hiding the page | API: editing keeps the state |
| 7 | Choose, create and remove a tag | No |
| 8 | Empty each field, read `cards`, then leave and return | No |
| 9 | Block the API, edit, visit another screen, return, unblock and try again. Delete the tag through the API and choose it | No |
| 10 | Approve while still typing, then read `cards`, the Library and Review. Repeat with the API blocked | API: approving with edits |
| 11 | Discard and undo, wait out the time, discard two in a row, and leave Drafts, reading `cards` each time | No |
| 12 | Reload within five seconds, and discard with the API blocked | No |
| 13 | Discard, approve through the API within five seconds, then read `cards` | API |
| 14 | Discard and approve every draft | No |
| 15 | Add a draft with SQL and refocus, also while typing. Approve one through the API and refocus | No |
| 16 | Look for drafts in Review and Library search, and rate one through the API | API |
| 17 | Rename and delete a tag that has drafts, then read `cards` | API |
| 18 | Screenshots beside the mockup in light and dark at 390×844 and 1440×900 | No |
| 19 | Open the repo's mockup in the browser, and read the diff of the docs | No |

The add and edit forms, Missed and the tag page are checked again, because shared parts change. How the keyboard behaves on a real iPhone is for the user to check after deploying.

## Out of scope

- The connector, its sign-in and anything that creates drafts, apart from the local samples
- Moving the card, draft and tag logic into shared functions (RET-18)
- Approving several drafts at once
- Searching or filtering drafts
