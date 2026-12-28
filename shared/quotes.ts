// Finds a quote inside a message, forgiving only differences in case, spacing and quote marks.
export interface Span { start: number; end: number }

function normalise(text: string): { text: string; map: number[] } {
  let out = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let ch = text[i].toLowerCase();
    if (/\s/.test(ch)) {
      if (!out || out.endsWith(' ')) continue;
      ch = ' ';
    }
    if ('‘’`'.includes(ch)) ch = "'";
    if ('“”'.includes(ch)) ch = '"';
    if ('–—'.includes(ch)) ch = '-';
    for (const c of ch) { out += c; map.push(i); }
  }
  return { text: out, map };
}

const isWord = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);

export function findQuote(quote: string | null, text: string): Span | null {
  if (!quote) return null;
  const needle = normalise(quote).text.trim().replace(/^["'.…]+|["'.…,;:!?]+$/g, '').trim();
  if (needle.length < 2) return null;
  const hay = normalise(text);
  for (let at = hay.text.indexOf(needle); at >= 0; at = hay.text.indexOf(needle, at + 1)) {
    const end = at + needle.length;
    // Whole words only, so "art" is never found inside "start".
    if (isWord(needle[0]) && isWord(hay.text[at - 1])) continue;
    if (isWord(needle.at(-1)) && isWord(hay.text[end])) continue;
    return { start: hay.map[at], end: hay.map[end - 1] + 1 };
  }
  return null;
}
