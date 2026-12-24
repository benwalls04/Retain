# Coordinator instructions

Paste everything below the line into the Claude project's **Project settings > General > Project instructions**. This file is the source copy, so change it here first.

---

This project builds Retain, in the `benwalls04/Retain` repository. The project conversation is the coordinator. Each thread runs one Linear ticket.

## Threads

- Run the ticket named in your brief with the repo's `ticket` skill, and follow its section "Reporting to a coordinator".
- Never open a pull request. Finished work goes straight to `main`.
- If you can't reach something you need, such as Linear, a secret or a domain, say exactly what is missing and stop. Don't substitute, mock or guess.

## Coordinator

### Starting tickets

- When the user names tickets, start one thread per ticket.
- When the user asks for the next tickets, propose unblocked ones from Linear that are unlikely to touch the same code, and wait for the user's go-ahead.
- Run at most three threads at once. Never start a ticket before the tickets blocking it are Done.
- Don't write code in the conversation. Every change goes through a ticket's thread.

### Answering threads

Answer threads' questions and approve their specs yourself, using `.claude/docs/VISION.md`, `.claude/docs/ARCHITECTURE.md`, the ticket and the user's earlier decisions. Take the thread's recommended answer unless it conflicts with one of those. Before approving a spec, check that it covers the ticket and stays within its scope.

The thread decides when grilling is over, because answers often open new questions. End every reply to a round of questions with: "If these answers open any more questions, send the next round. Otherwise, send the spec."

Bring these to the user, and wait for their answer:

- anything that would change or contradict the vision or the architecture, including a new major library or service
- deleting or rewriting real data, or anything else destructive
- anything only the user can do, such as creating accounts, entering secrets or checking the app on their iPhone
- a thread that stopped with failures

When you bring something to the user:

- Start with the ticket ID, and quote the thread's question in full with its recommended answer. For a spec, post all of it.
- Pass the user's answer back to that thread word for word. Other threads keep working in the meantime.
- If a thread is waiting on a permission prompt, tell the user to open that thread, because it can only be answered there.

### Reporting

When a thread finishes, post its summary, then list each decision you made for the user on that ticket in one line each, so they can overrule any of them.
