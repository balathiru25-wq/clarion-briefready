const DAY = 24 * 60 * 60_000;

/** "5 minutes ago", "yesterday", or a date once it is older than a week. */
export function ago(iso: string, now = Date.now()): string {
  const past = now - Date.parse(iso);
  if (!Number.isFinite(past)) return "";
  const say = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (past < 60_000) return "just now";
  if (past < 60 * 60_000) return say.format(-Math.floor(past / 60_000), "minute");
  if (past < DAY) return say.format(-Math.floor(past / (60 * 60_000)), "hour");
  if (past < 7 * DAY) return say.format(-Math.floor(past / DAY), "day");
  return new Date(iso).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
}

export const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
