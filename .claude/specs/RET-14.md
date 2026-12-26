# RET-14: Swipe to rate cards

## Goal

Rate a card during review by swiping it, right for **Got it** and left for **Forgot**, as in Quizlet.

## Behavior

1. On the back of a card, letting go at least 90 px to the right of where the swipe started rates it Got it. At least 90 px to the left rates it Forgot. Only the sideways distance counts.
2. Letting go closer than that returns the card to its place, unrated, however fast the movement was. Dragging back before letting go therefore cancels a swipe.
3. While dragged, the card follows the finger sideways and tilts slightly, and the word for the other rating fades. By 90 px it is fully faded. Back at the start, both words show as usual.
4. A swipe that rates slides the card off that side, then shows the next card, front first. One swipe gives exactly one rating, even if a key or button is pressed while the card is leaving.
5. A swipe does what the matching button does: the same saved rating, count, goal card and next card, in both the endless and the filtered review.
6. On the front, a drag neither rates, moves nor flips the card.
7. A tap still flips the card either way. A movement of 8 px or more is a drag and never flips.
8. The first 8 px decide what a drag on the back is, until the finger lifts: mostly sideways is a swipe, and otherwise it scrolls a long answer and never rates.
9. A swipe can start anywhere on the back except the edit icon, by finger or mouse. Starting on Forgot or Got it doesn't press that button. A second finger is ignored.
10. If the system takes over a touch, such as for Safari's edge swipe, the card returns unrated.
11. The buttons and keys work as before.
12. When the device asks for reduced motion, the card still follows the finger but does not tilt, and it returns or gives way to the next card without animation.
13. A card that isn't being dragged looks the same as before, in light and dark, at 390×844 and on a laptop. A dragged card is cut off at the edges of the column and never makes the page scroll sideways.

## Approach

No new library, API change or database change. No existing data is touched.

- `src/review/useSwipe.ts` is new. It turns pointer events into a sideways offset and calls back with the rating. It holds the 90 px distance as one constant, and the 8 px that make a press a drag.
- `src/review/FlipCard.tsx` uses it. The card is allowed to scroll vertically by touch (`touch-action: pan-y`), so the browser leaves sideways movement to the app. Movement is followed on the whole window, so a mouse that leaves the card at once still swipes it.
- The rating is given when the card has left, about 180 ms after letting go, as with the goal card. Until then the card ignores keys, buttons and further swipes.
- `GoalCard.tsx` stays as it is. It moves in any direction and never scrolls, so sharing code would complicate both.
- `.claude/docs/VISION.md` gains one line under Review: a swipe on the back also rates, right for Got it and left for Forgot.

## Verification

Screens have no automated tests, as the architecture says. Everything below is checked with Playwright CLI in the running app, using real touch input where the criterion is about touch.

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1, 2 | Swipe both ways just under and just over 90 px, and out and back. Read `cards` with Wrangler | No |
| 3, 13 | Screenshots at rest and mid-swipe both ways, in light and dark, at 390×844 and 1440×900. Page width while dragging | No |
| 4 | Swipe, then press a key and a button at once. The count goes up by one | No |
| 5 | Swipe in the endless and a filtered review, and to reach the goal | Existing session tests cover what a rating does |
| 6, 7 | Drag and tap on each side | No |
| 8 | Touch-scroll the long answer, then turn sideways. Swipe it sideways | No |
| 9 | Swipe from each button by touch and by mouse. Drag from the edit icon. Add a second finger | No |
| 10 | Cancel a touch mid-swipe | No |
| 11 | Rate with each button and key | No |
| 12 | Swipe with reduced motion on | No |

On the iPhone, only the user can check that the edge swipe never rates, and that swiping and scrolling feel right in the home screen app.

## Out of scope

- Undoing a rating
- Changes to strength or to how cards are picked
- Rating from the front, and swiping up or down
- An on-screen hint about swiping
