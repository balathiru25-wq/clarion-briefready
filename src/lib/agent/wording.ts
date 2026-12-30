import { redactPii } from "@/lib/ai/redact";
import type { Fact } from "@/lib/state/project";
import { isNegative } from "@/lib/validation/meaning";

/** The heading of a proposed change. "Not wanted: No app" would say the opposite, and an open point never reads as settled. */
export const proposalHeading = (f: Pick<Fact, "nature" | "status" | "text">) =>
  f.nature !== "exclusion" || isNegative(f.text) ? f.text : `${f.status === "confirmed" ? "Not wanted" : "Perhaps not wanted"}: ${f.text}`;

/** A first name for a project, before the AI has read it. Contact details never become a name. */
export const firstWords = (text: string) => {
  const parts = redactPii(text).split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => !/\[(?:phone|email)\]/.test(s));
  const line = parts.find((s) => s.split(" ").length > 2) ?? parts.find((s) => /\p{L}/u.test(s)) ?? "New request";
  return line.length <= 48 ? line : `${line.slice(0, 48).replace(/\s+\S*$/, "")}…`;
};

/** "An complex system" is a slip in the AI's own sentences. */
export const plainArticles = (s: string) => s.replace(/\b([Aa])n (?=[b-df-gj-np-tv-z][a-z])/g, "$1 ");
/** Corrects the AI's own sentences and leaves the client's words, names and wording of points as they are. */
export function tidy<T>(value: T, key = ""): T {
  if (typeof value === "string") return (/quote|theirs|^(?:text|value|topic|id)$/i.test(key) ? value : plainArticles(value)) as T;
  if (Array.isArray(value)) return value.map((v) => tidy(v, key)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, tidy(v, k)])) as T;
  return value;
}
