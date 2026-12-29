# How we work

1. **Never push straight to `main`.** Make a branch for each task: `bala/quote-check`, `silus/workspace-ui`, `sandeep/agent-loop`, `shivani/share-link`.
2. Pull the latest `main` before you start: `git pull origin main`.
3. Commit small and often, with clear messages: `add contradiction rule for payment`.
4. Open a pull request into `main`, link its issue (`Closes #3`), and ask one teammate to review.
5. CI must be green (lint, tests, build) before merging.
6. **The shared schema** (`src/lib/state/schema.ts`) changes only after the whole team agrees, because everyone's code depends on it.
7. **No secrets in git.** API keys go in `.env.local` only.

## Daily check-in (5 minutes)

- What did I finish?
- What am I doing next?
- What is blocking me?
