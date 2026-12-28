# Back end

- `agent/runStep.ts`: one agent step. May read the evidence a second time if the agent asks to.
- `agent/prompt.ts`: what the agent is told
- `agent/gemini.ts`: the Gemini call. Uses a second model once if the first is full.
- `agent/errors.ts`: turns failures into clear messages without leaking keys
- `agent/redact.ts`: removes emails and phone numbers
- `integrations/types.ts`: shapes for later features

The key is read only in `gemini.ts`. Never put one in `frontend/` or `shared/`.
