# Shared

Used by both sides, so agree with the team before changing it.

- `project.ts`: the one project shape
- `analysis.ts`: what the AI must return
- `checkAnalysis.ts`: checks the answer and merges it into the project
- `edits.ts`: changes made by hand
- `briefView.ts`: the brief as text, and the message for the client

This code reaches the browser, so never put secrets here.
