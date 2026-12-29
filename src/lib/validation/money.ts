// Notices when a choice would bring back something the client ruled out or handles another way. Plain code only, no AI.
import type { Project } from "@/lib/state/project";
import { keyWords } from "./claims";

const MONEY = /\b(?:pay\w*|paid|fees?|checkout|upi|gateway|card|invoice\w*|cash)\b/i;
const ONLINE = /\b(?:online|checkout|upi|gateway|card|app|website|digital\w*|automatic\w*|link)\b/i;
const OFFLINE = /\b(?:offline|cash|in person|at the (?:counter|office|desk)|by hand|no online|outside)\b/i;

const ruledOut = (p: Project) => p.facts.filter((f) => f.status === "confirmed" && (f.nature === "exclusion" || f.nature === "practice" || (MONEY.test(f.text) && OFFLINE.test(f.text))));

/** True when this text offers something that the client's confirmed words leave out. */
export function clashes(p: Project, text: string): boolean {
  const words = new Set(keyWords(text));
  return ruledOut(p).some((f) => {
    const said = `${f.text} ${f.quote ?? ""}`;
    if (MONEY.test(said) && OFFLINE.test(said) && MONEY.test(text) && ONLINE.test(text) && !OFFLINE.test(text)) return true;
    if (f.nature !== "exclusion") return false;
    const left = [...new Set(keyWords(f.text.replace(/\b(?:no|not|without|don[’']?t|never|need|want|any)\b/gi, "")))];
    return left.length > 0 && left.every((w) => words.has(w));
  });
}
