// Firebase refuses confirmation emails that are asked for too close together, and every refused try can make the wait longer.
// So the page waits before it lets anyone ask again. Kept for this tab, so a reload does not forget it.
const KEY = "briefready.resend";
export const AFTER_SENT = 60_000;
export const AFTER_REFUSED = 5 * 60_000; // Firebase does not say how long its block lasts

export function waitBeforeResend(uid: string, ms: number) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ uid, until: Date.now() + ms }));
  } catch {
    // Without storage the button simply stays available.
  }
}

/** Whole seconds until another email may be asked for. */
export function resendIn(uid: string): number {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { uid?: unknown; until?: unknown } | null;
    if (saved?.uid !== uid || typeof saved.until !== "number") return 0;
    return Math.min(Math.max(0, Math.ceil((saved.until - Date.now()) / 1000)), AFTER_REFUSED / 1000);
  } catch {
    return 0;
  }
}
