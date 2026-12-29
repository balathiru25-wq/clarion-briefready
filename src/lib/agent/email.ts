// Reads a pasted email or an .eml file, and splits a chain into who wrote what. Plain code only, no AI.
import type { Thread } from "./thread";

const HEADER = /^\s*\**(from|to|cc|bcc|subject|date|sent|reply-to)\**:\**\s*(.*)$/i;
const WROTE = /^\s*on\b.{6,200}\bwrote:\s*$/i;
const DIVIDER = /^[\s>]*[-_]{2,}\s*(?:original message|forwarded message|forwarded by .*)\s*[-_]*\s*$|^\s*begin forwarded message:\s*$/i;
const NEWEST = "Newest message";

/** "Ravi Kumar <ravi@example.com>" becomes "Ravi Kumar". */
const nameOf = (s: string) => {
  const name = s.replace(/<[^>]*>|\[mailto:[^\]]*\]/gi, "").replace(/["*]/g, "").trim();
  return (/[^@\s]/.test(name) && !name.includes("@") ? name : (s.match(/([\w.+-]+)@/)?.[1] ?? name)).slice(0, 40);
};
/** "On Mon, 5 Jan 2026 at 10:12, Ravi Kumar <ravi@example.com> wrote:" */
const writerOf = (line: string) => {
  const before = line.replace(/\s*wrote:\s*$/i, "");
  const time = [...before.matchAll(/\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?,?|\b\d{4},/gi)].at(-1);
  return nameOf(time ? before.slice(time.index + time[0].length).replace(/^[\s,]+/, "") : (before.split(",").at(-1) ?? ""));
};

/** Null when the text does not look like an email. The newest message comes first, as it was pasted. */
export function readEmail(text: string): Thread | null {
  // Mail apps break a long "On … wrote:" line in two.
  const rows = text.replace(/^([ >]*On\b[^\n]{6,160})\n([ >]*[^\n]{0,120}\bwrote:[ ]*)$/gim, "$1 $2").split(/\r?\n/);
  const parts: { who: string; subject: string; rows: string[] }[] = [];
  let part = { who: "", subject: "", rows: [] as string[] };
  const finish = () => {
    if (part.who || part.rows.some((r) => r.trim())) parts.push(part);
    part = { who: "", subject: "", rows: [] };
  };
  let found = false;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i].replace(/^(?:\s*>)+ ?/, "");
    if (DIVIDER.test(rows[i])) {
      finish();
      found = true;
      continue;
    }
    if (WROTE.test(row)) {
      finish();
      part.who = writerOf(row);
      found = true;
      continue;
    }
    // One "Subject:" in ordinary writing is not a header. Two different ones in a row are.
    const block: Record<string, string> = {};
    let end = i;
    for (; end < rows.length; end++) {
      const m = rows[end].replace(/^(?:\s*>)+ ?/, "").match(HEADER);
      if (!m) break;
      block[m[1].toLowerCase()] = m[2].trim();
    }
    if (block.from !== undefined && end - i >= 2) {
      if (part.rows.some((r) => r.trim())) finish();
      part.who = nameOf(block.from) || part.who;
      part.subject = block.subject ?? "";
      found = true;
      i = end - 1;
      continue;
    }
    part.rows.push(row);
  }
  finish();
  if (!found) return null;
  const lines = parts
    .map((p) => {
      const body = p.rows.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      // "Re:" repeats somebody else's subject, so only a first subject counts as this writer's words.
      const subject = p.subject && !/^\s*(?:re|fwd?|aw)\s*:/i.test(p.subject) ? p.subject : "";
      return { who: p.who || NEWEST, text: [subject, body].filter(Boolean).join("\n\n") };
    })
    .filter((l) => l.text);
  return lines.length ? { speakers: [...new Set(lines.map((l) => l.who))], lines } : null;
}

// ---- .eml files ----

const decodeBytes = (bytes: number[], charset: string) => {
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder().decode(new Uint8Array(bytes));
  }
};
const base64 = (s: string) => [...atob(s.replace(/[^A-Za-z0-9+/=]/g, ""))].map((c) => c.charCodeAt(0));
const quoted = (s: string, charset: string) =>
  s.replace(/=\r?\n/g, "").replace(/(?:=[0-9A-F]{2})+/gi, (run) => decodeBytes(run.slice(1).split("=").map((h) => parseInt(h, 16)), charset));
const words = (s: string) =>
  s.replace(/\?=\s+=\?/g, "?==?").replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, charset: string, how: string, body: string) => (how.toLowerCase() === "b" ? decodeBytes(base64(body), charset) : quoted(body.replace(/_/g, " "), charset)));

function open(raw: string): { headers: Record<string, string>; body: string } {
  const cut = raw.search(/\r?\n\r?\n/);
  const headers: Record<string, string> = {};
  for (const line of raw.slice(0, cut < 0 ? raw.length : cut).replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const at = line.indexOf(":");
    if (at > 0) headers[line.slice(0, at).trim().toLowerCase()] ??= line.slice(at + 1).trim();
  }
  return { headers, body: cut < 0 ? "" : raw.slice(cut).replace(/^\r?\n\r?\n/, "") };
}

function textIn(raw: string, wanted: string, depth = 0): string {
  const { headers, body } = open(raw);
  const type = headers["content-type"] ?? "text/plain";
  const boundary = type.match(/boundary="?([^";]+)"?/i)?.[1];
  if (boundary && depth < 5) {
    for (const piece of body.split(`--${boundary}`).slice(1, -1)) {
      const text = textIn(piece.replace(/^\r?\n/, ""), wanted, depth + 1);
      if (text.trim()) return text;
    }
    return "";
  }
  if (!type.toLowerCase().startsWith(wanted) || /attachment/i.test(headers["content-disposition"] ?? "")) return "";
  const charset = type.match(/charset="?([^";\s]+)"?/i)?.[1] ?? "utf-8";
  const how = (headers["content-transfer-encoding"] ?? "").toLowerCase();
  return how === "base64" ? decodeBytes(base64(body), charset) : how === "quoted-printable" ? quoted(body, charset) : body;
}
const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const fromHtml = (html: string) =>
  html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (all, name: string) => ENTITIES[name] ?? all);

/** The readable part of an .eml file, with who sent it. Attachments are left out. */
export function fromEml(raw: string): string {
  const { headers } = open(raw);
  const body = textIn(raw, "text/plain") || fromHtml(textIn(raw, "text/html"));
  const top = (["from", "date", "subject"] as const).filter((h) => headers[h]).map((h) => `${h[0].toUpperCase()}${h.slice(1)}: ${words(headers[h])}`);
  return `${top.join("\n")}\n\n${body.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()}`.trim();
}
