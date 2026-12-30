# Set up accounts

Accounts use Firebase Authentication and Firestore on the free Spark plan. No billing card is needed. Without these steps the app still works for guests.

1. Open https://console.firebase.google.com and create a project. Google Analytics is not needed.
2. **Build > Authentication > Get started.** Turn on **Google** (choose a support email) and **Email/Password**. Leave "Email link" off.
3. **Authentication > Settings > Authorised domains.** Check that `localhost` is listed. Add your Vercel address without `https://` when you deploy, such as `clarion-briefready.vercel.app`. Google sign-in fails on any address that is not listed.
4. **Authentication > Settings > Password policy.** Set the minimum length to 8 and require it, so the rule also holds outside this app.
5. **Build > Firestore Database > Create database.** Choose **Production mode** and a region near your users, such as `asia-south1`. The region cannot be changed later.
6. **Firestore > Rules.** Replace everything with the contents of `firestore.rules` and press **Publish**. Saving fails until this is done.
7. **Project settings > General > Your apps > Web (`</>`).** Register an app without Hosting. Copy four values into `.env.local`:

   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=        # apiKey
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=    # authDomain
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=     # projectId
   NEXT_PUBLIC_FIREBASE_APP_ID=         # appId
   ```

8. Restart `npm run dev`. On Vercel, add the same four values under Environment Variables and deploy again.

These four values are public by design. Do not create or add a service account key: the app does not use one.

Google sign-in opens a small window. The redirect method is not used: the sign-in address differs from the site's address, and current browsers block the storage that method needs in that case.

Optional: **Authentication > Templates** changes the sender name on the confirmation and reset emails. They often land in spam from a new project.

## Try it without a Firebase project

Needs Java 17 or later.

1. Put any text in the first two and last values above, `demo-briefready` as the project id, and `NEXT_PUBLIC_FIREBASE_EMULATORS=1` in `.env.development.local`.
2. Run `npm run emulators` in one terminal and `npm run dev` in another. Confirmation links are printed by the emulator.

`npm run test:accounts` checks the security rules with two separate accounts.
