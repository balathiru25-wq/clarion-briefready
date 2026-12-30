// Firebase error codes in plain words. Wrong email and wrong password read the same, so nobody can test which emails exist.
const SETUP = "Accounts are not working on this site right now. Your work is safe in this browser, and you can continue as a guest.";
/** What only the person running the site can solve. The visitor gets a way on, and the reason goes to the browser's console. */
const FOR_OWNER = ["auth/operation-not-allowed", "auth/unauthorized-domain", "auth/api-key-not-valid.-please-pass-a-valid-api-key.", "auth/invalid-api-key", "auth/configuration-not-found"];
const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "That email and password do not match an account.",
  "auth/wrong-password": "That password is not right.",
  "auth/user-not-found": "That email and password do not match an account.",
  "auth/invalid-email": "Check the email address. It does not look complete.",
  "auth/email-already-in-use": "This email already has an account. Sign in instead, or reset the password.",
  "auth/weak-password": "Choose a longer password, with at least 8 characters.",
  "auth/password-does-not-meet-requirements": "This password does not meet the rules set for this app. Try a longer one with letters and numbers.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes, or reset your password.",
  "auth/too-many-emails": "No new email was sent, because several were asked for in a short time. The button works again when the countdown ends. The newest email you already have may still work.",
  "auth/too-many-resets": "No email was sent, because several were asked for in a short time. Wait a few minutes and try again.",
  "auth/network-request-failed": "The connection failed. Check your internet and try again.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this page and try again.",
  "auth/account-exists-with-different-credential": "This email already has an account. Sign in with your password.",
  "auth/user-disabled": "This account has been turned off.",
  "auth/user-mismatch": "That is a different Google account. Choose the one you signed in with.",
  "auth/requires-recent-login": "For safety, sign out, sign in again and retry.",
  "auth/user-token-expired": "You have been signed out. Sign in again.",
  "auth/operation-not-allowed": "This way of signing in is not available yet. Try the other one, or continue as a guest.",
  "auth/unauthorized-domain": "Google sign-in is not available at this web address yet. Use your email and a password, or continue as a guest.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.": SETUP,
  "auth/invalid-api-key": SETUP,
  "auth/configuration-not-found": SETUP,
  "auth/web-storage-unsupported": "This browser blocks the storage that sign-in needs. Allow cookies and site data for this page.",
  "auth/operation-not-supported-in-this-environment": "Google sign-in does not work inside this app's browser. Open the page in Chrome or Safari, or use your email.",
  "auth/missing-email": "Enter your email address.",
  "auth/missing-password": "Enter your password.",
  "auth/timeout": "This took too long. Check your connection and try again.",
  "auth/internal-error": "The sign-in service had a problem. Check your internet and try again.",
  "permission-denied": "Your account refused this. Sign in again. If it keeps happening, continue as a guest, and your work stays in this browser.",
  unavailable: "The database could not be reached. Check your connection and try again.",
};
const CANCELLED = ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"];

const codeOf = (err: unknown) => String((err as { code?: unknown } | null)?.code ?? "");

/** Returns null when the person closed the Google window themselves, which is not an error. */
export function accountError(err: unknown): string | null {
  const code = codeOf(err);
  if (CANCELLED.includes(code)) return null;
  if (FOR_OWNER.includes(code)) console.warn(`[sign-in] ${code}. See docs/FIREBASE_SETUP.md`);
  // The code for signing in loads when it is first needed, which fails when the connection does.
  if (/ChunkLoadError|Failed to (load|fetch)|dynamically imported module/i.test(String(err))) return "Part of the page could not be loaded. Check your connection and reload the page.";
  return MESSAGES[code] ?? "Something went wrong. Try again.";
}

/** Why projects could not be saved to the account, and whether trying again by itself can help. */
export function saveProblem(err: unknown): { message: string; retry: boolean } {
  const kept = "Your work is kept in this browser.";
  const code = codeOf(err).replace(/^firestore\//, "");
  if (code === "permission-denied" || code === "unauthenticated" || code.startsWith("auth/user-")) return { retry: false, message: `Your account refused to save. ${kept} Sign out and in again. If this is a new Firebase project, publish firestore.rules.` };
  if (code === "newer-format") return { retry: false, message: `A project in your account was saved by a newer version of Brief Ready, so it was not replaced. ${kept} Reload the page to get the newest version.` };
  if (code === "invalid-argument") return { retry: false, message: `A project is too large for your account. ${kept} Export it, or continue in a new project.` };
  if (code === "resource-exhausted") return { retry: true, message: `The database has reached its limit for today. ${kept} It will be sent later.` };
  return { retry: true, message: `Not saved to your account yet. ${kept} It will be sent when the connection is back.` };
}

export const MIN_PASSWORD = 8;
export const emailProblem = (email: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "" : "Enter a complete email address.");
export const passwordProblem = (password: string) => (password.length >= MIN_PASSWORD ? "" : `Use at least ${MIN_PASSWORD} characters.`);
