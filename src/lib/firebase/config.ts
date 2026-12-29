// These values identify the Firebase project and are meant to be public. Access is controlled by firestore.rules.
// Each name is written out in full because Next.js only replaces NEXT_PUBLIC_ variables it can see literally.
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

/** Local test servers instead of the real project. Never in a production build. */
export const localEmulators = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "1";

export const accountsConfigured = Object.values(firebaseConfig).every((v) => v.trim() !== "");
