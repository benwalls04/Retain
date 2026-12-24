# Retain

- `.claude/docs/VISION.md`: what the product is and who it is for. Read it when deciding scope or product behavior.
- `.claude/docs/ARCHITECTURE.md`: the major technical decisions, one short entry each with what was chosen, why, and what was rejected. Read it before designing or changing structure, dependencies or data models.
- `.claude/docs/mockup.html`: the approved design for every V1 screen. Read it before building or changing any UI.
- `.claude/docs/COORDINATOR.md`: the instructions for the Claude project that runs tickets in parallel. Read it only when changing that workflow.
- `.claude/specs/<ticket-id>.md`: the approved spec for each ticket. Read one when working on its ticket or on code it introduced.

Tickets live in Linear. Work on one with the `ticket` skill, which pushes straight to `main` without a PR.

When a change affects how the app is launched, driven or checked, update `.claude/skills/verify/SKILL.md` in the same commit.

## Working rules

- While working, run only the tests for what you changed. Run the full suite once at the end, and again only if the code has changed since.
- List other work you notice at the end and leave it alone.
- If the user's approach has a clear problem, say so and propose an alternative, then accept their decision.
- Check a subagent's evidence before acting on its report.
- Ask before anything destructive or outside this repo: deleting data, force-pushing, changing other projects or machine settings. The `ticket` skill's Linear updates, plain pushes to `main`, and any push to or deletion of its own `ticket/<ticket-id>` branch are already approved.
