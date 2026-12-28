# Back end

Everything that runs on the server.

- `extraction/`: turns a client message into a project. The AI model plugs in at `extractor.ts`.
- `validation/`: plain code that checks the AI's answers

API keys are used only here. Never put one in `frontend/` or `shared/`.
