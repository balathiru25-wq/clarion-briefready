# Exactly What You Asked For

**Team Clarion** · Chennai Institute of Technology · HackTheFuture: BriefReady, Agentic AI track (Round 2)

> If the worst version of your brief is still good, your brief is ready.

We show clients the worst website their request allows, then turn every "Not that!" into a clear requirement.

> **Status:** setup only. Features are still being decided, so nothing below is built yet except the quote check.

## Planned flow (from Round 1, may change)

1. The freelancer pastes the client's message.
2. AI labels each point **confirmed**, **unclear** or **missing**, each with the client's exact quote. Code checks that every quote is real.
3. A **deliberately bad preview** is built from a set of flaw patterns. It never contradicts a confirmed requirement.
4. The client taps what they don't want. The **Auto-Suggest Agent** decides whether to ask, suggest or stay silent.
5. The client's reply updates the brief. The freelancer edits and approves it.

## Team

| Member | Role | Owns |
|---|---|---|
| Shivani Ayyappan A | Team Leader & Full-Stack | Architecture, integration, share link, approval flow |
| Balakrishnan T | Backend | `src/lib/extraction`, `src/lib/validation`, `src/app/api/extract`, `src/app/api/reply` |
| Silus Swithin Moses S | Frontend | `src/components/*` |
| Sandeep S | AI & Agentic Systems | `src/lib/agent`, `src/lib/preview`, `src/app/api/agent` |

Every folder has a short `README.md` naming its owner.

## Run it

```bash
npm install
cp .env.example .env.local   # add your LLM API key, never commit it
npm run dev                  # http://localhost:3000
npm test                     # quote check tests
```

## Stack

Next.js · TypeScript · Tailwind · Zod · Vitest · one LLM API · Vercel

## Project map

```
src/
  lib/state/        shared ProjectState schema (whole team)
  lib/extraction/   message → requirements with quotes (Bala)
  lib/validation/   quote check (Bala)
  lib/agent/        Auto-Suggest Agent (Sandeep)
  lib/preview/      flaw-pattern library (Sandeep + Silus)
  lib/share/        contact stripping + share link (Bala + Shivani)
  components/       workspace, bad preview, client screens (Silus)
  app/api/          extract · reply · agent endpoints
tests/              Vitest tests
docs/ROADMAP.md     phases and what can start now
docs/JOBS.md        who does what
docs/OPEN_QUESTIONS.md   what we still need to decide
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how we work together.
