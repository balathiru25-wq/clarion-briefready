# Brief Ready

**By Team Clarion** · Chennai Institute of Technology · HackTheFuture: BriefReady, Agentic AI track (Round 2)

Brief Ready helps freelancers turn a vague client request into a project brief where every line is backed by the client's own words, and shows where the freelancer and the client understand the project differently.

## How it works

The front page is public. **Try as Guest** opens the workspace at `/workspace` without an account, and **See how it works** opens an example project at `/demo` that you can explore in any order. The example uses the app's own screens and rules with prepared answers. It is labelled as example data, never calls Gemini and never touches real projects.

The main path is Request, Questions, Not That! and Brief. The other screens are under **More**:

1. **Overview:** what needs you now, changes waiting for your approval, open decisions and readiness.
2. **Request:** the client's messages beside every point found in them. Press a point to see its source.
3. **Check my understanding:** what you think the project is, side by side with what the client said.
4. **Questions:** one short message with only what the client must answer, the open questions and the conversation.
5. **Not That!:** a version that is wrong on purpose, so the client can point at what they do not mean.
6. **Engineering:** agreed scope, kept apart from technical choices that are still open.
7. **Brief:** an editable brief with deliverables and acceptance checks. Copy it, download it or print it to PDF.
8. **History:** every decision and message in order, and the saved versions of what was agreed. You can see what changed between them and go back to one.

**Any kind of work.** A request can be a message, an email or `.eml` file, a whole chat, or your own description of a call. The kind of work and the project details are found by the AI and can be edited. Neither comes from a list. Points taken from your own notes are always labelled as yours, in the brief too.

The projects page sorts by what needs attention, and deleted projects can be restored. `Ctrl+K` searches everything and `Ctrl+/` opens Ask AI, which can suggest an action but never carries it out by itself.

Code checks every quote against the original text. Anything the AI cannot back up is left out. Client facts, freelancer decisions, freelancer assumptions and AI recommendations are stored and shown separately. The copied, downloaded or printed brief leaves out private assumptions, the words of call notes and AI ideas, and says whether it is a draft, outdated or approved.

**The agent has three modes per project.** Manual reads only when asked. Assisted (the default) reads every new message and recommends. Autonomous also investigates the open points and drafts the next message. In every mode, sending a message, making a preview, changing a saved requirement, accepting new work and approving the brief need the freelancer. `lib/agent/authority.ts` holds that rule.

**Before asking the client,** the agent looks for answers they already gave and compares the different things their words could mean. "Online appointment booking" may be an instant reservation or a request that reception approves. A message holds at most three questions by default, one question may settle several points, and nothing is asked more than twice.

Short replies are read strictly. "Ok" confirms something only when a single yes/no question was sent. Otherwise it means no objection, the questions stay open, and a one-question follow-up is drafted. Silence confirms nothing: after one reminder the app lists what can start and what must wait.

**Nothing old overwrites something new.** Every proposal, question and brief on screen has a short code of its content. If the content changed meanwhile, the click saves nothing and says why. An AI answer about an older state of the project is dropped, the same reply is recorded once, and an answer to an older preview is marked. The same amount or date in other words ("25k", "₹25,000") is not a change. "We will decide later" stays on record and is not asked again. When clients contradict themselves, you record which statement they told you holds.

**Two approvals, never mixed.** Your approval covers one exact version of the brief. The client's approval is recorded only from their own pasted words. Both lapse when the brief changes.

**Not That!** shows the client a version that obeys every word they wrote but may not be what they meant. They open a link, tap what is wrong (or say it is fine) and send back a short message, which updates the project like any other reply. Gemini also composes how the sketch is built: it picks screens, order, look and parts (lists, calendars, galleries, forms, summaries and more) from our own components in `components/preview/blocks.tsx`. `lib/preview/compose.ts` checks that choice, no generated code ever runs, and an unusable layout falls back to the built-in version. The preview is packed into the link after `#`, so the client needs no login and nothing is stored on a server.

The sketch comes in six design directions (editorial, minimal, corporate, luxury, playful, functional) that the freelancer can switch. When a client turns a guess down, `lib/preview/adapt.ts` changes the sketch in the browser, without another Gemini call, using alternatives Gemini prepared with the layout. If none was prepared, the page says the change is noted but not shown. `lib/share/summary.ts` then shows the freelancer what changed, what was turned down and what is still open. Nothing is saved until they approve it. Screenshots are in `docs/preview-screenshots/phase-4.5b`.

**Accounts** are optional. Guests can do everything except send client links, and their projects stay in the browser. Signing in saves projects privately, moves guest projects along, and adds a profile and AI preferences the freelancer controls. Preferences shape tone and choices. They never count as something the client said.

Next: portfolio references in briefs, client communication, WhatsApp and engineering recommendations.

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
cp .env.example .env.local   # add GEMINI_API_KEY, never commit it
npm run dev                  # http://localhost:3000
npm test                     # unit tests
npm run test:live            # real Gemini calls. Refuses to run unless ALLOW_REAL_GEMINI=1 is set
curl "localhost:3000/api/health?models=1"   # asks each Gemini model for a small answer, once an hour at most. Only with npm run dev
npm run test:accounts        # security rules, in the local Firebase emulators (needs Java)
npm run test:e2e              # browser tests with a stand-in for Gemini and the Firebase emulators (needs Edge and Java)
```

Accounts need a free Firebase project: [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).

## Stack

Next.js · TypeScript · Tailwind · Zod · Vitest · Gemini API · Firebase · Vercel

## Project map

```
src/
  lib/state/        schema.ts (shared draft) and project.ts (the working project model)
  lib/ai/           the Gemini client and removal of contact details
  lib/agent/        prompts, checks, merging, approvals, modes, readiness, history, shared route handling
  lib/investigate/  answers already given, risk of each open point, different ways to build it
  lib/assist/       answers to the freelancer's questions about a project
  lib/validation/   quote and evidence checks, no AI
  lib/store/        projects, drafts, conversations, screen preferences and the theme, in the browser and the account
  lib/account/      session, sign-in actions, profile and AI preferences
  lib/cloud/        reading, writing and merging account data
  lib/firebase/     Firebase settings and start-up
  lib/server/       who is calling, and request limits
  lib/export/       brief and question text
  lib/plan/         who decides each open point, the message to the client, and short replies
  lib/preview/      "Not That!" flaws: contract, prompt and checks
  lib/share/        the client's link and reply message
  components/       shell (navigation, search, assistant), home, projects, workspace, agent, preview, account, client, ui
  app/api/          extract · interpretation · reply · brief · preview · plan · investigate · assist · health
tests/              Vitest tests
tests-live/         the five businesses, with real Gemini
tests-accounts/     tests against the real security rules
firestore.rules     who may read and write what
docs/               roadmap, jobs and open questions
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how we work together.

## Example photos

The photos in the Not That! websites are CC0, public domain or under the Unsplash licence. Who took each one, and where it comes from, is in [credits.json](public/preview/credits.json).
