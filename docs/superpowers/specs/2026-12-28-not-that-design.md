# Not That! design

Date: 28 December 2026
Status: approved and built on 28 December 2026. Team questions 4, 5 and 6 are still open.

Items marked **(my call)** were not discussed. Change any of them.

## Why

Clients often cannot say what they want, but they can point at what they do not want. Not That! shows a page that obeys every word of the request and is still terrible. Each "Not that!" settles a decision that would otherwise cause rework.

## Goals

- Turn open decisions into something a client can tap in a few minutes, on a phone, with no login.
- Fit any client request, not a fixed list of business types.
- Feed the client's choices into the existing facts, questions and brief, with the same evidence check.

## Not in this version

- A good or final design. The repaired page shows decisions, not the finished look.
- Accounts, a database, notifications or live updates.
- Sending through WhatsApp or email. The freelancer and client copy and paste.
- AI replies while the client is tapping.
- The prototype's "new idea" offers, "Shuffle" button, agent log and A/B test screen.

## It has failed if

- It mocks something the client already confirmed.
- A client mistakes it for the real proposal.
- Silence is recorded as approval.
- The freelancer's private reading reaches the client.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A. Fixed page parts; Gemini picks and words the flaws. Cards for everything else. (chosen)** | Reliable, safe and tappable. The mock page only suits websites and apps, so other projects use cards. |
| B. Gemini writes the whole page | Most variety, but slow, can break, and hard to connect each element to a decision. |
| C. Cards only | Works for every project, but loses the visual joke that makes the idea memorable. |

## The freelancer's side

A new **Not That!** tab sits after Questions.

1. Before the request is analysed, the tab says so and offers nothing.
2. Once decisions are open, a button creates the preview.
3. The bad page appears, always labelled "Deliberately bad version". Beside it is a list of its flaws.
4. Each flaw shows the client's exact words, what those words allowed, and an on/off switch. Selecting a flaw highlights it on the page.
5. **Preview as client** opens the client page. **Copy link** and **Copy message** are for sending. The message can be edited first.

```
+--------------------------------------+---------------------------+
|  Deliberately bad version            |  6 flaws on               |
|  LOGO    Home Home Home Home         |                           |
|                                      |  How to order        [on] |
|  [ Please phone us ]                 |  "a way to order"         |
|  Pay by posting a cheque             |  A phone number counts.   |
|                                      |                           |
|  Menu: IMG_4029.jpg (blurry)         |  Payment             [on] |
|                                      |  Not mentioned            |
+--------------------------------------+---------------------------+
   Preview as client     Copy link     Copy message
```

If the project changes later, flaws about newly confirmed topics switch off and stay off. A notice offers to create a fresh preview. A new preview replaces the old one, and links already sent keep working.

On `localhost`, the tab says the link only opens on this computer until the app is deployed.

## The client's side

A separate page at `/client`, designed for phones first.

1. **Welcome.** "This follows every word of your message. Is it what you meant?" One button.
2. **Tap.** Tapping a flaw stamps it "Not that!" and opens a sheet with one question, up to three choices, **Type my own** and **Not sure**. A choice repairs that part on the spot. Choices can be changed.
3. **Before and after.** A slider compares the bad page with the client's choices. Card-only projects skip this step.
4. **Send back.** A readable message with a copy button, plus the phone's share menu where available.

The client can finish at any time. Refreshing the page keeps their answers on that device **(my call)**.

### The message they send back

```
My answers to the bad version:
1. How to order. Not that: "Please phone us". I want: Online basket.
2. Payment. Not sure yet.
Not answered: Photos, Opening hours.
```

This replaces the prototype's coded reply **(my call)**. Both sides can read it, it survives editing, and it needs no special decoder.

## How a reply changes the project

The freelancer pastes the message into "Add the client's reply". It goes through the normal reply analysis with these added rules:

| Client did | Result |
|---|---|
| Picked a choice or typed their own | Confirmed if the words are specific, unclear if they are vague. The quote is the text after "I want:" |
| Rejected the flaw, then "Not sure" | Stays open as a question |
| Did not tap it | Stays open. Never treated as approval |

- The rejected text is never recorded as something the client wants.
- Facts quoted from this message are labelled "Chosen by the client". The shared schema already has `client_choice` for this.
- The app recognises the message by its first line. If that line is edited away, the reply still works but loses the label.

## Creating the flaws

One Gemini request, with one retry if the checks reject something. It uses the existing model fallback and error messages.

**Sent to Gemini:** client messages with phone numbers and emails removed, confirmed facts, unclear and missing topics, and open questions with their options. The freelancer's reading is not sent, so it cannot leak.

**Returned:** `page` or `cards`, then up to 8 flaws, most costly to get wrong first. Each has:

| Field | Meaning | Limit |
|---|---|---|
| `topic` | The open decision it settles | existing topic key |
| `label` | Its name in plain words | 40 characters |
| `part` | Where it appears | one from the list below |
| `quote` | The client's exact words, or empty if never mentioned | 80 characters |
| `bad` | What the page shows | 60 characters |
| `why` | How the words allow it | 120 characters |
| `ask` | The question for the client | 120 characters |
| `options` | Two or three real choices | 40 characters each |

**Code rejects a flaw when:**

- its topic is not currently unclear or missing, or the freelancer skipped its question;
- its quote is not in the client's words;
- it has no quote, but its topic is unclear rather than missing;
- its page part is already used, or it has fewer than two options;
- its text contains a web address, which might really exist.

It aims for 5 to 8 flaws but never pads. If none survive, the tab says there is nothing useful to mock and points to Questions.

### Page parts

Twelve parts, each with a bad and a repaired form **(my call; the Round 1 deck says about 25 flaws)**:

look and colours, fonts, logo, navigation, main action, payment, list of items, prices, photos, written text, opening hours and location, contact form.

Anything else becomes a **card**, such as deadline, delivery area, revisions or sign-off. Cards have no fixed list, so total coverage is wider than 25.

- Wording comes from Gemini. Layout and styling come from our code, and Gemini never supplies HTML.
- The page uses neutral placeholders such as "Your business" and "Item 1". It has no invented names, addresses or reviews.
- Repaired parts use one tidy neutral style and show the client's choice in words.

## The link

The preview is compressed into the part of the address after `#`, which browsers do not send to the server. It uses the browser's built-in compression, so no new package is needed.

- It contains only the flaws that are on. It carries **short quotes, not the full request**, which is more private and shorter than the earlier plan.
- It leaves out the "why" notes, which are written for the freelancer, the project title, the freelancer's reading and all other facts.
- Quotes have phone numbers and emails removed again before packing.
- Anyone with the link can read those quotes. The tab says so beside **Copy link**.
- The page checks the link's structure and lengths, and shows its content as plain text only. A damaged link gets a clear message asking for a new one.
- The page asks search engines not to list it.

## Where it goes in the code

| Place | Purpose |
|---|---|
| `src/lib/preview/` | parts list, Gemini contract and prompt, checks, reply message |
| `src/lib/share/` | pack and unpack the link |
| `src/app/api/preview/route.ts` | creates the flaws |
| `src/components/preview/` | bad page, cards and the Not That! tab |
| `src/components/client/`, `src/app/client/page.tsx` | the client's pages |

Changes to existing code:

- `Project` gains `preview`, empty by default. Without that default, projects already saved in the browser would fail to load.
- The reply prompt gains the rules above, and `applyTurn` sets the `client_choice` label.
- The tab bar already fills a 360px phone exactly. With a sixth tab it scrolls sideways on phones and keeps the current tab in view **(my call)**.
- `src/lib/state/schema.ts` does not change.

## Look and accessibility

- The freelancer's tab keeps Brief Ready's current style. Only the mock page is ugly.
- Questions, buttons and labels always stay readable, even over the ugliest page.
- Everything works by keyboard and screen reader. Animation is limited to the stamp and repair, and respects reduced-motion settings.
- Flaws and choices appear in the client's language. Fixed text, such as "Not sure", is English for now.

## Checks before it counts as done

- Automated tests: each rejection rule, old saved projects still load, link packing and damaged links, no private reading or contact details in the link, untapped items stay open.
- Real Gemini: a bakery site, a non-website project, a detailed request with few gaps, and a Tamil request.
- Browser: the full loop from request to client page, reply and updated brief, at 360px and desktop widths.
- Link length: under 2,000 characters for a typical English preview. A sample with 8 flaws measured about 1,130. Tamil links will be longer and need measuring with real output. Test both in a real chat app after deployment.

## Build order

1. Flaw creation and the Not That! tab. Useful alone, by showing your own screen.
2. The client page and link.
3. The reply message and project updates.

## Still depends on others

- **Team agreement.** `docs/OPEN_QUESTIONS.md` still lists three points this design answers: number of flaws (4), how clients reply (5), and no login or database (6). Silus and Sandeep own parts of this work.
- **Deployment.** Client links need a public address.
- **Gemini limit.** The free tier allows 20 main-model requests a day. A preview and its reply use two, or up to four with retries.
