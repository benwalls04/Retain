---
name: implement-spec
description: Implement an approved spec from .claude/specs/ in the current checkout. Use when a ticket's spec is approved and ready to build.
---

Implement the spec yourself in this session, which already holds the context behind it.

1. Build every criterion under Behavior, staying inside Out of scope.
2. Write the automated tests the spec's Verification section calls for. Test-first is optional.
3. If the change affects how the app is launched, driven or checked, update the `verify` skill.
4. Run the tests for what you changed and the static checks. The full suite runs in `verify`.
5. Commit the code, tests and spec together, with the ticket ID at the start of the message.

Done when every criterion is implemented, the checks pass and the working tree is clean. If the spec turns out to be wrong in a way that changes Behavior, stop and ask the user.
