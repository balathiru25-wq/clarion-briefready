# How we work

1. Get the latest code: `git pull origin main`
2. Make a branch: `git checkout -b yourname/what-you-are-doing`
3. Make your change, then run `npm run lint`, `npm test` and `npm run build`
4. Push your branch and open a pull request into `main`. Ask a teammate to review it.

## Rules

- Screens go in `frontend/`, server logic goes in `backend/`.
- Agree with the team before changing anything in `shared/`.
- API keys go in `.env.local` only. Never commit them.
- Use Git to push. GitHub's upload page can skip folders.
