# RET-8: Library

## Goal

One place to find and manage every card: a list with search and filters, and an Edit screen that also archives and deletes.

## Behavior

1. The Library lists every active and archived card, newest first. A row shows the front, with the last level of each tag below it. Archived cards also say "Archived" there. No other screen shows archived cards.
2. Search narrows the list, as the user types, to cards whose front or back contains the text. It ignores capitals and spaces around the text, and treats curly and straight quotes alike.
3. The filter icon opens a sheet with Tags, Priority (Low, Medium, High) and Show (Active, Archived). Several chips can be on in each group. A card must match any chosen chip in each group and the search. A group with nothing chosen sets no limit.
4. Filtering by a tag includes everything nested under it, so `cs` matches `cs` and `cs/databases` but not `css`. Several tags show cards matching any of them.
5. The sheet offers every tag in use and its parent levels, in path order. A chip shows the last level, or the full path when two tags share a last level. A chosen tag stays in the sheet even when no card uses it anymore, so it can be turned off.
6. Chips take effect at once. The button shows how many cards match, such as "Show 14 cards" or "Show 1 card", and closes the sheet. Tapping outside and Escape also close it. With many tags, the chips scroll and the button stays in view.
7. While any filter is on, the filter icon is accented and the sheet has **Clear**, which turns every filter off and leaves the search text. When nothing matches, the list says "No cards match" and offers **Clear**, which clears search and filters. With no cards at all, it says "No cards yet".
8. Tapping a card opens Edit at `/library/<id>` with its front, back, tags and priority filled in. Save stores the changes and returns to the list, which shows them at once. X and the back button return without saving or asking. An address with an unknown id goes to the Library.
9. Edit has **Archive**, or **Unarchive** for an archived card. It also saves any edits on the form, in the same request, and returns to the updated list. It is dimmed when Save would be.
10. **Delete** opens the "Delete this card?" sheet. Delete there removes the card for good and returns to the updated list. Cancel, tapping outside and Escape close the sheet and change nothing.
11. If saving, archiving or deleting fails, Edit stays open with everything typed and shows an error. While one is running, another can't start and the form can't be changed.
12. Editing, archiving and deleting leave strength, last reviewed time and the day's review count alone.
13. Search, filters and the scroll position survive opening a card or visiting another screen, until a reload.
14. If the cards can't be loaded, the list says so and offers **Try again**.
15. The list, filter sheet, Edit and delete confirmation match the mockup in light and dark, at 390×844 and as the centered column on a wide screen.

## Approach

No new library, API change or database change. RET-4's API and hooks already load, edit, archive and delete.

- `src/filters.ts`: the filter's type and plain functions, without React, for nested tag matching, matching a card, and naming tag chips. Text search is a separate function, so RET-11 can use tags and priority alone.
- `src/ui/Sheet.tsx`: the bottom sheet, on the browser's own `<dialog>`, which keeps the focus inside and handles Escape. The filter sheet and delete confirmation use it.
- `src/ui/FilterSheet.tsx`: the filter controls. Show is optional, because Review leaves it out. RET-11 passes its own count.
- `src/ui/EditCard.tsx`: takes a card and says when it is done and whether the card was saved, archived, unarchived or deleted. It knows nothing about the Library, so RET-10 can open it over a review card. It is built on RET-5's `CardForm`.
- `src/screens/Library.tsx` and `src/screens/EditLibraryCard.tsx`: the list, and the `/library/<id>` route outside `Layout`.
- `src/App.tsx` holds the search, filters and scroll position above the screens.
- `src/api/queries.ts`: a change puts the server's answer into the loaded cards at once, then reloads them as today.

Decisions:

- Edit sends only the fields that changed, so it can't undo a change made to another field on another device. Save with no changes just closes.
- The mockup draws no Clear, archived label or empty list. They use its muted text and buttons.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: compare the rows and their order with the `cards` table, and see the archived sample | No |
| 2 | Search for text from a front, from a back, in other capitals, and `years'` with a straight quote | Yes: search |
| 3 | Combine two priorities, a tag, a state and search, and compare with the database | Yes: matching a card |
| 4 | Add a card tagged `css`, filter by `cs`, then by `cs` and `cooking` | Yes: nested tag matching |
| 5 | Read the chips for the samples, add tags sharing a last level, and remove a chosen tag from its only card | Yes: names |
| 6 | Read the count while tapping chips, close each way, and check the button with 60 tags | No |
| 7 | Look at the icon with and without filters, use both Clears, and empty the database | No |
| 8 | Edit all four fields and read the row. Leave with X and with back after typing. Open an unknown id | API already covered |
| 9 | Archive with an unsaved edit, unarchive, and read the row each time. Empty the front and try | API already covered |
| 10 | Close the confirmation each way, then delete, and read the table | API already covered |
| 11 | Block the API in the browser for each action, then delay one and try another | No |
| 12 | Compare the review columns and `days` before and after | API already covered |
| 13 | Filter, search and scroll, open a card and return, visit Settings and return, then reload | No |
| 14 | Block the API, open the Library, unblock, press Try again | No |
| 15 | Screenshots beside the mockup in light and dark at 390×844 and 1440×900 | No |

## Out of scope

- Drafts, which are V2
- Filters in Review (RET-11), and editing, archiving or deleting during review (RET-10)
- Renaming a tag on every card, sorting, and changing several cards at once
- Keeping search and filters through a reload
