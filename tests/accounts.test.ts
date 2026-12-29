import { beforeEach, describe, expect, it, vi } from "vitest";
import { newAgentState } from "@/lib/state/project";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { accountError } from "@/lib/account/errors";
import { describe as describePreferences, planLimits, toPreferences } from "@/lib/account/preferences";
import { EMPTY_PROFILE, Profile } from "@/lib/account/profile";
import { addGuestProjects, EMPTY_COPY, mergeCloud } from "@/lib/cloud/merge";
import type { Cloud, CloudProject } from "@/lib/cloud/types";
import { identify } from "@/lib/server/identity";
import { takeRequest } from "@/lib/server/limits";
import type { Project } from "@/lib/state/project";

const project = (id: string, updatedAt = "2026-12-29T10:00:00Z", title = id): Project => ({
  id, schemaVersion: 1, kind: "", details: [], versions: [], shelf: { pinned: false, archivedAt: null, deletedAt: null }, title, titleEdited: false, messages: [], interpretation: "", facts: [], mismatches: [], questions: [], suggestions: [], next: null, brief: null,
  plan: null, decisions: [], preview: null, agent: newAgentState(), revision: 0, pending: null, createdAt: "2026-12-29T00:00:00Z", updatedAt,
});

describe("moving guest projects", () => {
  it("adds them once, however often it runs", () => {
    const once = addGuestProjects(EMPTY_COPY, [project("a")]);
    const twice = addGuestProjects(once, [project("a")]);
    expect(twice.projects).toHaveLength(1);
    expect(twice.dirty).toEqual(["a"]);
  });
  it("does not save again what an interrupted move already saved", () => {
    const merged = mergeCloud(addGuestProjects(EMPTY_COPY, [project("a")]), [{ project: project("a"), version: 1 }]);
    expect(merged).toMatchObject({ dirty: [], versions: { a: 1 } });
    expect(merged.projects).toHaveLength(1);
  });
  it("keeps unsaved work, takes changes from elsewhere and drops what was deleted elsewhere", () => {
    const local = { projects: [project("mine", undefined, "edited"), project("old"), project("gone")], versions: { mine: 1, old: 1, gone: 1 }, dirty: ["mine"], deleted: ["removed"] };
    const merged = mergeCloud(local, [
      { project: project("mine", undefined, "cloud"), version: 2 },
      { project: project("old", undefined, "newer"), version: 3 },
      { project: project("removed"), version: 1 },
    ]);
    expect(Object.fromEntries(merged.projects.map((p) => [p.id, p.title]))).toEqual({ mine: "edited", old: "newer" });
    expect(merged.versions).toEqual({ mine: 1, old: 3 }); // still 1, so saving it notices the conflict
    expect(merged.deleted).toEqual(["removed"]);
  });
});

describe("the project store with an account", () => {
  const GUEST = "briefready.projects.v1";
  let kept: Map<string, string>;
  const fakeCloud = (over: Partial<Cloud> = {}) => {
    const saved = new Map<string, CloudProject>();
    const cloud: Cloud = {
      list: async () => [...saved.values()],
      save: async (p, base) => {
        const now = saved.get(p.id);
        if (now && now.version !== base) return { status: "conflict", current: now };
        saved.set(p.id, { project: p, version: base + 1 });
        return { status: "saved", version: base + 1 };
      },
      remove: async (id) => void saved.delete(id),
      token: async () => "t",
      ...over,
    };
    return { cloud, saved };
  };
  const guestIds = () => (JSON.parse(kept.get(GUEST) ?? '{"projects":[]}') as { projects: Project[] }).projects.map((p) => p.id);
  const seen = () => JSON.parse(kept.get("briefready.account.v1.u1") ?? "{}") as { projects: Project[]; dirty: string[] };

  beforeEach(() => {
    vi.resetModules();
    kept = new Map([[GUEST, JSON.stringify({ projects: [project("a"), project("b")], activeId: "a" })]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("document", { addEventListener: () => undefined, visibilityState: "visible" });
    vi.stubGlobal("fetch", async () => Response.json({ aiConfigured: true }));
  });

  it("moves guest projects into the account and then clears the guest copy", async () => {
    const { enterAccount } = await import("@/lib/store/store");
    const { cloud, saved } = fakeCloud();
    await enterAccount("u1", cloud);
    expect([...saved.keys()].sort()).toEqual(["a", "b"]);
    expect(guestIds()).toEqual([]);
  });
  it("keeps the guest copy when the account cannot be reached, and moves it on the next visit", async () => {
    const down = async () => { throw new Error("offline"); };
    const first = await import("@/lib/store/store");
    await first.enterAccount("u1", fakeCloud({ list: down, save: down }).cloud);
    expect(guestIds().sort()).toEqual(["a", "b"]);
    expect(seen().dirty.sort()).toEqual(["a", "b"]);
    vi.resetModules();
    const { cloud, saved } = fakeCloud();
    await (await import("@/lib/store/store")).enterAccount("u1", cloud);
    expect(saved.size).toBe(2);
    expect(guestIds()).toEqual([]);
  });
  it("keeps both versions when another device saved first", async () => {
    const store = await import("@/lib/store/store");
    const { cloud, saved } = fakeCloud();
    await store.enterAccount("u1", cloud);
    saved.set("a", { project: project("a", undefined, "from the phone"), version: 9 });
    store.actions.rename("a", "from the laptop");
    expect(await store.actions.saveNow()).toBe(true);
    expect([...saved.values()].map((c) => c.project.title).sort()).toEqual(["b", "from the laptop (copy)", "from the phone"]);
  });
  it("shows nothing of the account after signing out, and nothing of it to the next person", async () => {
    const store = await import("@/lib/store/store");
    await store.enterAccount("u1", fakeCloud().cloud);
    store.leaveAccount({ forget: true });
    expect([...kept.values()].join()).not.toContain('"id":"a"');
    const other = fakeCloud();
    await store.enterAccount("u2", other.cloud);
    expect(other.saved.size).toBe(0);
  });
  it("opens the latest project when a member signs in on a device that has no copy", async () => {
    kept.clear();
    const { cloud, saved } = fakeCloud();
    saved.set("old", { project: project("old", "2026-12-01T10:00:00Z"), version: 1 });
    saved.set("new", { project: project("new", "2026-12-28T10:00:00Z"), version: 1 });
    await (await import("@/lib/store/store")).enterAccount("u1", cloud);
    expect(JSON.parse(kept.get("briefready.account.v1.u1")!).activeId).toBe("new");
  });
  it("shows a returning member their own copy at once, and saves what they change before the account answers", async () => {
    const first = fakeCloud();
    await (await import("@/lib/store/store")).enterAccount("u1", first.cloud);
    kept.set("briefready.session", "u1");
    vi.resetModules();
    const store = await import("@/lib/store/store");
    let answer = () => {};
    const slow: Cloud = { ...first.cloud, list: () => new Promise((resolve) => (answer = () => resolve([...first.saved.values()]))) };
    const entering = store.enterAccount("u1", slow);
    store.actions.rename("a", "changed early");
    answer();
    await entering;
    expect(first.saved.get("a")).toMatchObject({ version: 2, project: { title: "changed early" } });
    expect(kept.has(GUEST)).toBe(false);
  });
  it.each([["permission-denied", /refused/], ["invalid-argument", /too large/], ["unavailable", /connection is back/]])("explains why saving failed: %s", async (code, words) => {
    const store = await import("@/lib/store/store");
    await store.enterAccount("u1", fakeCloud({ save: async () => { throw { code }; } }).cloud);
    expect(store.currentState()).toMatchObject({ sync: "failed", syncProblem: expect.stringMatching(words) });
    expect(seen().dirty).toHaveLength(2);
    store.leaveAccount({ forget: false });
  });
  it("renews an expired sign-in once, and never repeats a request the AI answered", async () => {
    const store = await import("@/lib/store/store");
    const asked: boolean[] = [];
    await store.enterAccount("u1", fakeCloud({ token: async (fresh = false) => (asked.push(fresh), fresh ? "new" : "old") }).cloud);
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      const token = (init.headers as Record<string, string>).Authorization;
      calls.push(token);
      return token === "Bearer new" ? Response.json({ fine: true }) : Response.json({ error: { code: "signed_out", message: "" } }, { status: 401 });
    });
    const [p] = store.currentState().projects;
    await expect(store.request("brief", p, new AbortController().signal)).resolves.toEqual({ fine: true });
    expect(calls).toEqual(["Bearer old", "Bearer new"]);
    vi.stubGlobal("fetch", async () => (calls.push("x"), Response.json({ error: { code: "busy", message: "Gemini is busy." } }, { status: 503 })));
    await expect(store.request("brief", p, new AbortController().signal)).rejects.toMatchObject({ code: "busy", message: "Gemini is busy." });
    expect(calls).toHaveLength(3);
  });
  it("says when the sign-in itself has ended, and not that the server is down", async () => {
    const store = await import("@/lib/store/store");
    await store.enterAccount("u1", fakeCloud({ token: async () => { throw { code: "auth/user-token-expired" }; } }).cloud);
    await expect(store.request("brief", store.currentState().projects[0], new AbortController().signal)).rejects.toMatchObject({ code: "signed_out" });
  });
  it("tells the box to keep text that was not recorded", async () => {
    const store = await import("@/lib/store/store");
    store.leaveAccount({ forget: false });
    const id = store.actions.createProject("Paint my boat", { mode: "manual" });
    expect(store.actions.addReply(id, "In blue please")).toBe(true);
    expect(store.actions.addReply(id, "In blue please")).toBe(false);
    expect(store.actions.addReply(id, "I approve brief ABCD1234")).toBe(false);
    expect(store.actions.answerQuestion(id, "gone", "", "Blue")).toBe(false);
    expect(store.currentState().projects.find((p) => p.id === id)?.messages).toHaveLength(2);
  });
  it("says so when work is not saved yet", async () => {
    const store = await import("@/lib/store/store");
    await store.enterAccount("u1", fakeCloud({ save: async () => { throw new Error("offline"); } }).cloud);
    expect(await store.actions.saveNow()).toBe(false);
    store.leaveAccount({ forget: false });
    expect(seen().dirty.length).toBe(2);
  });
});

describe("who is calling the server", () => {
  const setup = async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "k", alg: "RS256" }] });
    const token = (claims: Record<string, unknown> = {}, { aud = "p", key = privateKey, exp = "1h" } = {}) =>
      new SignJWT({ email_verified: true, ...claims }).setProtectedHeader({ alg: "RS256", kid: "k" }).setSubject("u1").setIssuedAt().setAudience(aud).setIssuer("https://securetoken.google.com/p").setExpirationTime(exp).sign(key);
    const ask = (t?: string) => identify(new Request("http://x", { headers: t ? { authorization: `Bearer ${t}` } : {} }), "p", keys);
    return { token, ask };
  };
  it("accepts a real token and treats an unverified email as a guest", async () => {
    const { token, ask } = await setup();
    expect(await ask()).toEqual({ kind: "guest" });
    expect(await ask(await token())).toEqual({ kind: "member", uid: "u1" });
    expect(await ask(await token({ email_verified: false }))).toEqual({ kind: "guest" });
  });
  it("rejects forged, expired, unsigned and foreign tokens", async () => {
    const { token, ask } = await setup();
    const forged = await token({}, { key: (await generateKeyPair("RS256")).privateKey });
    const unsigned = `${btoa('{"alg":"none"}')}.${btoa('{"sub":"u1","aud":"p","email_verified":true,"exp":9999999999}')}.`.replaceAll("=", "");
    for (const bad of [forged, unsigned, await token({}, { aud: "other" }), await token({}, { exp: "-1h" }), "rubbish"]) await expect(ask(bad)).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("request limits", () => {
  const from = (address: string, cookie = "") => new Request("http://x", { headers: { "x-forwarded-for": address, ...(cookie ? { cookie } : {}) } });
  const start = Date.now();
  it("stops a guest at the daily limit without stopping others on the same network", () => {
    const first = takeRequest(from("1.1.1.1"), { kind: "guest" }, start);
    const cookie = first.ok ? first.cookie!.split(";")[0] : "";
    let used = 1;
    while (takeRequest(from("1.1.1.1", cookie), { kind: "guest" }, start + used * 61_000).ok) used++;
    expect(used).toBe(30);
    expect(takeRequest(from("1.1.1.1", cookie), { kind: "guest" }, start + 31 * 61_000)).toEqual({ ok: false, reason: "guest_day" });
    expect(takeRequest(from("1.1.1.1"), { kind: "guest" }, start + 31 * 61_000).ok).toBe(true);
    expect(takeRequest(from("1.1.1.1", cookie), { kind: "member", uid: "u1" }, start + 31 * 61_000).ok).toBe(true);
  });
  it("still stops someone who clears the cookie every time", () => {
    let used = 0;
    while (takeRequest(from("2.2.2.2"), { kind: "guest" }, start + used * 10_000).ok) used++;
    expect(used).toBe(150);
  });
});

describe("AI preferences", () => {
  it("adds nothing for guests and empty profiles", () => {
    expect(describePreferences(undefined)).toEqual({});
    expect(describePreferences(toPreferences(EMPTY_PROFILE, []))).toEqual({});
  });
  it("sends what was set, without contact details", () => {
    const prefs = toPreferences({ ...EMPTY_PROFILE, role: "Designer", language: "Tamil" }, [{ id: "1", text: "Call me on 9876543210", source: "written", createdAt: "" }]);
    expect(describePreferences(prefs)).toEqual({ freelancerPreferences: { role: "Designer", languageOfNotesToFreelancer: "Tamil", remembered: ["Call me on [phone]"] } });
  });
  it("turns the two strongest preferences into limits code enforces", () => {
    const ai = { ...EMPTY_PROFILE.ai, autonomy: "ask_more" as const, clarification: "one" as const };
    expect(planLimits(toPreferences({ ...EMPTY_PROFILE, ai }, []))).toEqual({ decisions: 1, questions: 1 });
    expect(planLimits()).toEqual({ decisions: 3, questions: 3 });
  });
  it("reads a damaged profile without failing and drops unsafe links", () => {
    expect(Profile.parse({ name: 5, ai: null, portfolio: [{ title: "x", url: "javascript:alert(1)" }], photo: "https://evil.test/x.png" })).toEqual(EMPTY_PROFILE);
  });
  it("does not say which part of a sign-in was wrong", () => {
    expect(accountError({ code: "auth/user-not-found" })).toBe(accountError({ code: "auth/invalid-credential" }));
    expect(accountError({ code: "auth/popup-closed-by-user" })).toBeNull();
  });
});
