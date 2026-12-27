# RET-21: Add drafts by hand in the drafts tab

## Goal

Let the user write a draft themselves on the Drafts side of the Library, beside the ones Claude will create through the connector.

## Behavior

1. The Drafts side has a **New draft** button between the Cards, Drafts and Tags switch and the list. It stays in place while the list scrolls, and also shows when there are no drafts.
2. It opens the same form as Add card, titled "New draft" for screen readers. The fields start as they do there: empty text, no tag and medium priority. Ctrl or Cmd with Enter saves.
3. Front and back are both required.
4. Saving closes the form, returns to Drafts and shows "Saved". The new draft is first in the list, and the count beside Drafts and the dot beside Library include it at once.
5. A draft made by hand can be edited, approved and discarded like any other. It never appears in Review or under Cards until it is approved.
6. Closing the form keeps what was typed until the app is reloaded, as Add card does. An unfinished draft and an unfinished card are kept apart.
7. If saving fails, the form stays open with its text and says "Can't save. Try again." If the tag was renamed or deleted elsewhere, it says "That tag has changed. Choose it again."
8. The round + button adds an active card from every main screen, Drafts included, as before.
9. With no drafts, the side says "No drafts" and "Drafts wait here until you approve them."
10. The button fits the existing style in light and dark, at 390×844 and on a wide screen, and `mockup.html` shows it.

## Approach

No new library, no migration, and no change to stored cards.

**API**

- `POST /api/cards?state=draft` saves a draft, matching how drafts are already listed and discarded. Without a state it adds an active card, as now. Any other state is refused with 400.
- The route checks the card with `parseNewCard` and saves it with `addCards` from RET-18, so no query or rule is repeated.

**App**

- `src/api/cards.ts` and `queries.ts`: a request and a mutation for creating a draft. A new draft goes to the front of the loaded drafts, which is where the API puts it.
- `src/screens/AddCard.tsx`: `useNewCard` takes the mutation to save with, and `AddCard` takes a title and the screen to fall back to. `App.tsx` uses the hook twice, once for cards and once for drafts, which keeps their text apart. Both follow renamed and deleted tags.
- The form's address is `/library/new`. Opening it selects the Drafts side, so closing it leads there even after a reload.
- `Drafts.tsx` gets the button and the new empty text. "Saved" gives way to "Discarded" when a draft is discarded straight after saving, because both show in the same place.

**Docs**

- `mockup.html` gains the button and the new empty text.
- The `verify` skill says how to create a draft through the API, instead of only with SQL.
- `VISION.md` gains this bullet under "Adding cards through Claude" only if the user approves it: "I can also write a draft myself, with **New draft** on the Drafts side. It follows the same rules as Claude's."

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: scroll a long list, and discard every draft | No |
| 2 | Open the form, read its fields, and save once with the shortcut | API: the default priority and tag |
| 3 | Try to save with each field empty | API: refused |
| 4 | Save, then compare the list, the count and the dot with the `cards` rows | API: the state, and first in the list |
| 5 | Edit, approve and discard drafts made by hand, looking for them in Review and Cards before and after | API: left out of the other cards until approved |
| 6 | Leave an unfinished draft and an unfinished card, and reopen both. Reload the form and close it | No |
| 7 | Save with the API blocked, then unblocked. Delete the chosen tag through the API and save | API: a missing tag saves nothing |
| 8 | Add a card with + from Drafts and read its state | The existing API tests, and an unknown state is refused |
| 9 | Read the text with no drafts | No |
| 10 | Screenshots in light and dark at 390×844 and 1440×900, and open the mockup | No |

## Out of scope

- The connector, its sign-in and its tools (RET-19 and RET-20)
- Turning an existing card into a draft, or saving as a draft from the Add card form
- Adding several drafts at once
