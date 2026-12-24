# RET-13: One tag per card, with a tag tree and a tag page

## Goal

Make tags simple to use: a card has one tag or none, chosen from a tree, and its parents come with it. A tag page in the Library shows the whole tree and is where tags are renamed and deleted.

## Behavior

### Tags

1. A card has one tag or none, at any level. Choosing `us capitals` stores `geography/us capitals` and shows `geography > us capitals`. The API refuses a card with more than one tag, or with a tag that doesn't exist.
2. A new tag goes at most four levels deep, not counting "All cards". The app and the API both hold to this.
3. New and renamed tags are lower case. Capitals become lower case as they are typed. `>` and `/` in a name become spaces, and extra spaces are removed.
4. Two tags in the same place whose names differ only in capitals count as the same name.
5. A tag stays until it is deleted, even when no card uses it.

### The tree

6. Choosing a tag, filtering and the tag page show the same indented tree in alphabetical order, with "All cards" at the top. Very faint vertical lines run along the nesting.

### Choosing a tag, when adding and when editing a card

7. The form has one tag field. It shows the full path with an X that removes the tag, or "Choose tag" when there is none. Tapping it opens a full-screen "Choose tag" page.
8. The page has a search box above the tree, which has checkboxes. Ticking a tag lightly ticks its parents and "All cards". Ticking another replaces it. Ticking "All cards", or the ticked tag again, means no tag.
9. Searching shows the tags whose own name contains the text, with their parents. With no match it says "No matching tags".
10. Done closes the page and puts the ticked tag on the card. X or Escape closes it and leaves the card's tag as it was. Neither saves the card.
11. Each row has a + that opens a name box right under that tag. The + on "All cards" adds a top-level tag. Tags on the fourth level or deeper have no +.
12. Adding a tag ticks it, clears the search and keeps the page open, so `geography > us capitals` can be made in one visit. Adding a name that already exists there ticks the existing tag.
13. Done with a name still in the box adds that tag first. If adding fails, the page stays open, keeps the name and shows an error.
14. A new tag is kept as soon as it is added, even if the page or the card is then closed without saving.
15. The New tag pop-up and the tag list from RET-12 are gone. Saving works as RET-12 left it: the form closes, "Saved" shows, and the next card starts fresh.

### Library and filters

16. Each card in the Library shows its full tag path, or "No tag", followed by "Archived" when it is archived.
17. The filter sheet in the Library and in Review shows Priority, then Show (Library only), then the checkbox tree. Tags go last because the tree can get long, which would push the others out of reach.
18. Several tags can be ticked. Ticking a tag includes everything under it, and those rows are lightly ticked. Ticking a tag replaces any ticked tag above or below it. "All cards" clears the tags and leaves the other filters.

### The tag page

19. The Library has a Cards and Tags switch at the top. Coming back from a card returns to the same side, with the same tags expanded and the same scroll position.
20. Tapping a tag shows or hides the cards directly on it, newest first, with archived ones last and marked "Archived". "All cards" does this for the cards with no tag. Tags without cards of their own have no arrow. Tapping a card opens it for editing.
21. No counts are shown in the tree.
22. The + beside "All cards" adds a top-level tag. The pencil on a tag opens its name for editing, with a bin, Save and "Add a tag inside", which is left out from the fourth level down.
23. Renaming updates every card and child tag under it, archived cards included. A name that already exists in the same place is refused with "There is already a tag with this name here", and the box stays open. A tag never clashes with itself: renaming `CS` to `cs` works when no other `cs` is there, and so does tapping Save on `CS` without typing, which makes it `cs`. Saving an unchanged lower-case name just closes the box.
24. The bin asks first. The question says how many cards, archived ones included, and how many child tags move up and where, that no cards are deleted, and which child tags will combine with one already there.
25. Deleting moves the tag's cards and child tags up one level, or to "All cards" when nothing is above. A child that meets a tag with the same name combines with it, including cards and children, at every level below. The existing tag keeps its spelling.
26. After a rename, an unfinished new card and the filters in use follow the tag to its new name. After a delete, an unfinished new card moves up with the others, and a filter on the deleted tag is removed. A filtered review that still has a filter keeps its place.
27. If a rename or delete fails, the page says so and shows the tags as the server has them.

### Existing data

28. The migration creates the `tags` table and fills it from the tags on every card, archived cards included, with every parent level. It changes no card.
29. Existing tags with capitals, or deeper than four levels, are copied exactly as they are. They can be chosen, filtered, renamed and deleted like any other. Renaming one makes its own level lower case.
30. If a card turns out to have several tags, it keeps all of them. The Library shows every path, the card appears under each of its tags, and filters, renaming and deleting work on each. Its edit form shows all the paths, and says "Choosing a tag replaces these". They are replaced only when the user chooses a tag or taps X. Saving any other field leaves them.
31. Rename and delete change the cards and the table in one transaction, so both change or neither does.

### Look

32. Every screen matches the approved mockup in light and dark, at phone size and on a wide screen.

## Approach

No new library.

**Data**

- `migrations/0002_tags.sql`: `CREATE TABLE tags (path TEXT PRIMARY KEY CHECK (path <> '')) STRICT`, filled by one `INSERT ... SELECT` that walks each card's paths. It has no rule about capitals or depth, so no existing tag can make it fail. The four-level and lower-case rules live in the API, and apply only to new names.
- `cards.tags` stays a JSON list, now with at most one path on any new write. Turning it into a single column would rewrite every card and force a choice for a card with several tags.
- The tags that exist are the table plus whatever the cards use. The two match, except for cards saved in the seconds between Deploy's migration and the new version going live. Those tags still show up, and still rename and delete.

**API**

- `worker/tags.ts`: `GET /api/tags` lists the paths, `POST` adds one, `PATCH` renames one and `DELETE` removes one. The last two return which paths moved where, and the app applies that to its loaded cards, the filters and the unfinished card.
- `worker/cards.ts`: a tag that doesn't exist is refused with 409, such as one that was just renamed on another device. The form then says "That tag has changed. Choose it again." and keeps everything typed.
- `shared/tags.ts`: plain functions, used by both sides, for cleaning a name, building the tree, and working out where paths go on a rename or delete, including combining.

**App**

- `src/ui/TagTree.tsx` draws the indented rows and guide lines for all three places.
- `src/ui/ChooseTag.tsx` replaces `NewTag.tsx`. Like it, this is a full-screen dialog whose keys don't reach the card form.
- `src/ui/TagField.tsx` becomes the single field. `typedTag` and its matching code go away, so saving no longer waits for the cards to load.
- `src/screens/TagPage.tsx` is the Tags side of the Library. Its state sits in `useLibraryView`.
- `FilterSheet.tsx`, `ReviewBar.tsx`, `Library.tsx`, `filters.ts` and `src/review/session.ts` change for the tree and for filters that follow a rename.

**Scripts and docs**

- `scripts/restore.mjs` applies pending migrations after loading a backup, then also checks the `tags` table. Without this, the weekly backup would fail between this landing on `main` and the next Deploy. README step 4 is no longer needed.
- `seed/sample-cards.sql`: `sample-08` goes from two tags to one. The seed fills `tags` and adds one unused tag.
- `VISION.md`: one tag or none, the tree, the tag page and deleting. `ARCHITECTURE.md`: "Tags are paths on the card" gains the table of paths and drops "the tag list is whatever the cards use". Parent links stay rejected. `mockup.html` gets the approved screens.
- The `verify` skill is updated where its examples no longer fit.

## Verification

Playwright CLI drives the app on a local database. "Phone" means `--device="iPhone 15"` with taps.

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1 | Choose `us capitals`, save, and read the row. Send two tags, and an unknown tag, with curl | Yes: API |
| 2, 11 | Build four levels and check the fourth has no +. Post a fifth with curl | Yes: API |
| 3 | Type `US > Capitals` and read the box, then the table | Yes: cleaning a name |
| 4, 12 | Add a name that exists, beside a sample tag with capitals | Yes: API |
| 5 | Add a tag, close without saving, reload. Delete the only card on a tag, reload | Yes: API |
| 6 | Compare the order and lines in all three places | Yes: order |
| 7, 8, 10 | Tick, replace, untick, "All cards", X on the field, X and Escape on the page, on both forms. Read the row after each save | No |
| 9 | Search for a child, a parent and nothing | Yes: which tags show |
| 13 | Done with a name typed. Then block the API and repeat | No |
| 14 | Add a tag, then X on the page and on the card, and read the table | No |
| 15 | Save a new card and read the address, "Saved" and the next form. Ctrl+Enter on the page must not save the card | No |
| 16 | Read rows with a tag, with none, and archived | No |
| 17, 18 | Tick a parent, a child, several, and "All cards", with a priority set, in the Library and in Review. Compare the count with the list | Yes: ticking and matching |
| 19 | Expand and scroll, open a card, and return by Save and by X | No |
| 20, 21 | Expand tags with active and archived cards, "All cards", and one without cards | Yes: order |
| 22, 23 | Rename a parent with archived cards under it, then to a taken name. Rename `CS` to `cs`, by typing and by only tapping Save. Read both tables | Yes: API and paths |
| 24, 25 | Delete a middle tag, a top-level tag, one whose child combines two levels down, and an unused one. Compare the question with the rows before and after, and the number of cards | Yes: API and paths |
| 26 | Leave a card unfinished, filter Library and Review partway through, then rename and delete | Yes: filters and the review session |
| 27 | Block the API, then rename and delete | No |
| 28, 29 | Apply only `0001`, add cards with capitals, six levels, several tags and each state, apply `0002`, and compare every card before and after | Yes: migration |
| 30 | Put two tags on a card in the database. View it, edit only its front, then choose one tag. Read the row each time | Yes: API and paths |
| 31 | Covered by the test: make one write in the batch fail and check that nothing changed | Yes: API |
| 32 | Screenshots of every changed screen in light and dark at 390×844 and 1440×900, beside the mockup | No |
| Scripts | Restore an export from before the migration and one from after | No |

Ben checks on his iPhone, after Deploy, that the keyboard doesn't cover the name boxes.

## Out of scope

- Moving a tag to a different parent, including to combine two existing tags
- Counts beside tags
- Cleaning up existing capitals, and cards with several tags if there are any
- Anything under V2 or the stretch goals
