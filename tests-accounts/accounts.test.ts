import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createUserWithEmailAndPassword, GoogleAuthProvider, signInWithCredential, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore/lite";
import { changePassword, deleteAccount, signIn } from "@/lib/account/auth";
import { accountError } from "@/lib/account/errors";
import { EMPTY_PROFILE } from "@/lib/account/profile";
import { cloudFor, loadProfile, removeAllData, saveMemory, saveProfile } from "@/lib/cloud/firestore";
import { auth, db } from "@/lib/firebase/client";
import { identify } from "@/lib/server/identity";
import { newAgentState, type Project } from "@/lib/state/project";

const PROJECT = "demo-briefready";
const PASSWORD = "test-only-password";
const run = Date.now();
const mail = (name: string) => `${name}-${run}@example.test`;

const project = (id: string, over: Partial<Project> = {}): Project => ({
  id, schemaVersion: 1, kind: "", details: [], versions: [], shelf: { pinned: false, archivedAt: null, deletedAt: null }, title: "Bakery", titleEdited: false,
  messages: [{ id: "m1", kind: "request", text: "I need a site", context: undefined, at: "2026-12-29T00:00:00Z" }],
  interpretation: "", facts: [], mismatches: [], questions: [], suggestions: [], next: null, brief: null, plan: null, decisions: [], preview: null, agent: newAgentState(),
  revision: 0, pending: null, createdAt: "2026-12-29T00:00:00Z", updatedAt: "2026-12-29T00:00:00Z", ...over,
});

/** Does what opening the link in the email does. */
async function verify(user: User) {
  const reply = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify({ localId: user.uid, emailVerified: true, targetProjectId: PROJECT }),
  });
  expect(reply.ok).toBe(true);
  await user.reload();
  await user.getIdToken(true);
}
async function newMember(name: string) {
  const { user } = await createUserWithEmailAndPassword(auth, mail(name), PASSWORD);
  await verify(user);
  return user;
}
const as = async (name: string) => (await signInWithEmailAndPassword(auth, mail(name), PASSWORD)).user;
const refused = (work: Promise<unknown>) => expect(work).rejects.toMatchObject({ code: "permission-denied" });

const aliceProject = crypto.randomUUID();
let alice = "";
let bob = "";

beforeAll(async () => {
  const a = await newMember("alice");
  alice = a.uid;
  await cloudFor(a).save(project(aliceProject), 0);
  await saveProfile(alice, { ...EMPTY_PROFILE, name: "Alice" });
  await saveMemory(alice, { id: "one", text: "I include one round of changes", source: "written", createdAt: "2026-12-29T00:00:00Z" });
  bob = (await newMember("bob")).uid;
});
afterAll(() => signOut(auth));

describe("another freelancer", () => {
  beforeAll(async () => void (await as("bob")));
  it("cannot read a project by its id", () => refused(getDoc(doc(db, "projects", aliceProject))));
  it("cannot list everyone's projects", () => refused(getDocs(collection(db, "projects"))));
  it("cannot list projects by asking for another owner", () => refused(getDocs(query(collection(db, "projects"), where("ownerId", "==", alice)))));
  it("sees none of them in their own list", async () => expect(await cloudFor(auth.currentUser!).list()).toEqual([]));
  it("cannot change, take over or delete a project", async () => {
    await refused(updateDoc(doc(db, "projects", aliceProject), { version: 2 }));
    await refused(updateDoc(doc(db, "projects", aliceProject), { ownerId: bob, memberIds: [bob], version: 2 }));
    await refused(cloudFor(auth.currentUser!).save(project(aliceProject), 1));
    await refused(deleteDoc(doc(db, "projects", aliceProject)));
  });
  it("cannot read or write a profile or memories", async () => {
    await refused(getDoc(doc(db, "users", alice)));
    await refused(getDocs(collection(db, "users", alice, "memories")));
    await refused(getDocs(collectionGroup(db, "memories")));
    await refused(saveProfile(alice, EMPTY_PROFILE));
    await refused(saveMemory(alice, { id: "x", text: "planted", source: "written", createdAt: "" }));
  });
  it("cannot create a project that belongs to someone else, or add people to their own", async () => {
    const id = crypto.randomUUID();
    const content = JSON.parse(JSON.stringify(project(id)));
    await refused(setDoc(doc(db, "projects", id), { ownerId: alice, memberIds: [alice], version: 1, content }));
    await refused(setDoc(doc(db, "projects", id), { ownerId: bob, memberIds: [bob, alice], version: 1, content }));
  });
});

describe("someone who tries to get more rights than they have", () => {
  beforeAll(async () => void (await as("bob")));
  const own = async () => {
    const id = crypto.randomUUID();
    await cloudFor(auth.currentUser!).save(project(id), 0);
    return id;
  };
  it("cannot give their project to someone else, or let others in later", async () => {
    const id = await own();
    await refused(updateDoc(doc(db, "projects", id), { ownerId: alice, memberIds: [alice], version: 2 }));
    await refused(updateDoc(doc(db, "projects", id), { memberIds: [bob, alice], version: 2 }));
  });
  it("cannot add fields, skip a version or store another project's content", async () => {
    const id = await own();
    await refused(updateDoc(doc(db, "projects", id), { admin: true, version: 2 }));
    await refused(updateDoc(doc(db, "projects", id), { version: 9 }));
    await refused(updateDoc(doc(db, "projects", id), { "content.id": aliceProject, version: 2 }));
  });
  it("cannot give themselves a role in their profile", () => refused(setDoc(doc(db, "users", bob), { ...EMPTY_PROFILE, admin: true })));
  it("cannot use any other collection", async () => {
    for (const path of ["admin", "config", "links", "shares"]) {
      await refused(getDocs(collection(db, path)));
      await refused(setDoc(doc(db, path, "x"), { a: 1 }));
    }
    await refused(getDocs(collection(db, "users")));
    await refused(getDocs(query(collection(db, "projects"), where("memberIds", "array-contains", alice))));
  });
  it("leaves the victim's project exactly as it was", async () => {
    const user = await as("alice");
    expect((await cloudFor(user).list()).map((c) => [c.project!.id, c.project!.title])).toEqual([[aliceProject, "Bakery"]]);
  });
});

describe("someone without a verified account", () => {
  it("has no access when signed out", async () => {
    await signOut(auth);
    await refused(getDoc(doc(db, "projects", aliceProject)));
    await refused(getDoc(doc(db, "users", alice)));
  });
  it("has no storage before the email is confirmed, and is a guest to the server", async () => {
    const { user } = await createUserWithEmailAndPassword(auth, mail("unverified"), PASSWORD);
    await refused(cloudFor(user).save(project(crypto.randomUUID()), 0));
    await refused(saveProfile(user.uid, EMPTY_PROFILE));
    expect(await identify(new Request("http://x", { headers: { authorization: `Bearer ${await user.getIdToken()}` } }))).toEqual({ kind: "guest" });
  });
});

describe("signing in", () => {
  it("fails the same way for a wrong password and an unknown email", async () => {
    await expect(signIn(mail("alice"), "wrong-password")).rejects.toMatchObject({ code: "auth/invalid-credential" });
    const unknown = await signIn(mail("nobody"), "wrong-password").catch((e) => e.code);
    expect(accountError({ code: unknown })).toBe(accountError({ code: "auth/invalid-credential" }));
  });
});

describe("a Google account", () => {
  it("is a member straight away and can store projects", async () => {
    const token = JSON.stringify({ sub: `g-${run}`, email: mail("google"), email_verified: true, name: "Gita" });
    const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
    expect(user.emailVerified).toBe(true);
    const id = crypto.randomUUID();
    expect(await cloudFor(user).save(project(id), 0)).toEqual({ status: "saved", version: 1 });
    expect((await cloudFor(user).list()).map((c) => c.project!.id)).toEqual([id]);
  });
});

describe("the owner", () => {
  it("finds everything again after signing in", async () => {
    const user = await as("alice");
    expect((await cloudFor(user).list()).map((c) => [c.project!.id, (c as { version: number }).version])).toEqual([[aliceProject, 1]]);
    const saved = await loadProfile(alice);
    expect(saved.profile?.name).toBe("Alice");
    expect(saved.memories.map((m) => m.text)).toEqual(["I include one round of changes"]);
    expect(await identify(new Request("http://x", { headers: { authorization: `Bearer ${await user.getIdToken()}` } }))).toEqual({ kind: "member", uid: alice });
  });
  it("gets details and versions of a project back exactly", async () => {
    const cloud = cloudFor(auth.currentUser!);
    const id = crypto.randomUUID();
    const saved = { interpretation: "", facts: [], decisions: [], questions: [], mismatches: [], details: [], brief: null, revision: 1 };
    const full = project(id, { kind: "Wedding catering", details: [{ id: "d", label: "Guests", value: "200", quote: "200 guests", by: "client", offer: { value: "260", quote: "260 guests" }, refused: "" }], versions: [{ id: "v", n: 1, at: "2026-12-29T00:00:00Z", kind: "first", reason: "First analysis of the request", count: 1, messages: 1, saved }] });
    await cloud.save(full, 0);
    expect((await cloud.list()).find((c) => c.project!.id === id)?.project).toEqual(JSON.parse(JSON.stringify(full)));
    await cloud.remove(id);
  });
  it("is told when another device saved first", async () => {
    const cloud = cloudFor(auth.currentUser!);
    expect(await cloud.save(project(aliceProject, { title: "From the laptop" }), 1)).toEqual({ status: "saved", version: 2 });
    expect(await cloud.save(project(aliceProject, { title: "From the phone" }), 1)).toMatchObject({ status: "conflict", current: { version: 2, project: { title: "From the laptop" } } });
  });
  it("can change the password", async () => {
    await expect(changePassword("wrong", "another-password")).rejects.toMatchObject({ code: "auth/wrong-password" });
    await changePassword(PASSWORD, "another-password");
    await expect(as("alice")).rejects.toBeTruthy();
    await signInWithEmailAndPassword(auth, mail("alice"), "another-password");
  });
  it("can delete the account and everything in it", async () => {
    const seen: string[] = [];
    await deleteAccount("another-password", async (uid) => {
      await removeAllData(uid);
      seen.push(...(await cloudFor(auth.currentUser!).list()).map((c) => c.project!.id));
      expect((await loadProfile(uid)).profile).toBeNull();
      expect((await loadProfile(uid)).memories).toEqual([]);
    });
    expect(seen).toEqual([]);
    expect(auth.currentUser).toBeNull();
    await expect(signInWithEmailAndPassword(auth, mail("alice"), "another-password")).rejects.toBeTruthy();
  });
});
