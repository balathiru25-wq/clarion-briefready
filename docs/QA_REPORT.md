# Release test and repair, 30 December 2026

Branch `repair/qa-round-2`, cut from `b9f110d`, the commit that was live on Vercel when testing began. `Clarion-QA.patch` was not on this computer, so its fixes were written again from its description.

## Where each result comes from

| Kind | Meaning |
|---|---|
| Code | Vitest, no network |
| Stand-in | Real app in Edge. Gemini is a local server with fixed answers |
| Emulator | As stand-in, with accounts in the Firebase emulators |
| Real Gemini | Real calls with the project's key, from this computer |

## Results

| Command | Kind | Result |
|---|---|---|
| `npm ci` | Code | Installed |
| `npm run lint` | Code | No problems |
| `npm test` | Code | 574 passed |
| `npm run test:accounts` | Emulator | 16 passed |
| `npm run build` | Code | Built |
| `npm run test:e2e` | Stand-in and emulator | Full run: 37 of 38 passed. The last failed on an error in the test helper. After fixing the helper, that test and two others were run again and passed. The full suite was not repeated |
| `tests-live/release.test.ts` | Real Gemini | 2 passed. Answers took 6 to 9 seconds |

Before the fixes, the first 44 new checks in `tests/release.test.ts` gave 33 failures against the live version's code.
Changed files: `git diff --stat b9f110d`.

## What was wrong, and why

| Problem | Cause | Fix |
|---|---|---|
| Analysis failed after a minute (504) | The Gemini library ignores its own time limit when it is given a stop signal. A hung call ran until Vercel ended it after 60 seconds, so the backup model was never asked. Production logs show five such requests | `src/lib/ai/gemini.ts` ends the call itself and asks the backup model |
| "Something went wrong" | A Vercel error page is not JSON, and all of them got one message | `src/lib/store/store.ts` names time-outs, limits, busy, offline and unreadable answers |
| No way to retry on Preview after a failure | The screen did not know the request was unread | `src/components/ui/Unread.tsx` shows the state and a working retry on four screens |
| Preview quoted unrelated words | Only checked that the quote existed in the message | `src/lib/preview/basis.ts`. Missing facts carry no quote and are labelled as assumptions, in old previews and new links too |
| Gallery "excluded" while warning it was not | "Leave X out" was not understood as an exclusion | `src/lib/validation/meaning.ts`, including "don't leave out", "maybe leave out" and placement |
| Vague words dropped ("modern", "quickly", "like the big brands") | The AI read past them and nothing checked | `vagueParts` keeps each as an unclear point with a question |
| "Can you do it before Pongal?" was confirmed | A date in a question counted as a statement | Dates and prices inside a question stay unclear |
| "No online booking or payments" lost payments; an unset budget became background | Found with real Gemini | `src/lib/agent/check.ts` |
| Phone numbers and emails left the browser | They were removed on the server only, before the AI | `redactBody` removes them in the browser before sending. The server still checks |
| Contact details became the project name | First words were used as they were | `firstWords` skips them |
| Header wider than small phones | Five items did not fit | Icon-only Demo button on phones |
| Every tab had one title | Static title | Project and section name |
| No link preview, no security headers | Missing | Preview image and tags, five headers in `next.config.ts` |

Going to Demo was not found to cause the failures. The logs point to hung Gemini calls, and a browser test now goes through History, Preview, Demo and Continue with one job.

## Controls

| Area | Checked effect | Kind | Result |
|---|---|---|---|
| Home | Five samples, both input modes, own reading, agent mode, empty text, drafts after reload, samples stay | Stand-in | Pass |
| Files | Text, email, unreadable and too large | Stand-in | Pass |
| Analyse | Button, Ctrl+Enter, double press makes one job | Stand-in | Pass |
| Stop, reload, offline, 408, 429, 502, 504, cut-off JSON, busy, hung model | Right message, text kept, working retry | Stand-in | Pass |
| Requirements | Quotes come from the message, press shows the source, gallery and budget open, business is not the audience | Stand-in | Pass |
| Not That! | Switches, phone, wide, full view, remake, old previews, settled points leave | Stand-in | Pass |
| Clarification message and reply | Clipboard text, reply recorded once, same reply noticed | Stand-in | Pass |
| Approvals | Approve, turn down, edit, later, together, reconsider, nothing added before approval | Stand-in | Pass |
| Alignment | A reading against the client shows both quotes | Stand-in | Pass |
| Engineering, Ask AI | Investigation ends, answer appears | Stand-in | Pass |
| Brief | Edited line agrees in copy, Markdown file and after reload | Stand-in | Pass |
| Print | Print is called once, page hides the navigation, a PDF is made. The PDF's own text was not read | Stand-in | Partly |
| Projects | Pin, rename, both kinds of duplicate, archive, trash, restore, delete for good, search, sort | Stand-in | Pass |
| Demo | Eight steps, keys, autoplay, close | Stand-in | Pass |
| Search, theme, notifications, sidebar, back and forward, tab titles | Effect after reload | Stand-in | Pass |
| 360, 390, 768, 1440 px | 17 pages: none wider than the screen, no menu label cut off | Stand-in | Pass |
| Email sign-up, sign-in, wrong password, sign-out, reset | Including guest work moving in and a second device | Emulator | Pass |
| Account isolation | A second account cannot open the project | Emulator | Pass |
| Google sign-in | With the emulator's window | Emulator | Pass |
| Client link | Made by the app, opened signed out at 390 px, one correction copied, imported once, approved, in the brief | Emulator | Pass |

Not tested in the browser: portfolio editing, activity filter results, every settings field, sharing through the phone's share menu, and the approval line a client sends back.

## Blocked or left to do

- Google sign-in on the live address needs that address in Firebase, under Authentication, Settings, Authorized domains.
- A real mailbox was not used.
- Request limits are counted per running server, so they are approximate.

## Steps to repeat

1. `npm ci`
2. `npm run lint`, `npm test`, `npm run test:accounts`, `npm run build`
3. `npm run test:e2e`
4. `npx vitest run --config vitest.live.config.ts tests-live/release.test.ts` (real Gemini, up to 8 calls)
