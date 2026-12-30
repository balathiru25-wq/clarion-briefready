import { Fragment } from "react";

/** The client's exact words, highlighted. A wavy line marks the ones that can mean two things, and `plain` is for whole messages. */
export function Quote({ children, vague, plain }: { children: string; vague?: boolean; plain?: boolean }) {
  return <q className={`font-serif text-[15px] [overflow-wrap:anywhere] ${plain ? "" : vague ? "wavy text-ink" : "marked"}`}>{children}</q>;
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
      <mark key={match[0]} className="found marked">{match[0]}</mark>
      {text.slice(match.index + match[0].length)}
    </Fragment>
  );
}
