# RET-11: Filtered review

## Goal

Let the user narrow review to some tags or priorities and go through every matching card once, weakest first, to study for an interview or exam.

## Behavior

1. A filter icon sits at the right end of the row above the review card, outside the card. It shows whenever there are active cards, including on "No cards left today", and not on "No cards yet".
2. The icon opens the Library's filter sheet without Active and Archived. It offers the tags on active cards. Its button counts the active cards that the choices match, including cards already rated.
3. Tags and priorities match as in the Library: a tag includes everything nested under it, and any choice within a group is enough.
4. Choices apply when the sheet closes: with Show, Escape or a tap outside. A changed filter starts a new run. No choices at all returns to the endless review.
5. An unchanged filter continues an unfinished run where it was, however the sheet closes. Once the run is finished, Show starts it again with every matching card. Escape or a tap outside leaves it finished.
6. A run shows every matching active card exactly once, including cards already rated that day. The weakest come first. Cards of equal strength go by higher priority, then longest since reviewed with new cards first, then oldest created.
7. While filtered, the row shows one chip for each choice, then the number of cards left, then the icon, in place of the goal bar. Chips that don't fit scroll sideways. The number includes the card on screen and goes down with each rating.
8. Pressing a chip removes that choice and starts a new run. Removing the last one returns to the endless review.
9. A run follows changes to the cards. A card that starts to match joins. One that is archived, deleted or stops matching leaves. The card on screen stays until it is rated, unless it is archived or deleted. A card already rated in the run never comes back in it, whatever is edited or refreshed.
10. Ratings change strength, last reviewed time, the day's review count and the goal as in the endless review. The goal card still appears on the rating that reaches the goal.
11. When every matching card has been rated, the screen says "All cards reviewed" and offers **Clear filter**. The chips, "0 left" and the icon stay.
12. When no active card matches, the screen says "No cards match" and offers **Clear filter**.
13. Back in the endless review, the card shown before filtering returns, front up. If it was rated, archived or deleted meanwhile, the next one is picked. The alternation of new and older cards and Go again are kept. Cards rated while filtered don't come back that day, unless Go again is on.
14. A run is kept when the user visits another screen or edits the card, and past 4 AM. It ends on reload. It is separate from the Library's filter.
15. After a new run starts, Space and Enter flip the card instead of pressing the filter icon again.
16. The row, the sheet and both messages match the mockup's style in light and dark, at 390×844 and in the centered column on a wide screen.

## Approach

No new library, API change or database change. No card data is rewritten beyond ratings.

- `src/review/pick.ts` gets `nextInRun(cards, filter, rated)`: the cards left in a run, weakest first. It uses `matchesFilter` from `src/filters.ts` and leaves out cards that aren't active.
- `src/review/session.ts` keeps one session with one rating queue, so saving, progress and the goal card work unchanged. It gains the current filter, the cards rated in this run, the number left, and the endless review's card to return to. `applyFilter(filter)` starts a run, or returns to the endless review when the filter is empty.
- `src/filters.ts` gets a comparison of two filters that ignores the order of the choices.
- `src/ui/FilterSheet.tsx` gets an optional `onShow`, for telling Show apart from other ways to close. Without it, Show closes as today, so the Library doesn't change.
- `src/review/ReviewBar.tsx` is the row: the goal bar or the chips and the number left, then the icon. `GoalBar` becomes only the bar and its count.
- `src/screens/Review.tsx` holds the sheet's choices while it is open, and shows the two new messages.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: the icon with a card, on "No cards left today" and on "No cards yet" | No |
| 2, 3 | Choose `cs`, two tags, and a tag with a priority, and compare the counts with the database | Nested tags in `filters.test.ts` (existing); which cards a run includes |
| 4, 5 | Close the sheet each way, with a changed and an unchanged filter, during and after a run | Comparing filters |
| 6 | Rate some cards, then go through a filtered run and compare the order with the database | Which cards are included, and each step of the order |
| 7, 8 | Read the number after each rating. Remove chips one at a time. Many chips at 390 wide | Session: the number left |
| 9 | Edit the card on screen so it stops matching, edit a rated card, add and archive matching cards | Session: joining, leaving, and never repeating |
| 10 | Read `cards` and `days` after filtered ratings, and reach the goal during a run | Session: the goal during a run |
| 11, 12 | Finish a run, choose a filter without matches, and press Clear filter on both | Session |
| 13 | Filter from a known card and clear, both with that card rated and not | Session: returning, alternation, Go again |
| 14 | Visit the Library, Settings and Edit during a run, then reload | Session: past 4 AM |
| 15 | Start a run from the sheet, then press Space | No |
| 16 | Screenshots beside the mockup in light and dark at 390×844 and 1440×900 | No |

The Library's sheet is checked again, because the component changes.

## Out of scope

- Text search or archived cards in review
- Saving a filter, or keeping a run after a reload
- Changing how the endless review picks cards
