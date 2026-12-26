# RET-15: Tag page expands to child tags, not cards

## Goal

Make the tag page a tree of tags only. It starts with the top-level tags, and tapping a tag shows or hides the tags inside it.

## Behavior

1. The tag page shows no cards, only tags.
2. When the app loads, only the top-level tags show, all collapsed.
3. Tapping a tag's name or arrow shows the tags directly inside it. Tapping again hides everything under it.
4. Reopening a tag shows the tags inside it as they were left, expanded or collapsed.
5. Every tag has the arrow, including one with nothing inside. Expanding that one turns the arrow and shows nothing.
6. "All cards" is a plain heading with its + and no arrow, and can't be tapped. The top-level tags always show under it.
7. Expanded tags and the scroll position stay as they are while moving around the app. Reloading the app collapses everything.
8. Adding a tag inside a collapsed tag expands it and brings the new tag into view. It expands once the tag is added, so cancelling leaves it collapsed. Adding a name that already exists there does the same for the existing tag.
9. A renamed tag, and the tags inside it, stay expanded or collapsed as they were. After a delete, the child tags that move up keep their own state. One that combines with an existing tag takes the existing tag's state.
10. Collapsing a tag closes a name box that is open further down inside it, without saving what was typed. While that add, rename or delete is being saved, the tap does nothing, so a failure is never hidden.
11. Renaming and deleting otherwise work as before, and the delete question still counts the cards that move up.
12. The filter sheet and the "Choose tag" page still show their whole trees.
13. The page matches the updated mockup in light and dark, at phone size and on a wide screen.

## Approach

No new library, API change or database change. No existing data is touched.

- `src/tagTree.ts` is new, with two plain functions: which tags show for a set of expanded ones, and what stays expanded after a rename or delete.
- `src/screens/TagPage.tsx` draws only the tags that show. The card rows and their sorting go away. It still gets the cards, for the count in the delete question.
- `src/screens/Library.tsx`: `expanded` stays in `useLibraryView`, which outlives the screen but not a reload. It no longer needs an entry for "All cards".
- `src/api/queries.ts` and `src/App.tsx`: after a rename or delete, the tags from before the change are passed along, because telling a combined tag from a moved one needs them.
- "All cards" keeps the space where its arrow was, so its name and the guide lines stay where they are.
- `VISION.md`, under Library: "A tag opens to show its cards, and can be renamed or deleted" becomes "It starts with the top-level tags, and a tag opens to show the tags inside it, never cards. Tags can be renamed or deleted there."
- `mockup.html`: the tag page loses its card rows and gets an arrow on every tag, with some tags collapsed.
- `ARCHITECTURE.md` says nothing about this and stays as it is.

This replaces criterion 20 of RET-13, and the part of 19 about returning from a card opened on the tag page.

## Verification

Playwright CLI drives the app on a local database.

| # | Proof in the running app | Automated |
| --- | --- | --- |
| 1, 2, 6 | Open the tag page after a load and read every row and button | Yes: which tags show |
| 3, 4 | Expand `cs`, then `databases`, by name and by arrow. Collapse and reopen `cs` | Yes: which tags show |
| 5 | Expand and collapse `philosophy`, which has no children | No |
| 7 | Expand and scroll, visit Cards, a card, Review and Settings, and return. Then reload | No |
| 8 | Add inside a collapsed tag, cancel once, and add a name that exists | No |
| 9 | Rename an expanded parent. Delete tags with expanded children, with and without one that combines | Yes: what stays expanded |
| 10 | Collapse `cs` with a box open inside `databases`. Repeat while a rename is held back, then let it fail | No |
| 11 | Delete a tag with cards and compare the question with the rows. Rename to a taken name | Existing tests |
| 12 | Open both trees after collapsing everything on the tag page | No |
| 13 | Screenshots in light and dark at 390×844 and 1440×900, beside the mockup | No |

## Out of scope

- A "No tag" filter. Untagged cards can't be listed on their own for now.
- An "expand all" or "collapse all" button.
