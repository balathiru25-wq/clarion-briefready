# Phase 6A report, 29 December 2026

## Live Gemini preview

Request, typed into the running app as a guest and not used anywhere before:

> I repair old harmoniums and tablas in Thanjavur. People keep calling to ask if their instrument is finished. I want them to look up where their repair has reached using the number on their receipt, and send photos of a new instrument so I can tell them if it can be saved. Some instruments are 80 years old. I do not sell anything.

No layout was written by hand. `gemini-3.1-flash-lite` read the request and `gemini-3.5-flash-lite` composed the preview (2 calls, 15.5 seconds).

- **Parts:** 3 screens and 5 parts of 4 kinds: a receipt lookup form, text, a repair tracker, a photo request form and a summary.
- **Navigation:** typing a receipt number and pressing "Look up" opened the repair stages. The menu opens each screen.
- **Assumptions:** "Post printed photos to the workshop" and "Customers update their own repair stages". Each has a question and three answers.
- **Correction:** the first was changed to WhatsApp, copied, pasted back and appeared as one change waiting for approval.

**Weak points of the live result**
- The first attempt had only 2 screens and 2 parts (screenshot 0). The app now asks once more when a preview is that small.
- The photo field is a plain text box, not a real upload.
- The second assumption has no place in the sketch and is shown below it.
- The assumptions are correctable but a little unlikely. This is one request, so it does not prove the quality of every preview.

### Which pictures are live

| Live Gemini output | Fixtures (layouts written by hand for tests) |
|---|---|
| Everything in `preview-screenshots/phase-6a-live-gemini/` | The badminton, cars, hospital and photography pictures, `beekeeper-*` and `fallback-built-in` |
| `live-gemini-beekeeper.jpg` (earlier phase) | The guided demo at `/demo` |

The client link in screenshots 2 to 4 was packed in the browser from the saved live preview, because sending a link in the app needs a sign-in. Its content was not changed. It had no project reference, which a normal link has.

## Model routing

| Work | Asked first | Then |
|---|---|---|
| Reading requests, replies, briefs | `gemini-3.1-flash-lite` | 3.5 Flash Lite, then Helium |
| Previews | `gemini-3.5-flash-lite` | 3.1 Flash Lite, then Helium |

Before, Helium was asked first for everything. That explains 23 of 20 requests a day, and why the overflow went to 3.5 Flash Lite.

One unfamiliar request (a village seed library) was given to each model alone:

| | 3.1 Flash Lite | 3.5 Flash Lite |
|---|---|---|
| Structured output accepted | Yes | Yes |
| Quotes rejected by our checks | 0 | 0 |
| Time to read the request | 4.7 s | 21.3 s, including busy errors |
| Time for the preview | 11.4 s | 5.9 s |
| Preview size | 2 screens, 2 parts | 2 screens, 2 parts |

3.5 Flash Lite answered "busy" (503) three times this evening. Each time the app retried or used the other model.

- Change models with `GEMINI_MODEL`, `GEMINI_BACKUP_MODEL` and `GEMINI_PREVIEW_MODEL`.
- Each model rests after 14 requests in a minute (`GEMINI_MAX_PER_MINUTE`). This counts per server process, so several servers sharing one key can still pass 15.
- The number of attempts per request is unchanged. A small preview can now use the one correction call that already existed.

## Client page and summary

- The first open assumption is highlighted on arrival, and the page explains the blue question marks.
- "Next guess", "bad version" and "I don't know what instead" are gone. Replies written with the old wording are still read.
- The last page shows three separate states: answered, copied, and not sent by this page. The last one is never ticked.
- The freelancer sees requested changes first, then open points, then the approval button. Quotes stay with each item.
