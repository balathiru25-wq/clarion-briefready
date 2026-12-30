// Whether this browser has been used before. Only looked at, never changed, so the front page stays light and starts nothing.
import { GUEST_KEY, SESSION_HINT } from "./keys";

export function returning(): "new" | "guest" | "member" {
  try {
    if (localStorage.getItem(SESSION_HINT)) return "member";
    const saved = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "null") as { projects?: unknown[] } | null;
    return saved?.projects?.length ? "guest" : "new";
  } catch {
    return "new";
  }
}
