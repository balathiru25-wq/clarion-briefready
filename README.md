# Exactly What You Asked For

**Team Clarion** · Chennai Institute of Technology · HackTheFuture, BriefReady

Turns a vague client request into a clear project brief.

> **Status:** base code only. The app works from screen to server with one saved bakery sample. No AI is connected yet, and the bad website preview and suggestion agent are not built.

## Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000, click **Use bakery sample**, then **Review message**.

## Folders

| Folder | What goes in it |
|---|---|
| `frontend/` | Screens, and the calls they make to the back end |
| `backend/` | Server logic, AI calls and checks |
| `shared/` | Data formats both sides use |
| `app/` | Page addresses and API routes only. Next.js needs this folder. Keep its files short. |
| `tests/` | Automatic tests |
| `docs/` | Decisions we still need to make |

How a request travels:

```
frontend/components → frontend/api.ts → app/api/extract → backend/extraction → backend/validation
```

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
