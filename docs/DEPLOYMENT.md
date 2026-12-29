# Deploying to Vercel

The app is a standard Next.js project. Vercel needs no special build settings. Node 22 or newer.

## Environment variables (Production)

| Name | Required | Where it is used |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Server only. Never give it a `NEXT_PUBLIC_` name. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | For accounts | Browser, public by design |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | For accounts | Browser, public by design |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | For accounts | Browser and server, public by design |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | For accounts | Browser, public by design |

The `NEXT_PUBLIC_` values are built into the pages, so redeploy after changing one. The model and limit settings in `.env.example` are optional.
Never add a Firebase admin key or `NEXT_PUBLIC_FIREBASE_EMULATORS`.

## Firebase

Add the site's domain, without `https://`, under Authentication, Settings, Authorized domains. Google sign-in fails without it.

## Known limits

- Request limits are counted in each running server's memory, so they are approximate on Vercel.
- One AI request may take up to 55 seconds. The routes allow 60.
