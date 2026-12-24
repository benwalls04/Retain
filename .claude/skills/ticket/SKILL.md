---
name: ticket
description: Take one Linear ticket from its description to verified code on main. Use when the user gives a ticket ID to work on, such as "work on ticket ABC-1".
---

Run these steps in order, in the checkout you were started in. The user takes part in steps 2 and 3. After they approve the spec, carry on to the end alone, and come back to them early only when you are stuck.

1. **Load.** Read the ticket from Linear with its comments and blocking relations, then `.claude/docs/VISION.md` and `.claude/docs/ARCHITECTURE.md`. If Linear is unreachable or a blocking ticket is unfinished, stop and tell the user. Otherwise move the ticket to In Progress. If `origin` already has a `ticket/<ticket-id>` branch, continue from it.
2. **Grill.** Call the Skill tool with `grilling` on the ticket. Done when the user confirms a shared understanding.
3. **Spec.** Call the Skill tool with `to-spec`. Done when the user approves the spec.
4. **Implement.** Call the Skill tool with `implement-spec`.
5. **Review.** Start a subagent with fresh context and have it call the Skill tool with `code-review` and args `medium origin/main...HEAD`, then return the findings. Fix and commit the real ones. One pass is enough.
6. **Verify.** Call the Skill tool with `verify` against the spec. On failure, diagnose, fix, commit and verify again. After three failed attempts, stop and report to the user with the work unpushed.
7. **Push.** Fetch and rebase onto `origin/main`, squash any work-in-progress commits, then `git push origin HEAD:main` as a plain, non-force push.
   - Other tickets land in parallel. For context on a conflict, use `git log`, `git show`, the other ticket's spec in `.claude/specs/` and `gh api repos/{owner}/{repo}/...` (`gh pr` and `gh issue` fail in cloud sessions).
   - If the rebase brought in new commits, repeat step 6 before pushing. If the push is rejected because `main` moved, repeat this step.
8. **Close.** Once the commit is on `origin/main`, move the ticket to Done and comment with the commit hash and what was verified. Delete the `ticket/<ticket-id>` branch if there is one. Cloud sessions can't delete branches, so there, list it under **Changed** in the summary instead.

## Saving progress

A cloud machine can lose uncommitted files while it waits. Before ending any turn with unfinished work, commit it and push it to `ticket/<ticket-id>`. That branch belongs to this run alone, so force-pushing it after a rebase is fine. Never open a pull request from it.

## Reporting to a coordinator

This applies when the session is a thread in a Claude project. The coordinator stands in for the user: wherever a skill says to ask, tell or wait for the user, end your turn with a message to the coordinator instead, and continue when it replies. Start that message with one of these words on its own line:

- `QUESTION`: numbered questions in the grilling format, each with your recommended answer. Say which ones would change or contradict the vision or architecture, or need something only the user can do.
- `SPEC`: the full spec, for approval, sent once the grilling frontier is empty. After each reply to a `QUESTION`, recompute the frontier: if it holds any question, send another `QUESTION`, even when the coordinator's reply asks for the spec. If it is empty, the coordinator's answers count as confirming the shared understanding, so go straight to the spec. Point out anything in it that would change the vision or architecture, or delete or rewrite real data.
- `STOPPED`: why, and where the work stands.
- `DONE`: the summary below.

## Summary

End every run, including one that stops early, with a summary under three headings:

- **Blocked on me**: what the user needs to do or decide.
- **Changed**: what landed, the commit hash, what was verified, and any edits to the `verify` skill.
- **Found**: other work you noticed and left alone.
