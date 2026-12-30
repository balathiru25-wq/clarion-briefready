// How many AI requests each caller may make. Counted per server process, so a restart or a second server starts again from zero.
import type { Caller } from "./identity";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const fromEnv = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

const GUEST_COOKIE = "br_guest";
const GUESTS = "guests";
const hits = new Map<string, number[]>();
let cleaned = 0;

export type LimitResult = { ok: true; cookie?: string } | { ok: false; reason: "minute" | "guest_day" | "guests_day" | "member_day" };

const within = (key: string, span: number, now: number) => (hits.get(key) ?? []).filter((t) => now - t < span).length;

export function takeRequest(request: Request, caller: Caller, now = Date.now()): LimitResult {
  if (now - cleaned > MINUTE) {
    cleaned = now;
    for (const [key, times] of hits) if (now - times[times.length - 1] > DAY) hits.delete(key);
  }
  const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const record = (keys: string[]) => keys.forEach((key) => hits.set(key, [...(hits.get(key) ?? []).filter((t) => now - t < DAY), now]));

  if (caller.kind === "member") {
    const key = `member:${caller.uid}`;
    if (within(key, MINUTE, now) >= 20) return { ok: false, reason: "minute" };
    if (within(key, DAY, now) >= fromEnv("MEMBER_DAILY_AI_REQUESTS", 200)) return { ok: false, reason: "member_day" };
    record([key]);
    return { ok: true };
  }

  // The cookie gives each person on a shared network their own allowance. The address stops someone who keeps clearing it.
  const known = request.headers.get("cookie")?.match(/(?:^|;\s*)br_guest=([0-9a-f-]{36})(?:;|$)/)?.[1];
  const id = known ?? crypto.randomUUID();
  const [person, network] = [`guest:${id}`, `address:${address}`];
  const daily = fromEnv("GUEST_DAILY_AI_REQUESTS", 30);
  if (within(person, MINUTE, now) >= 10 || within(network, MINUTE, now) >= 30) return { ok: false, reason: "minute" };
  if (within(person, DAY, now) >= daily || within(network, DAY, now) >= daily * 5) return { ok: false, reason: "guest_day" };
  // All guests together, so changing addresses cannot use up the Gemini allowance that members share.
  if (within(GUESTS, DAY, now) >= fromEnv("GUEST_TOTAL_DAILY_AI_REQUESTS", 500)) return { ok: false, reason: "guests_day" };
  record([person, network, GUESTS]);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return { ok: true, ...(known ? {} : { cookie: `${GUEST_COOKIE}=${id}; Path=/api; Max-Age=86400; HttpOnly; SameSite=Lax${secure}` }) };
}
