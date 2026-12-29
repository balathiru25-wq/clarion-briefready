// Splits a pasted chat into who said what, so only the client's lines are used as evidence. Plain code only, no AI.
import { readEmail } from "./email";

const STAMPED = /^\s*\[?\d{1,4}[/.-]\d{1,2}[^\]\n]*?(?:\]|\s-)\s*([^:\n]{1,40}):\s*(.*)$/;
const NAMED = /^\s*([\p{L}][\p{L}\p{M}\p{N} .'’_-]{0,24}):\s+(.+)$/u;

export interface Thread {
  speakers: string[];
  lines: { who: string; text: string }[];
}

/** Null unless at least two people each start a line, with one of them speaking twice or the chat carrying times. */
export function readThread(text: string): Thread | null {
  const mail = readEmail(text);
  if (mail) return mail.speakers.length > 1 ? mail : null;
  const rows = text.split(/\r?\n/);
  const stamped = rows.some((r) => STAMPED.test(r));
  const lines: Thread["lines"] = [];
  for (const row of rows) {
    const m = row.match(stamped ? STAMPED : NAMED);
    if (m) lines.push({ who: m[1].trim(), text: m[2].trim() });
    else if (lines.length && row.trim()) lines[lines.length - 1].text += `\n${row.trim()}`;
    else if (row.trim() && !stamped) return null; // ordinary text that happens to contain a colon later on
  }
  const speakers = [...new Set(lines.map((l) => l.who))];
  return speakers.length >= 2 && speakers.length <= 6 && (stamped || lines.length > speakers.length) ? { speakers, lines } : null;
}

export const linesOf = (thread: Thread, who: string) => thread.lines.filter((l) => l.who === who && l.text).map((l) => l.text).join("\n");
