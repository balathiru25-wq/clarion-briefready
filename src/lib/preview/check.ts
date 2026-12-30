// Rules a preview must pass before the freelancer sees it. Plain code only, no AI.
import { evidenceMessages, topicKey } from "@/lib/agent/check";
import { pendingProposals, putOff, type Part, type Project } from "@/lib/state/project";
import { clashes } from "@/lib/validation/money";
import { findSource } from "@/lib/validation/evidence";
import { grounded } from "./basis";
import { checkLayout } from "./compose";
import { LIMITS, type PreviewOutput } from "./contract";

export const openTopics = (p: Project) => {
  const skipped = putOff(p);
  for (const d of p.decisions) if (d.state !== "objected") skipped.add(d.topic);
  for (const x of pendingProposals(p)) skipped.add(x.fact.topic); // answered, and waiting for the freelancer's approval
  return p.facts.filter((f) => (f.status === "unclear" || f.status === "missing") && (f.nature === "requirement" || f.nature === "exclusion") && !skipped.has(f.topic));
};

// The client sees this text, so an invented address that might really exist must not get through.
export const WEB_ADDRESS = /https?:|www\.|[a-z0-9-]\.(?:com|net|org|in|co|io|ru|info|biz|site|shop|xyz|app|dev)\b/i;

/** Working parts that a public page has no place for. */
const APP_ONLY = new Set<Part>(["access", "form", "notice"]);

export function checkPreview(project: Project, raw: PreviewOutput): { output: PreviewOutput; problems: string[] } {
  const problems: string[] = [];
  const open = new Map(openTopics(project).map((f) => [f.topic, f.status]));
  const messages = evidenceMessages(project);
  const showing = project.plan?.items.some((i) => i.route === "show") ?? false;
  const known = new Set([...project.facts, ...project.decisions, ...project.questions].map((x) => x.topic));
  const topics = new Set<string>();
  const parts = new Set<string>();

  // A date or a budget is asked in the message, so it would only distract from taste.
  const offTopic = new Set(project.facts.filter((f) => showing && (f.category === "timeline" || f.category === "budget")).map((f) => f.topic));

  const flaws = raw.flaws.flatMap((given) => {
    const topic = topicKey(given.topic);
    // Words the client really wrote can still be about something else. An invented quote is reported below.
    const f = !given.quote ? given : open.get(topic) === "missing" || findSource(messages, given.quote) ? { ...given, quote: grounded(project, { ...given, topic }).quote } : given;
    if (offTopic.has(topic)) return [];
    const part = raw.surface === "cards" || (raw.surface === "page" && APP_ONLY.has(f.part)) ? ("card" as const) : f.part;
    // What the client ruled out is never offered to them again.
    const options = [...new Set(f.options.filter((o) => o && o.toLowerCase() !== f.bad.toLowerCase() && !clashes(project, `${f.label} ${o}`)))].slice(0, 3);
    // One vague word such as "classy" touches several things, so a taste preview may split it, backed by that word.
    const status = open.get(topic) ?? (showing && topic && !known.has(topic) && f.quote ? "unclear" : undefined);
    const problem = !status
      ? "is not an open topic"
      : topics.has(topic)
        ? "is used twice"
        : clashes(project, `${f.label} ${f.bad}`)
          ? "shows something the client has ruled out"
        : raw.surface === "page" && part !== "card" && parts.has(part)
          ? `uses the part "${part}", which is already taken`
          : !f.quote && status !== "missing"
            ? "needs the client's exact words, because the client did mention it"
            : f.quote && (f.quote.length > LIMITS.quote || !findSource(messages, f.quote))
              ? `needs a quote under ${LIMITS.quote} characters copied exactly from a client message`
              : options.length < 2
                ? "needs at least two different options"
                : [f.label, f.bad, f.ask, f.screen ?? "", ...options].some((t) => WEB_ADDRESS.test(t))
                  ? "contains a web address"
                : !f.label || !f.bad || !f.ask
                  ? "has an empty label, bad text or question"
                  : null;
    if (problem) {
      problems.push(`flaw "${topic}" ${problem}.`);
      return [];
    }
    topics.add(topic);
    parts.add(part);
    return [{ ...f, why: grounded(project, { ...f, topic }).why, topic, part, options, ...(raw.surface === "page" ? { screen: "" } : {}) }];
  });
  // A page with nothing on it to tap is really a set of cards.
  const surface = raw.surface === "app" && flaws.length ? "app" : flaws.some((f) => f.part !== "card") ? "page" : "cards";
  const kept = flaws.slice(0, LIMITS.flaws);
  // Without a usable layout the guesses still count. run.ts asks once more, and sketch.ts stands in after that.
  const layout = surface === "cards" || !raw.layout ? undefined : checkLayout(project, raw.layout, kept);
  return { output: { surface, flaws: kept, ...(layout ? { layout } : {}) }, problems };
}
