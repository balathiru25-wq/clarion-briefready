# Front end

Everything the user sees.

- `landing/`: the landing page. `hero/config.ts` holds the artwork settings, `story/` holds the 3D scroll story.
- `workspace/`: the screens at `/brief`
- `store/`: project state and saving in the browser
- `lib/api.ts`: the only file that calls the back end
- `brand/`: the logo and the status lines

Do not import from `backend/`. The code check will fail if you do.
