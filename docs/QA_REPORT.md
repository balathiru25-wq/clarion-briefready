# QA report: landing page, example project and sign-in repairs

30 December 2026. Live: https://clarion-briefready.vercel.app

| | Commit | Deployment |
|---|---|---|
| Before (rollback target) | `d4c388b` | `dpl_FFuSWyxGRVqDngjgMFEUSLAEbfuh` |
| Live now | `21318c0` | `dpl_cPeN4Ef4cEpVVidW14NuiTMPY5yT` |

Branch `release/landing-and-demo`. Commits after `21318c0` change only tests and documents.

## Results

| Check | Result |
|---|---|
| Lint, types, production build | Pass |
| Unit tests (no network) | 613 passed |
| Account rules, Firebase emulators | 16 passed |
| Browser tests, stand-in AI and Firebase emulators | 54 passed |
| Text contrast, 8 pages, light and dark | Pass |
| Live site, AI blocked: 12 addresses, guest entry, example, 4 pages at phone width | Pass |

Page width was tested at 320, 360, 375, 390, 430, 768, 1024, 1366, 1440 and 1920 px.

## Real Gemini requests: 1

One analysis on the live site, after the final deployment, limited to one call with no retry or fallback. `gemini-3.1-flash-lite` answered in 4.2 seconds (3,126 tokens in, 1,483 out). The server log shows one call. The answer was valid and shown correctly: three confirmed points, "simple" and "before Pongal" unclear, online payments excluded.

Gemini's draft overview promised completion before Pongal, which nobody agreed. The app's sentence check removes that line before it reaches the brief. The answer is kept in `tests/fixtures/live-yoga.json` as a regression test.

Not tested with real Gemini in this release: replies, previews, questions, Ask AI and brief improvement. They were tested with the stand-in only. `tests-live` was not run.

## Sign-in problems found

| Problem | Cause | State |
|---|---|---|
| Google sign-in fails on the live site | `clarion-briefready.vercel.app` is not an authorised domain in Firebase | Needs the owner, see below |
| Page could wait without end when Firebase is slow | Session start had no time limit | Fixed: 12 seconds, then a way on as a guest |
| A quick double press could send a form twice | The button was disabled only after the next draw | Fixed |
| Google reused the last account without asking | No account choice was requested | Fixed |
| Messages spoke about setup files | Written for developers | Fixed |

**Owner's step:** Firebase console, Authentication, Settings, Authorized domains, Add domain: `clarion-briefready.vercel.app`.

Real registration, email delivery and Google sign-in were not tested on the live site, because that would create real accounts. They were tested against the emulators.

## Known limits

- Request limits are counted per running server, so they are approximate on Vercel.
- Vercel previews have no Firebase or Gemini settings, so accounts and analysis are off there.
- Google sign-in uses a window only, not a redirect. In-app browsers that block windows need email sign-in.

## Repeat the live check

`node e2e/live-check.mjs https://clarion-briefready.vercel.app safe <folder>` blocks every AI route. The `one` option spends one real Gemini request.

## Roll back

Vercel, Deployments, `dpl_FFuSWyxGRVqDngjgMFEUSLAEbfuh`, Promote to Production.
