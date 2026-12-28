# Front end

- `App.tsx`: header, sections, the agent's next step, projects and log
- `screens/`: one file per section
- `store.tsx`: the open projects, saving, and running AI steps
- `lib/api.ts`: the only file that calls the server

Do not import from `backend/`. The code check will fail if you do.
