---
name: to-spec
description: Write the spec for a Linear ticket from the ticket and the conversation. Use when a ticket has been discussed and needs its spec, or when the user asks to revise one.
---

Synthesize the ticket, the conversation and the codebase into a spec. The interview is already over: if a decision is still open, ask about that decision alone.

1. Read the code the ticket touches, and follow `.claude/docs/ARCHITECTURE.md`.
2. Write the spec to `.claude/specs/<ticket-id>.md` using the template.
3. Post the full spec in the chat, since the user may be reading on a phone, and ask for approval. Revise and repost until they approve. Leave the file uncommitted until then.

<spec-template>

# <ticket-id>: <title>

## Goal

One or two sentences.

## Behavior

Numbered acceptance criteria. Each is an observable behavior that can pass or fail.

## Approach

Modules, interfaces and schema changes, with the decisions made while discussing the ticket.

## Verification

For each criterion number, how it will be proven against the running app, and whether an automated test covers it.

## Out of scope

What this ticket leaves alone.

</spec-template>
