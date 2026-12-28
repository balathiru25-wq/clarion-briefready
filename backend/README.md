# Back end

Everything that runs on the server.

- `agent/proposer.ts`: where the AI model plugs in. It is simulated for now.
- `agent/runTurn.ts`: one agent turn, from reading the project to a checked reply
- `agent/redact.ts`: removes phone numbers and emails before a model sees the text
- `agent/prompts/`: prompts ready for the real model
- `samples.ts`: reads the sample requests on the landing page

API keys are used only here. Never put one in `frontend/` or `shared/`.
