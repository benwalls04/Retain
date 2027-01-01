# Retain: Vision

## Purpose

Short-form content and AI put more information in front of us than we can remember. Retain is one central place for the facts, ideas and concepts I run into, with regular flashcard review so I can recall them later.

Unlike Quizlet, there are no separate sets. Every card lives in one pool, and tags narrow the pool when I want to focus on a topic.

## Who it is for

Only me. It is a web app installed on my iPhone's home screen, and it also works in my laptop's browser. It will not be on the App Store.

## What success looks like

After three months:

- I review on at least 5 days a week.
- Adding a card takes under 20 seconds.

## Core concepts

### Card

- Text front and text back. Review always shows the front first.
- A priority: high, medium (default) or low. Only I change it.
- One tag, or none.
- A state: active, archived or draft. Only active cards can appear in review.

### Tags

- Nested up to four levels deep, such as `cs > databases > indexing`. A card's one tag can be at any level, and the levels above it come with it.
- Shown everywhere as the same indented tree, with "All cards" at the top. A card's tag is chosen from the tree, and new tags are added there, inside any other.
- Always lower case.
- A tag stays until I delete it, even when no card uses it.
- Filtering by a tag includes everything nested under it.
- Filtering by several tags shows cards matching any of them.

## V1

There are three screens, Review, Library and Settings, plus a form for adding cards.

### Review

- I flip a card, then rate it **Forgot** or **Got it**.
- Swiping the back of a card also rates it, right for Got it and left for Forgot.
- The unfiltered review is an endless stream that I can leave at any time.
- Cards are picked at random, weighted by priority, time since last seen, and how well I knew the card. There are no due dates and no backlog.
- New cards come first until they have been reviewed once, oldest first. While new cards are waiting, they alternate with older ones so they don't take over.
- In All, a rated card does not come back the same day. A forgotten card becomes more likely on later days.
- When no cards are left for the day, the app says so and offers **Go again**, which allows repeats.
- **All** and **Missed** switch between this stream and the cards I forgot. A card stays in Missed until I rate it Got it, however long that takes. Missed starts with the card I missed longest ago, and one I forget again goes to the back of the line. Ratings there count the same.
- An edit icon on the card lets me fix it in place. I can also archive or delete a card during review.

### Filtered review

- A filter icon outside the card narrows review by tag or priority.
- A filtered review goes through every matching card once, weakest first, and shows how many are left. This is how I study for an interview or exam.
- It includes cards already rated that day. The rule against same-day repeats applies only to unfiltered review.
- Ratings count the same as in unfiltered review.

### Adding cards

- The add button is reachable from every main screen.
- Only front and back are required.
- After saving, the form closes and returns to the screen I opened it from. The next card starts empty, with no tag and medium priority.

### Library

- A list of all cards, with text search and filters for tag, priority and state.
- I can edit, archive, unarchive or delete any card here.
- A tag page shows the tree. It starts with the top-level tags, and a tag opens to show the tags inside it, never cards. Tags can be renamed or deleted there.
- Deleting a tag never deletes a card. Its cards and the tags inside it move up one level.
- This is the only place archived cards appear.

### Daily goal and streak

- The daily goal is light gamification and does not affect which cards are picked.
- A day runs from 4 AM to 4 AM in my local time. The goal, the streak and the rule against same-day repeats all use it.
- I set the goal, which starts at 20 cards a day. Every review counts, including filtered and repeat reviews.
- The streak is the number of days in a row that I reached the goal.
- Reaching the goal shows a small celebration. I can keep reviewing afterward.
- Missed days do not carry over.
- There are no XP, levels or badges.

## V2

### Adding cards through Claude

A connector lets me ask Claude for cards, from any device. Claude saves them as drafts, and the Drafts side of the Library is where I approve, edit or discard them.

- Only I can approve a draft, and only in the app. Until then it never appears in review.
- Claude can add, list, edit and discard drafts, list tags, and create a tag I agreed to. It can read active and archived cards, such as to find gaps in a topic, but it cannot change them.
- I can also write a draft myself, with **New draft** on the Drafts side. It follows the same rules as Claude's.
- Drafts shows each draft in full, and I edit it in place. Edits save by themselves, and it stays a draft until I approve it.
- The number of drafts shows beside Drafts, and a dot beside Library on every main screen while any are waiting.
- Discarding a draft deletes it permanently, after five seconds in which I can undo it.
- **Quick add:** when I ask for one card in the middle of a chat, Claude saves it straight away and then shows it.
- **Brain dump, summary or source:** Claude shows the cards with their tags first, and saves them after one go-ahead.
- A card that relies on substantial information from outside the chat is always shown first, with what was added.
- When a card looks wrong, Claude warns me before saving. I can have it removed or fixed, and if I accept the cards as they are, they are saved.
- Claude writes five kinds of card: term to definition, definition to term, a list, steps, and a single fact. The kind is not stored on the card.
- Drafts are medium priority unless I say otherwise.

### Daily reminder

One notification a day, at a time I choose.

Details of V2 are left for when it starts.

## Stretch goals

In no particular order, with details still to be decided:

- Claude searching my cards to spot duplicates before it adds drafts
- Reviewing and adding cards offline
- Exporting all cards to a plain file
- Stats
- Images and code formatting on cards
- A source or note field on cards
- Priority for a whole tag

## Non-goals

- A public release, or support for other users
- Sharing cards, or monetization
- Separate flashcard sets
- Due dates, or a backlog of overdue cards
- Fill-in-the-blank, multiple choice or reversed cards
- Importing from Quizlet or Anki
