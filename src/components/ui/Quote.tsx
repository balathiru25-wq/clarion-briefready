import { Fragment } from "react";

/** The client's exact words. */
export function Quote({ children }: { children: string }) {
  return <q className="font-serif text-[15px] text-muted [overflow-wrap:anywhere]">{children}</q>;
}

/** Marks a quote inside a message, ignoring differences in spacing, case and punctuation. */
export function Highlighted({ text, quote }: { text: string; quote?: string }) {
  const words = quote?.match(/[\p{L}\p{M}\p{N}]+/gu);
  if (!words) return text;
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${words.join("[^\\p{L}\\p{M}\\p{N}]+")}(?![\\p{L}\\p{N}])`, "iu").exec(text);
  if (!match) return text;
  return (
    <Fragment>
      {text.slice(0, match.index)}
      <mark key={match[0]} className="found rounded-sm bg-accent/20 text-ink underline decoration-accent decoration-2 underline-offset-4">{match[0]}</mark>
      {text.slice(match.index + match[0].length)}
    </Fragment>
  );
}
