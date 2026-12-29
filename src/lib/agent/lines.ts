// Lines the freelancer wrote in the brief. They are never replaced, so they are marked when the points under them change. Plain code only, no AI.
import { exclusions, factsWith } from "@/lib/export/text";
import type { Brief, BriefItem, Project } from "@/lib/state/project";
import { isNegative } from "@/lib/validation/meaning";
import { clashes } from "@/lib/validation/money";
import { fingerprint } from "./interaction";

const settled = (p: Project) => [...factsWith(p, "confirmed"), ...exclusions(p)];
const points = (p: Project, topics?: string[]) =>
  settled(p).filter((f) => !topics || topics.includes(f.topic)).map((f) => [f.topic, f.text, f.quote]).sort();
const against = (p: Project, text: string) => !isNegative(text) && clashes(p, text);

/** `checked` is true when the freelancer looked at a marked line and kept it. */
const lineCode = (p: Project, i: Pick<BriefItem, "text" | "topics">, checked: boolean) => fingerprint([points(p, i.topics), checked && against(p, i.text)]);
const overviewCode = (p: Project) => fingerprint(points(p));

/** The client's points under this line have changed since the freelancer wrote it, or the line goes against something they ruled out. */
export function needsLook(p: Project, i: BriefItem): boolean {
  if (i.origin !== "freelancer" || !i.text.trim()) return false;
  if (i.about !== undefined) return i.about !== lineCode(p, i, true);
  // Written before these codes existed.
  return against(p, i.text) || (i.topics.length > 0 && points(p, i.topics).length === 0);
}
export const overviewNeedsLook = (p: Project) => Boolean(p.brief?.overviewEdited && p.brief.overview.trim() && p.brief.overviewAbout !== undefined && p.brief.overviewAbout !== overviewCode(p));

/** How many of the freelancer's own lines should be read again. */
export const linesToCheck = (p: Project) => (p.brief ? [...p.brief.deliverables, ...p.brief.acceptance].filter((i) => needsLook(p, i)).length + Number(overviewNeedsLook(p)) : 0);

/** Notes what a line rests on, for every line the freelancer has just written or changed. */
export function noteBasis(p: Project, before: Brief, after: Brief): Brief {
  const old = new Map([...before.deliverables, ...before.acceptance].map((i) => [i.id, i]));
  const note = (items: BriefItem[]) => items.map((i) => (i.origin === "freelancer" && old.get(i.id)?.text !== i.text ? { ...i, about: lineCode(p, i, false) } : i));
  return {
    ...after,
    deliverables: note(after.deliverables),
    acceptance: note(after.acceptance),
    ...(after.overview !== before.overview ? { overviewAbout: overviewCode(p) } : {}),
  };
}

/** The freelancer read a marked line again and it still holds. `id` is null for the overview. */
export function stillRight(p: Project, brief: Brief, id: string | null): Brief {
  if (id === null) return { ...brief, overviewAbout: overviewCode(p) };
  const keep = (items: BriefItem[]) => items.map((i) => (i.id === id ? { ...i, about: lineCode(p, i, true) } : i));
  return { ...brief, deliverables: keep(brief.deliverables), acceptance: keep(brief.acceptance) };
}
