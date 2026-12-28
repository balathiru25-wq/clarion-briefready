# Clarion

**Team Clarion** · Chennai Institute of Technology · HackTheFuture, BriefReady

Reads a vague client request, asks about what it leaves out, and writes a brief both sides approve.

> **Status:** working prototype. The AI is simulated with built-in rules, and projects are saved in the browser. There are no API keys, outside services or database yet. The deliberately bad website preview is not built.

## Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

- http://localhost:3000 is the landing page
- http://localhost:3000/brief is the workspace
- http://localhost:3000/?tune shows the temporary hero artwork controls

## Folders

| Folder | What goes in it |
|---|---|
| `frontend/landing/` | Landing page, hero artwork and 3D story |
| `frontend/workspace/` | Chat, brief, history and approval screens |
| `frontend/store/` | Project state, saved in the browser |
| `backend/agent/` | One agent turn: propose, check, repair, log |
| `shared/` | Data types and the rules engine, used by both sides |
| `app/` | Page addresses and API routes only. Keep these files short. |
| `tests/` | Automatic tests |
| `docs/` | Product rules, hero artwork notes and open decisions |

How an answer travels:

```
frontend/store → frontend/lib/api.ts → app/api/agent/turn → backend/agent/runTurn.ts → shared/engine/validate.ts
```

## Connect a real AI model

1. Write a `Proposer` in `backend/agent/proposer.ts`. The prompts are ready in `backend/agent/prompts/`.
2. Return it from `getProposer()` and make `isAiConnected()` true.
3. Put the key in `.env.local`. It is read only on the server.
4. Add a rate limit to `app/api/agent/*` before going public.

The checks in `shared/engine/validate.ts` run on whatever the model says. If the model fails, the built-in rules take over and the app says so.

## Check your work

```bash
npm run lint
npm test
npm run build
```

## Team

| Member | Role |
|---|---|
| Shivani Ayyappan A | Team Leader & Full-Stack |
| Balakrishnan T | Backend |
| Silus Swithin Moses S | Frontend |
| Sandeep S | AI & Agentic Systems |

See [CONTRIBUTING.md](CONTRIBUTING.md) for how we work together.
