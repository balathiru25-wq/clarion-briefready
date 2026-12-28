# Shared

Used by both sides, so agree with the team before changing it.

- `types.ts`: the project data format
- `schemas.ts`: checks on data sent to the server
- `engine/`: the rules. `fallback.ts` is the simulated agent and `validate.ts` checks every proposal.

This code reaches the browser, so never put secrets here.
