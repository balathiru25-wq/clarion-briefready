// Reads and writes one account's data. firestore.rules enforces ownership again on Google's side.
import type { User } from "firebase/auth";
import { collection, deleteDoc, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, setDoc, where, writeBatch, type DocumentReference } from "firebase/firestore/lite";
import { db } from "@/lib/firebase/client";
import { Memory, Profile } from "@/lib/account/profile";
import { Project } from "@/lib/state/project";
import type { Cloud, CloudProject } from "./types";

const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value)); // Firestore rejects undefined
const mine = (uid: string) => query(collection(db, "projects"), where("ownerId", "==", uid));

function readProject(data: Record<string, unknown>): CloudProject | null {
  const parsed = Project.safeParse(data.content);
  return parsed.success ? { project: parsed.data, version: Number(data.version) } : null;
}

export const cloudFor = (user: User): Cloud => ({
  async list() {
    const found = await getDocs(mine(user.uid));
    return found.docs.map((d) => readProject(d.data()) ?? { id: d.id, project: null });
  },
  save(project, base) {
    const ref = doc(db, "projects", project.id);
    return runTransaction(db, async (tx) => {
      const now = await tx.get(ref);
      const version = now.exists() ? Number(now.data().version) : 0;
      if (now.exists() && version !== base) {
        const current = readProject(now.data());
        // Saving over something this version cannot read would destroy it.
        if (!current) throw { code: "newer-format" };
        return { status: "conflict" as const, current };
      }
      tx.set(ref, { ownerId: user.uid, memberIds: [user.uid], version: version + 1, content: plain(project), updatedAt: serverTimestamp() });
      return { status: "saved" as const, version: version + 1 };
    });
  },
  remove: (id) => deleteDoc(doc(db, "projects", id)),
  token: (fresh = false) => user.getIdToken(fresh),
});

const memories = (uid: string) => collection(db, "users", uid, "memories");

export async function loadProfile(uid: string): Promise<{ profile: Profile | null; memories: Memory[] }> {
  const [saved, remembered] = await Promise.all([getDoc(doc(db, "users", uid)), getDocs(memories(uid))]);
  return {
    profile: saved.exists() ? Profile.parse(saved.data()) : null,
    memories: remembered.docs
      .flatMap((d) => Memory.safeParse({ ...d.data(), id: d.id }).data ?? [])
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}
export const saveProfile = (uid: string, profile: Profile) => setDoc(doc(db, "users", uid), { ...plain(profile), updatedAt: serverTimestamp() });
export const saveMemory = (uid: string, { id, ...memory }: Memory) => setDoc(doc(memories(uid), id), { ...memory, updatedAt: serverTimestamp() });
export const removeMemory = (uid: string, id: string) => deleteDoc(doc(memories(uid), id));

/** Removes everything the account owns. Throws before the account itself is touched if any part fails. */
export async function removeAllData(uid: string) {
  const [projects, remembered] = await Promise.all([getDocs(mine(uid)), getDocs(memories(uid))]);
  const refs: DocumentReference[] = [...projects.docs, ...remembered.docs].map((d) => d.ref);
  refs.push(doc(db, "users", uid));
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}
