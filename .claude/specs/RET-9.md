# RET-9: Daily goal and streak

## Goal

Light gamification: a daily goal the user sets, progress toward it during review, a small celebration on reaching it, and a streak.

## Behavior

1. Settings shows the daily goal, which starts at 20, with minus and plus buttons. Each tap changes it by 5, from 5 to 200. A button that would go past a limit is dimmed. The new number shows at once and is saved.
2. A new goal applies to today at once. Raising it after reaching it makes today unmet again, and lowering it can make today met. Past days keep the goal they had.
3. Changing the goal on a day without reviews saves only the setting. No record is made for that day. Its first rating makes the record, with the goal at that time.
4. Settings shows the streak: the number of days in a row, up to yesterday, that the goal was met, plus today once it is met. A day without reviews breaks it. Not having met today's goal yet does not. It reads "1 day" or "6 days".
5. Days run from 4 AM to 4 AM local time, and nothing carries over. If the app is open at 4 AM, progress returns to 0 and the streak is worked out again within a minute.
6. Review shows a bar and a count, such as 12/20, above the card and on "No cards left today", but not on "No cards yet". Every rating, including repeats, adds one at once, without waiting for the save. Past the goal, the bar stays full and the count keeps rising, such as 23/20.
7. The rating that takes the count from below the goal to the goal shows the goal card: "Goal reached", the streak including today, and "Swipe to continue". A goal change never shows it. If the goal is raised after being reached, reaching the new one shows it again.
8. Swiping the goal card in any direction, tapping it, or pressing Space, Enter or the left or right arrow moves on to the next card, or to "No cards left today". The goal card is still there if the user visits another screen first. The user can keep reviewing.
9. If progress can't be loaded, review works without the bar and goal card, and Settings says so and offers **Try again**. If a goal can't be saved, Settings says so and shows the saved goal again.
10. The goal does not affect which cards are picked.
11. The progress row, goal card and Settings match the mockup in light and dark, at 390×844 and in the centered column on a laptop.

## Approach

No migration and no new library. `days` and `settings` already have the columns, and no past day is ever rewritten.

### Shared

- `shared/goal.ts`: the limits and step, validation of a goal change, and the streak as a plain function of the days that met their goal and the day to count back from.
- `isDay` in `shared/review.ts` is exported for reuse.

### API

- `GET /api/progress?day=2026-12-24` returns `goal`, `reviewCount` and `earlierStreak`, the streak up to the day before. The app adds today itself, so the number is right the moment the goal is reached. The day comes from the app because the server doesn't know the time zone.
- `PUT /api/goal` takes `goal` and `day`. One D1 batch updates the setting and, if it exists, that day's record. It accepts any whole number from 1 to 200. The steps of 5 belong to the buttons.
- `POST /api/cards/:id/reviews` now returns `{ card, reviewCount }`, with the count of the rating's day, instead of only the card. The review session is its only user.

### App

- The count on screen is the server's count plus ratings of that day still waiting to be sent. Each saved rating's answer replaces the server's count, so a retry can't count twice on screen. Progress is loaded again when the app regains focus, like cards.
- `ReviewSession` decides whether a rating reaches the goal, and holds the goal card so that it survives changing screens. Picking doesn't see any of this.
- `src/review/GoalBar.tsx` and `src/review/GoalCard.tsx` are new. The swipe uses pointer events, and moves without animation when the device asks for reduced motion.
- Goal changes are sent one at a time, in order, so quick taps end on the last number.
- The filter icon in the mockup's progress row is left out, with no space kept. RET-11 adds it.

Known limit: a rating that is still unsaved when its day ends, on a day with no other saved rating, is recorded with the goal in force when it arrives.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: tap both buttons, quickly and to both limits, reload, read `settings` | API: validation |
| 2 | Raise and lower the goal around today's count, and read `days`, with past days inserted | API: past days unchanged |
| 3 | Change the goal on a fresh database, read `days` as empty, rate once, read it again | API |
| 4 | Insert past days with Wrangler, with and without a gap, and compare Settings | Streak: missed day, unmet day, changed goal, month end, none |
| 5 | Set the browser's clock to just before 4 AM, rate, let it pass 4 AM, and read both screens | Streak across the 4 AM boundary |
| 6 | Rate through the samples and repeats, watching the count. Block the API and rate | Session: count with waiting ratings |
| 7 | Reach the goal, raise it and reach it again, and lower it below the count | Session: each case |
| 8 | Move on by swipe, tap and each key, after visiting Settings, and with the goal reached by the last card | Session: next card follows |
| 9 | Block the progress and goal requests in the browser, then unblock | No |
| 10 | Covered by the picking code taking no goal, and its unchanged tests | Existing picking tests |
| 11 | Screenshots beside the mockup in light and dark at 390×844 and 1440×900 | No |

## Out of scope

- XP, levels, badges, stats and reminders
- Filters and the filter icon (RET-11), and editing during review (RET-10)
- Showing past days
