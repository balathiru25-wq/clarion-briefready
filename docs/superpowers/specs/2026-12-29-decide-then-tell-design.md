# Decide, then tell

Date: 29 December 2026
Status: built on 29 December 2026. Approved in conversation ("Build it all, tested with real Gemini, no visual redesign").

## Why
Every gap used to become a question for the client. Clients are busy, often cannot answer in technical terms, and expect the freelancer to decide what a professional should decide. The client should feel they are talking to a competent person, not filling in a form.

## Approaches considered
| Approach | Trade-off |
|---|---|
| Decide, then tell | Little client effort, but "ok" is easy to say without reading |
| Show, don't ask | Good for taste, useless for budget and dates |
| Listen first | No client effort, but a one-line request holds little |

Chosen: the first as the backbone, reading everything first, and showing only for taste.

## Rules
1. Each open item gets one route: **decide** (freelancer), **show** (preview), **ask** (client) or **leave** (not needed yet).
2. Every plan makes one to three professional choices, including ones nobody raised, such as phone-first pages. Code, not the AI, enforces who may decide. Goal, audience, content, budget, deadline and anything the client contradicts can only be settled by the client. The AI may not decide blockers or anything costly to undo.
3. One message holds at most three decisions and two questions. A follow-up holds one question.
4. The freelancer can change any route or sentence before sending. Nothing is sent by the app.
5. The app remembers what was sent, so it knows what a reply answers.

## Reading a reply
| Reply | Result |
|---|---|
| Specific words | Read by Gemini, confirmed with the client's quote |
| "ok" to a single yes/no question | Confirmed, with the question kept next to the answer |
| "1" or "2" to a single numbered question | Confirmed, with the question kept next to the answer |
| "ok" to anything else | Decisions become "told, no objection". Questions stay open |
| "no" to anything else | Decisions become "client objected". Nothing is confirmed |
| No reply | One reminder with one question, then a list of what can start and what must wait |

"ok", "no" and bare numbers are handled by code without calling Gemini.

## Brief
Freelancer decisions have their own section with their status. Deliverables and acceptance checks still come only from confirmed facts. Unsettled items stay "To be confirmed".

## Not That!
Flaws are believable misreadings a freelancer could really deliver, not jokes. Because a client may like one, they can also say "This is fine".

## Not included
WhatsApp API, reading web links, voice notes, automatic reminders, visual redesign, any change to `src/lib/state/schema.ts`.

## Known limits
- A list of short words decides what counts as a bare "ok". Unusual wording goes to Gemini, where code still refuses to confirm anything from an "ok" alone.
- "Told, no objection" is not agreement, and the brief says so.
