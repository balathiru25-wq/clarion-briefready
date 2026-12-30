import { askChecked, redactProject, said } from "@/lib/agent/run";
import { clientMessages, type Project } from "@/lib/state/project";
import { checkPreview, openTopics } from "./check";
import { PREVIEW_SCHEMA, PreviewOutput } from "./contract";
import type { Layout } from "./layout";
import { PREVIEW_SYSTEM } from "./prompt";

/** A sketch with so little in it gives the client nothing to try. Smaller models stop early, so they are asked once more. */
export function tooThin(layout: Layout | undefined, surface: PreviewOutput["surface"] = "page"): string | null {
  // Without a layout our own design is used, which needs no second request.
  if (surface === "cards" || !layout) return null;
  const parts = layout.screens.flatMap((x) => x.sections);
  const kinds = new Set(parts.map((s) => s.kind)).size;
  if (parts.length >= 4 && kinds >= 3) return null;
  return `the layout is too small to try: ${layout.screens.length} screens, ${parts.length} parts and ${kinds} kinds of part. Return 3 or 4 screens with at least 5 parts of 4 different kinds, linked by "goto" from the first choice to a confirm or a result. Keep the flaws as they are.`;
}

/** The freelancer's reading is left out on purpose: the client will see what comes back. */
export function previewContext(p: Project): string {
  const open = openTopics(p);
  const isOpen = new Set(open.map((f) => f.topic));
  return JSON.stringify({
    clientMessages: clientMessages(p).map(said),
    confirmed: p.facts.filter((f) => f.status === "confirmed").map((f) => ({ topic: f.topic, text: f.text, nature: f.nature })),
    kind: p.kind,
    openTopics: open.map(({ topic, status, text, quote, importance }) => ({ topic, status, text, quote, importance })),
    showFirst: p.plan?.items.filter((i) => i.route === "show" && isOpen.has(i.topic)).map((i) => i.topic) ?? [],
    openQuestions: p.questions
      .filter((q) => q.status === "open" && isOpen.has(q.topic))
      .map((q) => ({ topic: q.topic, question: q.question, options: q.options.map((o) => o.label) })),
  });
}

/** Of an answer that was cut off, only the decisions are kept. Half a layout would show half a website, so our own design takes its place. */
export function finishedFlaws(cut: unknown): unknown {
  const { surface, flaws } = (cut ?? {}) as { surface?: unknown; flaws?: unknown };
  return surface && Array.isArray(flaws) && flaws.length > 0 ? { surface, flaws } : undefined;
}

export async function runPreview(input: Project): Promise<{ output: PreviewOutput; dropped: number }> {
  const project = redactProject(input);
  const thin = (out: PreviewOutput) => tooThin(out.layout as Layout | undefined, out.flaws.length ? out.surface : "cards");
  const { output, dropped } = await askChecked({ task: "preview", system: PREVIEW_SYSTEM, jsonSchema: PREVIEW_SCHEMA, schema: PreviewOutput, input: previewContext(project), salvage: finishedFlaws }, (raw) => {
    const checked = checkPreview(project, raw);
    const small = thin(checked.output);
    return small ? { ...checked, problems: [...checked.problems, small] } : checked;
  }, (out) => out.flaws.length > 1 && !thin(out));
  const small = thin(output); // not a rejected part, and our own design has more to show
  return { output: small ? { ...output, layout: undefined } : output, dropped: dropped - (small ? 1 : 0) };
}
