# RET-7: Review

## Goal

The unfiltered review: an endless stream of cards that the user flips and rates, and can leave at any time.

## Behavior

1. Review shows one active card, front first. Tapping the card flips it to the back, and tapping again flips it to the front. The front and back never show together.
2. **Forgot** and **Got it** are only on the back. Each one's tap area is its half of the card's bottom edge. Rating shows the next card, front first, without waiting for the save.
3. Got it raises strength by one, up to 5. Forgot sets it to 0. Both save when the card was reviewed.
4. Archived cards never appear.
5. Older cards are picked at random with odds of priority × days since last review ÷ 2^strength. Priority counts as 4 for high, 2 for medium and 1 for low. Less than one day counts as one day, so priority and strength still matter for cards repeated the same day.
6. New cards, meaning never reviewed, come oldest first. While any are waiting they alternate with older ones, starting with a new one. If one kind runs out, the other continues alone.
7. A rated card does not come back the same day. A day runs from 4 AM to 4 AM in the device's local time, including when the clocks change.
8. When every active card has been rated that day, the screen says "No cards left today" and offers **Go again**. After that, any active card can appear, but never the same one twice in a row unless it is the only one. This lasts until 4 AM or until the app is reloaded.
9. With no active cards at all, the screen says "No cards yet", without Go again.
10. Every saved rating, including repeats, adds one to that day's review count. The day's first rating also stores the goal from settings, which is 20. Later ratings leave that goal as it is.
11. If a rating can't be saved after retries, a message above the card says so and offers **Try again**. The user can keep reviewing, and unsaved ratings are sent in order. Sending the same rating twice counts once.
12. Space or Enter flips the card either way. On the back, the left arrow is Forgot and the right arrow is Got it. The keys do nothing while the user is typing, in a dialog, or holding a key down. Enter or Space on a focused button presses that button.
13. The current card, the alternation and Go again are kept when the user visits another screen and returns, with the card front side up. If the card was archived or deleted meanwhile, the next one is picked. Cards refreshed in the background never replace the current card, but edits to it show.
14. Long answers are left-aligned and scroll above the ratings, which stay in place. The screen matches the mockup in light and dark, at phone size and in the centered column on a laptop.
15. If the cards can't be loaded, the screen says so and offers **Try again**.

## Approach

### Shared

- `shared/review-numbers.ts` holds every number to tune: the maximum strength, priority odds, how fast odds fall with strength, the one-day minimum and the hour the day starts.
- `shared/review.ts` holds the rating type, the strength rule, the local day of a time, and validation of a review request. RET-9 can reuse the day function.

### Picking

`src/review/pick.ts` is plain TypeScript with no React. It takes the cards, the time, whether Go again is on, the last card shown, which kind comes next, and a random number source, and returns the next card or nothing. Tests pass their own random numbers.

### API

`POST /api/cards/:id/reviews` takes `rating` (`forgot` or `got-it`), `reviewedAt` (milliseconds) and `day` (such as `2026-12-23`, worked out by the app because the server doesn't know the time zone). It returns the updated card.

- The server works out the new strength from the stored one.
- One D1 batch updates the card and the day's record, so both save or neither does.
- A request whose `reviewedAt` matches the card's stored time changes nothing and returns the card. That makes a repeated save safe.
- A rating that arrives after a newer one from another device adds to its day's count but leaves the card alone, so the newer rating stands. If that late rating had in fact been saved before, it counts twice. Telling the two apart would need a history of ratings, which the architecture rules out.
- An invalid body is 400 and an unknown or archived card is 404. The app drops a rating refused with 404, because its card is gone.

There is no migration. `cards` and `days` already have the columns.

### App

- Review state lives above the screens, so it survives moving between them: the current card, the alternation, Go again, and the queue of ratings to send.
- Ratings are sent one at a time, in order. After retries fail the queue stops. It resumes on Try again or on the next rating.
- Ratings made in this session are laid over the loaded cards, so a background refresh during a save can't bring a rated card back.
- The card is a button-like area for flipping, with the ratings as real buttons, and the hidden side is hidden from screen readers. The flip has no animation when the device asks for reduced motion.
- The goal bar, filter icon and edit icon from the mockup are left out, with no space kept. Their tickets add them.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1, 2 | Playwright CLI: flip by tapping, check what is visible on each side, rate with each button | No |
| 3 | Rate cards both ways, then read `cards` with Wrangler | Strength rule, API |
| 4 | Rate through every sample card. The archived one never shows | Picking |
| 5 | Covered by tests, since odds can't be seen in one run | Picking: exact odds for each factor, and the one-day minimum |
| 6 | Watch the first cards of a fresh sample database: new, older, new, older | Picking |
| 7 | Rate through the samples with no repeat. Move a rating to before and after 4 AM in the database, reload and check | Day boundary at 3:59 and 4:00, month end; clock changes in a time zone that has them |
| 8 | Finish the samples, press Go again, check there are no back-to-back repeats, reload | Picking |
| 9 | Archive every card, then open Review | No |
| 10 | Read `days` after first ratings and repeats | API, including a goal other than 20 |
| 11 | Block the API in the browser, rate, see the message, unblock, press Try again, read the database | API: the same request twice counts once |
| 12 | Press each key on both sides, in a text field, and on a focused button | No |
| 13 | Visit Library and return. Edit and archive the current card through the API, then refocus | No |
| 14 | Screenshots beside the mockup in light and dark at 390×844 and 1440×900, including the long answer | No |
| 15 | Block the API, open Review, unblock, press Try again | No |

## Out of scope

- Filters and filtered review, editing, archiving or deleting during review
- Showing the goal, streak or goal celebration, and changing the goal
- Undoing a rating, and keeping unsaved ratings after a reload
