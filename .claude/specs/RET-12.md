# RET-12: V1 check

## Goal

Fix the two things Ben found when trying the live app: saving a card should finish the job and leave the form, and tags should be picked from the ones that exist, with a separate pop-up for creating new ones.

## Behavior

### Saving a new card

1. After the server confirms the save, the add form closes and returns to the screen it was opened from. When `/add` was opened directly, it goes to Review.
2. "Saved" shows on that screen for about two seconds. Taps pass through it.
3. The next new card starts empty, at Medium, with no tags.
4. If saving fails, the form stays open with everything typed and shows an error. If the user leaves the form while a save is running, its success does not move them to another screen.

### Picking tags, when adding and when editing a card

5. Tapping the tag field lists every existing tag that is not on the card, as full paths such as `cs > databases`, including parent levels. A long list scrolls on its own, so priority stays within reach. The list hides when the user moves to another field.
6. Typing narrows the list. Choosing a tag adds it to the card and clears the typed text. Enter chooses the first match.
7. Text that matches no tag shows "No matching tags" and is never added, whether by Enter, a comma or Save. When the typed text is exactly an existing tag, ignoring capitals, Save adds that tag.

### Creating a tag

8. A + in the tag field, labelled "New tag", opens a full-screen pop-up over the form. X or Escape closes it and leaves the card as it was.
9. The pop-up has a name box, which starts with any text typed in the tag field, and a choice of where the tag goes: "Top level", which is the default, or inside any existing tag.
10. "Add level" adds another name box, nested inside the one above. Empty boxes are ignored. `>` or `/` typed in a box also separates levels.
11. The pop-up shows the full result, such as `geography > us capitals`, as it changes. "Add" puts that tag on the card and returns to the form, and is dimmed while there is no name.
12. Levels that differ from existing ones only in capitals take their spelling. Entering a tag that already exists adds the existing one, never a duplicate.
13. A new tag is stored when its card is saved. Until then it can be chosen as the place for another new tag on the same card.

### Finishing the ticket

14. Both screens match the look of the mockup in light and dark, at phone size and on a wide screen.
15. Ben deploys the fixes and confirms them on the live app. The ticket stays In Progress until then.

## Approach

No new library, no API change and no database change. Existing cards and their tags are untouched.

- `src/screens/AddCard.tsx`: a successful save resets the whole card and closes the form, only if the form is still open.
- `src/ui/Layout.tsx`: shows "Saved" as a small pill near the bottom of the screen.
- `src/ui/TagField.tsx`: the chips, the list of tags and the +. Used by both forms through `CardForm`, so Edit changes too.
- `src/ui/NewTag.tsx`: the pop-up. Its keys must not reach the card form behind it, or Enter and Ctrl+Enter would save the card.
- `src/tags.ts`: finding matches, and building a path from a parent and names. The code for typing new tags is removed.
- `.claude/docs/VISION.md`: under Tags, "created as I type" becomes picking from existing tags and creating new ones in a pop-up. Under Adding cards, the form closes after saving and the next card starts fresh.
- `.claude/docs/mockup.html`: gains the tag list and the New tag pop-up.

Decisions:

- The pop-up fills the screen instead of using the bottom sheet, because it has text boxes and the iPhone keyboard could cover a sheet.
- The name comes first and the list of places below it, so the name, result and Add button stay above the keyboard.
- A tag still exists only while a card uses it, so there is no list of unused tags to manage.
- This replaces criteria 4, 5 and 7 of RET-5.
- Typing a tag the card already has shows "Already on this card", and Enter clears the text. If the tags can't load, the field says so and Save waits while text is typed in it.

## Verification

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Playwright CLI: save from a form opened from each main screen and one opened directly, then read the address and the row | No |
| 2 | Read "Saved" after a save and check it is gone after about two seconds. Tap a control under it | No |
| 3 | Save with a tag and High, reopen the form and read every field | No |
| 4 | Block the API and save. Then delay it, save, leave for Library, and check the address after it finishes | No |
| 5 | Open the list with the sample tags and with 60 added tags, on both forms, then move to another field | Yes: which tags are listed |
| 6 | Narrow by typing, choose by tap and by Enter | Yes: matching and order |
| 7 | Type an unknown tag and use Enter, a comma and Save. Type `COOKING` and Save. Read the rows | Yes: the tags saved |
| 8 | Open and close with X and Escape, and compare the card before and after | No |
| 9 | Open with and without typed text, and choose Top level and an existing tag | No |
| 10 | Create `geography > us capitals` with Add level, with an empty box and with `>` | Yes: names to path |
| 11 | Read the result while changing it, and Add with and without a name | No |
| 12 | Create `CS > New`, and one that already exists | Yes: spelling |
| 13 | Create a tag, nest another inside it, save, and read the row. Press Enter and Ctrl+Enter in the pop-up and check the card isn't saved | No |
| 14 | Screenshots in light and dark at 390×844 and at 1440×900 | No |
| 15 | Ben, on the iPhone and laptop, including that the keyboard doesn't cover the pop-up's name box or Add | No |

## Out of scope

- Renaming, moving or deleting tags across cards
- Saving several cards without leaving the form
- The filter sheet, and how filtering by tag works
- The two known gaps from earlier tickets: a failed save after leaving Edit, and an unsaved rating on a card that is then archived or deleted
