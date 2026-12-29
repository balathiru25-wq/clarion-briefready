// The only file that starts Firebase. It is loaded on demand, so the client's review page never downloads it.
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore/lite";
import { firebaseConfig, localEmulators } from "./config";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app); // keeps people signed in between visits by default
export const db = getFirestore(app);

if (localEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
