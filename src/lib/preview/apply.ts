import type { Flaw, Project } from "@/lib/state/project";
import { grounded } from "./basis";
import type { PreviewOutput } from "./contract";
import { Layout, relink } from "./layout";

export const isSettled = (p: Pick<Project, "facts">, flaw: Flaw) => p.facts.some((f) => f.topic === flaw.topic && f.status === "confirmed");
/** The flaws the client will see. */
export const liveFlaws = (p: Project) => p.preview?.flaws.filter((f) => f.on && !isSettled(p, f)).map((f) => grounded(p, f)) ?? [];

export function applyPreview(project: Project, output: PreviewOutput, { newId, now }: { newId: () => string; now: string }): Project {
  const flaws = output.flaws.map((f) => ({ ...f, id: newId(), on: true }));
  // Until now the layout named its decisions by topic. From here on it uses the ids that corrections are kept under.
  const read = Layout.safeParse(output.layout);
  const layout = read.success ? relink(read.data, (topic) => flaws.find((f) => f.topic === topic)?.id) : undefined;
  return { ...project, preview: { surface: output.surface, flaws, revision: project.revision, at: now, ...(layout ? { layout } : {}) }, updatedAt: now };
}
