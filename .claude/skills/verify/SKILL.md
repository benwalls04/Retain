---
name: verify
description: Prove that a ticket's acceptance criteria hold in the running app. Use after implementing or rebasing a ticket, or when asked to verify a change.
---

1. Launch the app as described under Launch.
2. Exercise every criterion in the ticket's spec (`.claude/specs/<ticket-id>.md`) against the running app, using its Verification section. Automated tests support this and do not replace it.
3. Run the full test suite.
4. Report each criterion as pass or fail with the evidence you observed: a response, a screenshot, a database row. Anything you could not exercise is a fail.
5. Stop whatever you started.

## Keeping this skill current

The sections below hold what every ticket needs in order to run and check the app. Edit them in place when that changes. Checks for a single ticket belong in its spec. Everything here must work from a fresh clone on Linux, because tickets run in cloud sessions.

Edits may change how a check is run, never lower what counts as a pass. When a check fails, fix the code. If the check itself is wrong, ask the user before changing it. Mention every edit to this skill in the ticket's final summary.

## Launch

Not written yet: there is no app. The ticket that creates the app skeleton does the following, then replaces this paragraph:

- Write the commands that install, configure, start and stop the app here, including the local D1 database and its sample data. Every run rebuilds the database from the committed migrations, so that migrations from other tickets are included.
- Fill in Drive and Gotchas.
- Give the user the setup script, environment variable names and network access to enter in the cloud environment settings at claude.ai/code.

## Drive

Not written yet. How to exercise the app once it is running: URLs, test accounts, browser or API tooling.

## Gotchas

None yet.
