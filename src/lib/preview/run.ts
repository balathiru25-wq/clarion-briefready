import { askChecked, redactProject, said } from "@/lib/agent/run";
import { clientMessages, type Project } from "@/lib/state/project";
import { checkPreview, openTopics } from "./check";
import { PREVIEW_SCHEMA, PreviewOutput } from "./contract";
import type { Layout } from "./layout";
import { PREVIEW_SYSTEM } from "./prompt";

/** A sketch with so little in it gives the client nothing to try. Smaller models stop early, so they are asked once more. */
export function tooThin(layout: Layout | undefined): string | null {
  if (!layout) return null; // the built-in version takes its place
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

export async function runPreview(input: Project): Promise<{ output: PreviewOutput; dropped: number }> {
  const project = redactProject(input);
  const thin = (out: PreviewOutput) => tooThin(out.layout as Layout | undefined);
  const { output, dropped } = await askChecked({ task: "preview", system: PREVIEW_SYSTEM, jsonSchema: PREVIEW_SCHEMA, schema: PreviewOutput, input: previewContext(project) }, (raw) => {
    const checked = checkPreview(project, raw);
    const small = thin(checked.output);
    return small ? { ...checked, problems: [...checked.problems, small] } : checked;
  }, (out) => out.flaws.length > 1 && !thin(out));
  return { output, dropped: dropped - (thin(output) ? 1 : 0) }; // a small sketch is not a rejected part
}
