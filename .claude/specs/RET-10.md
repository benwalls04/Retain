# RET-10: Fix cards during review

## Goal

Let the user fix, archive or delete a card the moment they notice a problem with it, without losing their place in review.

## Behavior

1. The review card has an edit icon at the top right of both sides. It stays still while the card flips, and pressing it doesn't flip the card. Text never runs under it. "No cards left today" and "No cards yet" have none.
2. The icon opens Edit at `/edit/<id>` with the card's front, back, tags and priority filled in.
3. Save stores the changes and returns to the same card, which shows the new text and can be rated. Changing the priority or tags doesn't replace the card either.
4. X and the back button return to the same card, unchanged, without asking.
5. After saving or cancelling, the card shows the side it had when Edit was opened. After visiting any other screen it still shows its front.
6. **Archive** also saves any edits on the form, in the same request, then returns to review with the next card. The archived card doesn't come up again.
7. **Delete** opens the "Delete this card?" sheet. Delete there removes the card for good and returns to review with the next card. Cancelling the sheet changes nothing.
8. If the archived or deleted card was the last one, review says "No cards left today", or "No cards yet" when no active cards remain.
9. Editing, archiving and deleting leave strength, last reviewed time and the day's review count alone.
10. Typing in Edit, including spaces, Enter and the left and right arrows, never flips or rates the card.
11. If saving, archiving or deleting fails, Edit stays open with everything typed and shows an error. If the sign-in expires, signing in again returns to Edit with everything typed.
12. An address with the id of an unknown or archived card goes to review.
13. The card, with its icon, and Edit match the mockup in light and dark, at 390×844 and in the centered column on a wide screen.

## Approach

No new library, API change or database change. No card data is rewritten beyond what the user edits.

- `src/ui/EditCard.tsx` from RET-8 is the Edit screen, unchanged.
- `src/screens/EditLibraryCard.tsx` becomes `src/screens/EditCardScreen.tsx`, one route component for both places. It is told which cards can be opened (all, or only active), where to return, and where to keep the draft. The Library behaves as before.
- `src/App.tsx` adds the `/edit/:id` route, and holds what review keeps while Edit is open: the draft and the turn that was flipped. Both are cleared on returning to review. The turn is stored so that the next card always starts on its front.
- `src/review/FlipCard.tsx` gets the icon, beside the part that rotates, and can start on its back.
- `ReviewSession` needs no change. It already keeps the current card while other screens are open, and picks the next one when the card is gone.
- `src/ui/Icon.tsx` gets the mockup's edit icon.

Decisions:

- Leaving Edit while a save is still running, which then fails, shows no message. Leaving returns to that same card, which visibly hasn't changed.
- No keyboard shortcut for Edit, and no undo. The Library can unarchive.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: press the icon on both sides, and check long text at both sizes and both empty screens | No |
| 2, 3 | Edit all four fields, read the row, then rate the same card | API already covered |
| 4 | Type, then leave with X and with back, and read the row | No |
| 5 | Open Edit from each side, then save and cancel. Visit Library from the back | No |
| 6 | Archive with an unsaved edit, read the row, then rate through the rest | Session: the next card follows a card that is gone (existing) |
| 7 | Cancel the sheet, then delete, and read the table | API already covered |
| 8 | Archive or delete the last card of the day, and the last active card | No |
| 9 | Compare the review columns and `days` before and after | API already covered |
| 10 | Press each key in every field, opened from the back, then check the card, its row and `days` | No |
| 11 | Block the API for each action. Clear the cookie, save, sign in again | No |
| 12 | Open an unknown and an archived id | No |
| 13 | Screenshots beside the mockup in light and dark at 390×844 and 1440×900 | No |

RET-8's checks for opening, saving and leaving Edit from the Library are repeated, because its route component changes.

## Out of scope

- Unarchiving during review, which only the Library does
- The filter icon and filtered review (RET-11), and the goal bar and goal card (RET-9)
- A message in the Library when a save fails after leaving Edit
