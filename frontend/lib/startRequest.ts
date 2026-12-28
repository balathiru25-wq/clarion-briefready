// Carries a request typed on the landing page into the workspace without putting it in the address bar.
const KEY = 'clarion_start_request';
const EXAMPLE = 'example';

export function saveStartRequest(text: string): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ text }));
  } catch {
    // The workspace still opens, just without the text.
  }
}

export function saveStartExample(): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ open: EXAMPLE }));
  } catch {
    // Same as above.
  }
}

export function takeStartRequest(): { text?: string; example?: boolean } | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { text?: unknown; open?: unknown };
    if (value.open === EXAMPLE) return { example: true };
    return typeof value.text === 'string' && value.text ? { text: value.text } : null;
  } catch {
    return null;
  }
}
