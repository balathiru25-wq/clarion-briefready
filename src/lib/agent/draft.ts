// A draft brief that never depends on a second AI call. It is built from confirmed points only, in the client's own words. Plain code only, no AI.
import { clientMessages, type Brief, type BriefItem, type Fact, type Project } from "@/lib/state/project";
import { log, type Stamp } from "./activity";
import { reviewBrief } from "./check";
import { needsLook } from "./lines";
import type { BriefOutput } from "./contract";
import { confirmedRequirements } from "./propose";

/** Replaces AI-written lines and keeps everything the freelancer wrote or edited. */
export function applyBrief(project: Project, output: BriefOutput, { newId, now }: Stamp, withoutAi?: { reason: string }): Project {
  const old = project.brief;
  const merge = (before: BriefItem[], fresh: BriefOutput["deliverables"]): BriefItem[] => [
    ...fresh.map((i) => ({
      ...i,
      id: newId(),
      origin: "evidence" as const,
      done: before.find((b) => b.text === i.text)?.done ?? false,
    })),
    ...before.filter((b) => b.origin === "freelancer"),
  ];
  const brief: Brief = {
    overview: old?.overviewEdited ? old.overview : output.overview,
    overviewEdited: old?.overviewEdited ?? false,
    ...(old?.overviewEdited && old.overviewAbout !== undefined ? { overviewAbout: old.overviewAbout } : {}),
    deliverables: merge(old?.deliverables ?? [], output.deliverables),
    acceptance: merge(old?.acceptance ?? [], output.acceptance),
    revision: project.revision,
    at: now,
    ...(withoutAi ? { by: "evidence" as const, reason: withoutAi.reason } : { by: "ai" as const }),
  };
  return log({ ...project, brief, updatedAt: now }, "agent", withoutAi ? "Put the brief together from the confirmed points, without the AI." : "Wrote the brief from the confirmed points.", { newId, now });
}

const NOT_HANDED_OVER = new Set<Fact["category"]>(["budget", "timeline", "goal", "audience"]);
const sentence = (s: string) => s.replace(/[.\s]+$/, "");

/** Every confirmed thing to deliver appears at least once, also when the AI left it out. */
function complete(p: Project, { overview, deliverables, acceptance }: BriefOutput): BriefOutput {
  const facts = confirmedRequirements(p);
  // A line the freelancer reworded still covers its point, unless that point has changed since.
  const own = (items: BriefItem[] = []) => items.filter((i) => i.origin === "freelancer" && i.text.trim() && !needsLook(p, i));
  const has = (items: { topics: string[] }[], f: Fact) => items.some((i) => i.topics.includes(f.topic));
  const things = facts.filter((f) => !NOT_HANDED_OVER.has(f.category));
  const words = clientMessages(p)[0]?.text.replace(/\s+/g, " ").trim() ?? "";
  return {
    overview:
      overview.trim() ||
      (facts.length ? `The client asked for: ${facts.map((f) => sentence(f.text)).join("; ")}.`.slice(0, 1600) : `Nothing is clearly confirmed yet. The client wrote: “${words.length > 400 ? `${words.slice(0, 400)}…` : words}”`),
    deliverables: [...deliverables, ...things.filter((f) => !has([...deliverables, ...own(p.brief?.deliverables)], f)).map((f) => ({ text: f.text, topics: [f.topic] }))],
    acceptance: [...acceptance, ...things.filter((f) => !has([...acceptance, ...own(p.brief?.acceptance)], f)).map((f) => ({ text: `Check: ${sentence(f.text)}`, topics: [f.topic] }))],
  };
}

const EMPTY: BriefOutput = { overview: "", deliverables: [], acceptance: [] };

/** The first draft, straight after the request was read. The AI's lines are kept only where the confirmed points support them. */
export function firstDraft(p: Project, ai: BriefOutput | undefined, stamp: Stamp): Project {
  const checked = ai ? reviewBrief(p, ai).output : EMPTY;
  const written = Boolean(checked.overview || checked.deliverables.length);
  return applyBrief(p, complete(p, checked), stamp, written ? undefined : { reason: ai ? "Nothing the AI wrote was backed by the client's words." : "" });
}

/** Brings the brief up to date with the approved points. Lines that no longer hold go, new points are added, and what the freelancer wrote stays. */
export function refreshBrief(p: Project, stamp: Stamp, reason = "Updated from the points you approved."): Project {
  const old = p.brief;
  const own = (items: BriefItem[] = []) => items.filter((i) => i.origin === "evidence").map(({ text, topics }) => ({ text, topics }));
  const before: BriefOutput = old ? { overview: old.overviewEdited ? "" : old.overview, deliverables: own(old.deliverables), acceptance: own(old.acceptance) } : EMPTY;
  const kept = reviewBrief(p, before).output;
  // A line about a point that has changed is written again from the new words.
  const holds = (items: BriefOutput["deliverables"], was: BriefOutput["deliverables"]) => items.filter((i) => was.some((w) => w.text === i.text));
  return applyBrief(p, complete(p, { overview: kept.overview, deliverables: holds(kept.deliverables, before.deliverables), acceptance: holds(kept.acceptance, before.acceptance) }), stamp, { reason });
}
