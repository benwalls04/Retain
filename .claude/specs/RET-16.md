# RET-16: Missed cards tab in Review

## Goal

Give Review a second list, Missed, that holds every card whose latest rating was Forgot, so the user can go over those cards until they get them right.

## Behavior

1. Review has an **All** and **Missed** switch at the top, in the style of the Library's Cards and Tags switch. It shows whenever the cards have loaded, on every Review screen. All is the review as it is today, filtered review included.
2. Missed holds every active card that has been reviewed and has strength 0, which means its latest rating was Forgot. Cards like that from before this ticket are there from the start. How long ago the card was missed doesn't matter, and the list survives closing the app.
3. Rating a card Forgot, in All or in Missed, puts or keeps it in Missed. One Got it, in either, takes it out.
4. Missed shows the card missed longest ago first. A card forgotten again goes to the back of the line and can come back the same day. If it is the only one, it comes straight back, front up.
5. The number of missed cards shows beside Missed, on both sides of the switch, with the card on screen included. It changes with each rating, without waiting for the save. A filter in All doesn't change it. With no missed cards there is no number.
6. A rating in Missed counts like any other: strength, last reviewed time, the day's review count, the goal bar and the goal card. If it can't be saved, the same message and **Try again** appear.
7. Missed shows the goal bar, without the filter icon or chips, even while All is filtered.
8. Flipping, swiping, the keys and the edit icon work in Missed as in All. Leaving Edit returns to Missed, with the same card and side after a save or cancel, and the next card after an archive or delete.
9. With no missed cards, Missed says "No missed cards" and "Cards you forget show up here until you get them right.", with a **Review all cards** button that goes to All.
10. Switching back to All returns to the card that was showing there, front up. A filtered review goes on where it was. If that card was rated in Missed, archived or deleted meanwhile, the next one is picked.
11. A card rated in Missed doesn't come up again in All that day, unless Go again is on. If All is in the middle of a filtered review, the card also counts as done in it. A card forgotten in All still doesn't come back in All the same day.
12. In Missed, the card on screen stays through background refreshes, unless it is archived, deleted or rated Got it on another device.
13. The chosen side is kept while visiting other screens. Opening or reloading the app starts on All.
14. After switching with a tap or click, Space, Enter and the arrow keys act on the card straight away. A keyboard user who tabs to the switch can still change it with the arrow keys.
15. The switch, Missed and its empty screen match the approved mockup in light and dark, at 390×844 and in the centered column on a wide screen.
16. `VISION.md` describes Missed under Review, and `.claude/docs/mockup.html` shows the switch on every Review screen, plus Missed and its empty screen.

## Approach

No new library, API change, database change or migration. No card data is rewritten beyond ratings.

The ticket asked to check that strength 0 on a reviewed card means Forgot. It does. The API and `nextStrength` are the only code that sets strength after a card is created. Got it always leaves at least 1, Forgot always leaves 0, and editing a card can't set it. A rating that arrives late never overrides a newer one.

- `src/review/pick.ts` gets `missedCards(cards)`: active, reviewed, strength 0, longest since reviewed first. The last review of a missed card is when it was last missed, so this gives the order in 4 without storing anything new.
- `src/review/session.ts` keeps one session with one rating queue, so saving, progress and the goal card work unchanged. Its state gains the chosen side and the number missed. `showList(list)` switches sides and remembers All's card. A rating in Missed clears that card from what All would return to, and marks it as rated in a filtered review in progress.
- If a tag is deleted in the Library while Review is on Missed, and All's filter has nothing left, only All's place changes. The card in Missed stays.
- `src/ui/Segments.tsx` lets a choice have a count, and gives up the focus after a tap or click where asked. Its other uses don't change.
- `src/review/ReviewBar.tsx` shows only the goal bar in Missed.
- `src/ui/Message.tsx` gets an optional smaller second line, for the empty screen.
- `src/screens/Review.tsx` puts these together.

`VISION.md` changes:

- Review gains: "**All** and **Missed** switch between this stream and the cards I forgot. A card stays in Missed until I rate it Got it, however long that takes. Missed starts with the card I missed longest ago, and one I forget again goes to the back of the line. Ratings there count the same."
- "A rated card does not come back the same day" gains "in All".
- The stretch goal **Forgotten today** is removed, because Missed replaces it.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: the switch with a card, on "No cards left today", on "No cards yet" and in a filtered review | No |
| 2 | Fresh samples: Missed holds exactly the two reviewed cards with strength 0, and none of the new ones. Reload and check again | Which cards are missed |
| 3 | Rate both ways on both sides, and read `cards` | Session |
| 4 | Compare the order with `last_reviewed_at`, forget cards round the line, and forget the only one | Order, and the back of the line |
| 5 | Read the number after each rating, with a filter on, with the API blocked, and at none | Session |
| 6 | Read `cards` and `days` after ratings in Missed, reach the goal there, block the API and try again | Session: the goal in Missed |
| 7 | Open Missed with and without a filter in All | No |
| 8 | Flip, swipe by finger, press each key, then edit, archive and delete from Missed | No |
| 9 | Get every missed card right, then press the button | Session |
| 10, 11 | Switch back with All's card unrated, rated in Missed and archived, in the endless and in a filtered review | Session, with Go again and a deleted tag |
| 12 | Change the card through the API, then refocus | Session |
| 13 | Visit Library, Settings and Add from Missed, then reload | No |
| 14 | Click each side and press each key. Tab to the switch and use the arrow keys | No |
| 15 | Screenshots beside the mockup in light and dark at 390×844 and 1440×900 | No |
| 16 | Open the repo's mockup in the browser, and read the diff of `VISION.md` | No |

The Library's switch and the add form's priority choice are checked again, because `Segments` changes.

## Out of scope

- Filtering Missed by tag or priority
- A random order, or a time limit on "recently"
- Changing how All picks cards
