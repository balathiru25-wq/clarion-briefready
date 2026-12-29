# Accounts, private projects and AI memory

Status: built from the team's written brief of 29 December 2026.

## Who can do what

| | Guest | Signed in, email not verified | Member |
|---|---|---|---|
| Analyse, plan, preview, brief, export | yes, with a daily limit | as a guest | yes, higher limit |
| Projects | this browser | this browser | Firestore, private |
| Client link, AI memory, portfolio | no | no | yes |

An unverified account counts as a guest everywhere, so nobody can store data under an email they do not own.

## Data

- `users/{uid}`: profile and AI preferences. `users/{uid}/memories/{id}`: approved preferences.
- `projects/{id}`: `ownerId`, `memberIds` (only the owner today), `version`, `content`.

`firestore.rules` allows access only to the owner. Collaboration later means letting `memberIds` read, plus a way to change that list.

## Saving

Changes go to this browser first, then to Firestore. Each save checks `version`. When another device saved first, both versions are kept and the later one becomes a copy.

Guest projects keep their id when they move, so repeating the move cannot duplicate them. The guest copy is removed only after Firestore confirms the save.

## AI preferences

Sent with a request only for members, and used only for tone, how much to decide, how many questions to ask, and suggestions. They are never facts: a fact still needs a quote from the client that code can find. Suggested memories use fixed sentences, so no client text can reach them.

## Limits of this phase

Request limits are counted per server process. Profile pictures are stored as small images in the profile, because Firebase Storage needs a paid plan.
