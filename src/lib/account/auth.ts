// Every sign-in action. Loaded on demand with Firebase.
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updatePassword,
  updateProfile,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { inTime, SLOW_ANSWER } from "./in-time";
import { AFTER_REFUSED, AFTER_SENT, waitBeforeResend } from "./resend";

const current = (): User => {
  if (!auth.currentUser) throw { code: "auth/user-token-expired" };
  return auth.currentUser;
};

/** The link in an email leads back to the app. Without an authorised domain it still works, but ends on Firebase's page. */
async function withReturnLink(send: (settings?: { url: string }) => Promise<void>) {
  try {
    await send({ url: `${window.location.origin}/sign-in` });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code !== "auth/unauthorized-continue-uri" && code !== "auth/invalid-continue-uri") throw err;
    await send();
  }
}

// Projects differ in which code they return for a wrong password. When signing in it must not reveal that the email exists.
// When someone confirms who they are, it is always the password that is wrong.
const WRONG = ["auth/wrong-password", "auth/invalid-credential", "auth/invalid-login-credentials"];
const wrongMeans = (code: string) => (err: { code?: string }) => {
  throw WRONG.includes(err?.code ?? "") ? { code } : err;
};

export const signIn = (email: string, password: string) => inTime(signInWithEmailAndPassword(auth, email.trim(), password), SLOW_ANSWER).catch(wrongMeans("auth/invalid-credential"));
/** Always asks which account. Otherwise Google quietly picks the last one, and nobody could switch after signing out. */
const google = () => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
};
// A window and not a redirect: the sign-in page is on Firebase's address, and browsers that separate storage between sites lose the answer on the way back.
export const signInWithGoogle = () => signInWithPopup(auth, google());
export async function sendVerification() {
  const user = current();
  try {
    await inTime(withReturnLink((s) => sendEmailVerification(user, s)), SLOW_ANSWER);
    waitBeforeResend(user.uid, AFTER_SENT);
  } catch (err) {
    if ((err as { code?: string }).code !== "auth/too-many-requests") throw err;
    waitBeforeResend(user.uid, AFTER_REFUSED);
    throw { code: "auth/too-many-emails" };
  }
}

/** Returns false when the account was made but the email could not be sent, so the page can offer to send it again. */
export async function register(name: string, email: string, password: string): Promise<boolean> {
  const { user } = await inTime(createUserWithEmailAndPassword(auth, email.trim(), password), SLOW_ANSWER);
  await inTime(updateProfile(user, { displayName: name.trim() }), SLOW_ANSWER).catch(() => undefined);
  return sendVerification().then(() => true, () => false);
}

export const requestPasswordReset = (email: string) =>
  inTime(withReturnLink((s) => sendPasswordResetEmail(auth, email.trim(), s)), SLOW_ANSWER).catch((err) => {
    if (err?.code === "auth/too-many-requests") throw { code: "auth/too-many-resets" };
    if (err?.code !== "auth/user-not-found") throw err;
  });

/** Firebase asks for a fresh sign-in before anything sensitive. */
async function confirmIdentity(password: string | null) {
  const user = current();
  if (password === null) await reauthenticateWithPopup(user, new GoogleAuthProvider());
  else await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? "", password)).catch(wrongMeans("auth/wrong-password"));
  return user;
}

export async function changePassword(oldPassword: string, newPassword: string) {
  await updatePassword(await confirmIdentity(oldPassword), newPassword);
}

/** Data goes first: once the account is gone, the rules would no longer allow it to be removed. */
export async function deleteAccount(password: string | null, removeData: (uid: string) => Promise<void>) {
  const user = await confirmIdentity(password);
  await user.getIdToken(true);
  await removeData(user.uid);
  await deleteUser(user);
}
