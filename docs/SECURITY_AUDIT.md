# Security audit, 30 December 2026

Scope: the live site, the code on `release/landing-and-demo`, the Firebase project and the Vercel project. Console settings were only read. No real Gemini calls, no real accounts, no load tests. Attacks ran against the local emulators and a stand-in for Gemini.

## Findings

| # | Severity | Finding | Where | State |
|---|---|---|---|---|
| 1 | High if a file leaks | Two Firebase admin keys are still active. The app does not use them. They bypass every database rule. | Google Cloud, service account keys | Manual: delete both |
| 2 | Medium | Guests using many addresses could spend the whole Gemini allowance. Nothing limited all guests together. | `src/lib/server/limits.ts` | Fixed: 500 a day for all guests, members keep access. Counted per server process, see Risks |
| 3 | Low | `/api/health?models=1` let any visitor make the live site call Gemini. | `src/app/api/health/route.ts` | Fixed: off in production |
| 4 | Low | Another website could start AI requests in a visitor's browser and spend their allowance. It could not read the answer. | `src/lib/agent/http.ts` | Fixed: refused with 403 |
| 5 | Low | The content policy did not limit scripts, connections or frames. | `next.config.ts` | Fixed: only this site, Firebase and Google sign-in |
| 6 | Low | Error texts named server settings to visitors. | `src/lib/agent/http.ts`, `Shell.tsx` | Fixed: plain texts |
| 7 | Low, development only | Three known vulnerabilities in the test runner. | `package.json` | Fixed: vitest 4.1.12, `npm audit` reports 0 |

## Checked and found in order

- Published Firestore rules equal `firestore.rules` (same SHA-256, ignoring white space).
- Two emulator identities: no reading, listing, changing, taking over or deleting the other's projects, profile or memories. No giving away a project, adding members, extra fields, skipped versions or other collections.
- Forged, expired, unsigned and foreign sign-in tokens are refused. An unconfirmed email counts as a guest.
- The live address is an authorised domain, and the live Google button opens Google's page. The sign-in after that was tested in the emulator only.
- Email enumeration protection is on. The browser key cannot call the Gemini API.
- The Gemini key is in no commit, no tracked file and no browser file. No service account file is or was in Git.
- Clearing cookies, new sessions and many tabs share the limit of the address. Vercel overwrites the address header. Identical requests share one Gemini call.
- Client text stays data in the prompt. Invented quotes are not confirmed, prices do not reach a brief, and approve, send and delete are not actions the AI can take.
- Script text in a client message is shown as text and does not run.
- Client links carry no notes, reasons, risks, topic keys, phone numbers or emails. Damaged and oversized links are refused.

## Risks that remain

- Request limits are counted in memory, so each server process and each restart counts from zero. A firewall rate limit in Vercel closes most of this.
- The policy allows inline scripts, because static pages need them.
- Firebase App Check is not set up. Rules protect the data without it; it would make scripted sign-ups and use of the public key harder. It needs reCAPTCHA keys and testing, so it belongs after the submission.
- Anyone who has a client link can open it. There is no expiry, because the preview is inside the link.
- Firebase enforces its own minimum password of 6 characters; the 8 in the form is not enforced by the server.
- Removing personal details covers phone numbers and emails, not names or addresses.

## Tests

`tests/security.test.ts`, `tests-accounts/accounts.test.ts` and `e2e/security.spec.ts` hold the attacks above.
