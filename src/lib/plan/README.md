# plan

Decides who settles each open point, writes the one message to the client, and reads short replies.

- `prompt.ts`, `contract.ts`, `run.ts`: Gemini proposes decisions, things to show and questions.
- `check.ts`: code decides what the freelancer may never settle alone.
- `flow.ts`: message planned, sent, answered or left without a reply.
- `reply.ts`: reads "ok", "no" and "2" without AI.

Design: `docs/superpowers/specs/2026-12-29-decide-then-tell-design.md`.
