# RET-5: Add cards

## Goal

Let the user add a card in under 20 seconds, from any screen, and add several in a row.

## Behavior

1. The add button is in the top bar of Review, Library and Settings, and opens the form at `/add` with the cursor in Front. X and the browser's back button return to the screen it was opened from. When `/add` was opened directly, X goes to Review.
2. Only front and back are required. While either is empty or only spaces, Save is dimmed and neither the button nor the shortcut saves.
3. Priority is Low, Medium or High, and starts at Medium.
4. A card can have any number of tags, or none. In the tag field, `>` or `/` separates levels, and Enter or a comma adds the tag, so `cs > databases > indexing` is stored as `cs/databases/indexing`. Empty levels are ignored, a tag already on the card is not added twice, and Save includes a tag still being typed.
5. While a tag is being typed, up to six matching tags already on active or archived cards are offered below the field as full paths, including parent levels. Choosing one adds it. A typed tag that differs from existing levels only in capitals takes their spelling, so `CS/new` becomes `cs/new` when `cs` exists.
6. An added tag shows as a chip with its last level and a × that removes it. Screen readers get the full path.
7. After the server confirms the save, front and back clear, the tags and priority stay, "Saved" shows in the top bar for about two seconds, and the cursor is in Front.
8. If saving fails, everything typed stays and an error shows. While a save is running, a second one can't start and the form can't be changed. If the sign-in has expired, the sign-in screen shows, and the unsaved card is back after signing in.
9. Ctrl+Enter or Cmd+Enter saves from any field. Plain Enter in front or back starts a new line.
10. Leaving the form with text in front or back keeps the whole unfinished card in memory, and reopening the form brings it back. A reload loses it. Without such text, the form opens empty, at Medium, with no tags.
11. A saved card is in the database as active, with strength 0 and no last reviewed time.
12. The form matches the mockup's Add screen in light and dark, at phone size and as the centered column on a wide screen.

## Approach

No new library, no API change and no database change. `POST /api/cards` and `useCreateCard` from RET-4 already do the saving.

- `src/ui/Layout.tsx`: the add button takes the space RET-4 left for it.
- `src/App.tsx`: a `/add` route outside `Layout`, because the form has its own top bar.
- `src/screens/AddCard.tsx`: the screen, saving, the "Saved" and error messages, and the unfinished card kept in memory.
- Reusable parts for the Edit screen (RET-8 and RET-10), which know nothing about adding:
  - `src/ui/CardForm.tsx`: the top bar with X and Save, front, back, tags, priority and the save shortcut. It takes the values, a change handler, a save handler and its messages, and shows anything passed as children below the priority, where the mockup puts Archive and Delete.
  - `src/ui/TagField.tsx`: the chips, text field and suggestions.
- `src/tags.ts`: plain functions, without React, that turn typed text into a path, reuse existing spelling, and find suggestions.

Decisions:

- The mockup draws neither suggestions nor "Saved". Suggestions use its chips, under the tag field. "Saved" is plain muted text between X and Save.
- Fields clear only after the server confirms, so a bad connection never loses text.
- Tapping Save does not take the cursor out of the field, so the iPhone keyboard should stay open between cards.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: open the form from each screen, close with X and with back, and open `/add` directly | No |
| 2 | Try the button and the shortcut with each field empty and with spaces, then count the rows | The API's refusal is already covered |
| 3 | Read the selected priority on opening, save one card at each priority and read the rows | No |
| 4 | Type tags with both separators, Enter, a comma, empty levels, a duplicate and an unfinished tag, then read the rows | Yes: text to path |
| 5 | Type part of a sample tag, choose a suggestion, and type `CS/new` | Yes: suggestions and spelling |
| 6 | Read a chip's text and accessible name, and remove one | No |
| 7 | Save two cards in a row and check the fields, the message, the focused field and both rows | No |
| 8 | Stop the API's answers in the browser and save, delay one and press the shortcut twice, then delete the cookie, save and sign in | No |
| 9 | Press Ctrl+Enter and Cmd+Enter in the fields, and Enter in front | No |
| 10 | Leave with text and return, leave without text and return, then reload | No |
| 11 | Read the saved row with Wrangler | Already covered by the API tests |
| 12 | Screenshots beside the mockup in light and dark at 390×844, and at 1440×900 | No |

The user checks on their iPhone, after the first Deploy, that the keyboard stays open after Save.

## Out of scope

- Editing, archiving and deleting cards, and the screens that do it (RET-8 and RET-10)
- Filtering by tag, and renaming tags
- A shortcut that opens the form
- Keeping an unfinished card through a reload, and adding cards offline
