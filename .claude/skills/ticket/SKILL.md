---
name: ticket
description: Take one Linear ticket from its description to verified code on main. Use when the user gives a ticket ID to work on, such as "work on ticket ABC-1".
---

Run these steps in order, in the checkout you were started in. The user takes part in steps 2 and 3. After they approve the spec, carry on to the end alone, and come back to them early only when you are stuck.

1. **Load.** Read the ticket from Linear with its comments and blocking relations, then `.claude/docs/VISION.md` and `.claude/docs/ARCHITECTURE.md`. If Linear is unreachable or a blocking ticket is unfinished, stop and tell the user. Otherwise move the ticket to In Progress.
2. **Grill.** Call the Skill tool with `grilling` on the ticket. Done when the user confirms a shared understanding.
3. **Spec.** Call the Skill tool with `to-spec`. Done when the user approves the spec.
4. **Implement.** Call the Skill tool with `implement-spec`.
5. **Review.** Start a subagent with fresh context and have it call the Skill tool with `code-review` and args `medium origin/main...HEAD`, then return the findings. Fix and commit the real ones. One pass is enough.
6. **Verify.** Call the Skill tool with `verify` against the spec. On failure, diagnose, fix, commit and verify again. After three failed attempts, stop and report to the user with the work unpushed.
7. **Push.** Fetch and rebase onto `origin/main`, then `git push origin HEAD:main` as a plain, non-force push.
   - Other tickets land in parallel. For context on a conflict, use `git log`, `git show`, the other ticket's spec in `.claude/specs/` and `gh api repos/{owner}/{repo}/...` (`gh pr` and `gh issue` fail in cloud sessions).
   - If the rebase brought in new commits, repeat step 6 before pushing. If the push is rejected because `main` moved, repeat this step.
8. **Close.** Once the commit is on `origin/main`, move the ticket to Done and comment with the commit hash and what was verified.

End every run, including one that stops early, with a summary under three headings:

- **Blocked on me**: what the user needs to do or decide.
- **Changed**: what landed, the commit hash, what was verified, and any edits to the `verify` skill.
- **Found**: other work you noticed and left alone.
