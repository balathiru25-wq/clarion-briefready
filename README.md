# Brief Ready

By **Team Clarion**, Chennai Institute of Technology, for HackTheFuture.

Brief Ready helps freelancers and engineers turn a vague client request into a brief backed by the client's own words. It compares what the client said with what the freelancer understood, and settles the differences before building starts.

## Run it

You need Node.js 22 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm install
```

Copy `.env.example` to `.env.local` and put your key after `GEMINI_API_KEY=`. Then:

```bash
npm run dev
```

Open http://localhost:3000. Restart the app whenever you change `.env.local`.

To check the real AI with four unrelated requests, keep the app running and open a second terminal:

```bash
npm run check:ai
```

## How it works

1. **Request.** Paste the client's message. Every point is Confirmed, Unclear or Missing, and links to the exact words.
2. **Understanding.** Describe your plan. See matches, differences and assumptions side by side.
3. **Clarify.** Answer what you can, copy one message for the client, paste the reply.
4. **Brief.** Edit, copy, download and approve.

After each step the agent picks one next action: read again, ask you, ask the client, suggest showing something, reopen a decision, leave it open, or finish the brief.

## What the code does not let the AI do

`shared/checkAnalysis.ts` checks every answer before it reaches the project.

- No client quote, not Confirmed. The quote must really be in a client message.
- Your ideas stay Suggested until the client says them.
- Deliverables must link to a requirement. Exclusions and contradictions need real quotes.
- Questions are never repeated, and parked decisions are left alone.
- If Gemini fails, the app says so. It never fills in a made-up answer.

## Folders

| Folder | What goes in it |
|---|---|
| `frontend/` | Screens and browser storage |
| `backend/agent/` | Gemini call, prompt, one agent step |
| `backend/integrations/` | Where later features plug in. Not built yet. |
| `shared/` | The project shape, evidence checks, hand edits, brief text |
| `app/` | Page and API addresses only |
| `tests/` | Automatic tests. They need no key. |

## Good to know

- Projects are saved in this browser only. There is no sign-in or database yet.
- Emails and phone numbers are removed before text goes to Gemini. Names and everything else are sent. On Gemini's free tier, Google may use that text to improve its products, so do not paste confidential client messages with a free key.
- `/api/agent` has no sign-in or usage limit. Add both before putting this online, or strangers can use up your key.
- Before this version, the app was simulated. That copy is on the branch `feature/clarion-prototype`.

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
