// One agent step: read the evidence, let the model decide, check the answer, and read again if the model asks to.
import { analysisSchema } from '@/shared/analysis';
import { applyAnalysis } from '@/shared/checkAnalysis';
import { newId, type AgentEvent, type Project } from '@/shared/project';
import type { AskModel } from './gemini';
import { buildPrompt, SYSTEM } from './prompt';
import { redactPii } from './redact';

const STEP_BUDGET_MS = 80_000;

export async function runStep(project: Project, event: AgentEvent, ask: AskModel) {
  const deadline = Date.now() + STEP_BUDGET_MS;
  let answer = await ask(SYSTEM, buildPrompt(project, event), analysisSchema, deadline);
  let calls = 1;
  let { input, output } = answer.tokens;
  let current = project;

  if (answer.data.next.action === 'review_evidence') {
    const { requirementIds, reason } = answer.data.next;
    const names = requirementIds.map((id) => answer.data.requirements.find((r) => r.id === id)?.title ?? id);
    current = { ...project, activity: [...project.activity, { id: newId('act'), at: new Date().toISOString(), kind: 'agent' as const, text: `Read the messages a second time. ${reason}`.slice(0, 800) }] };
    answer = await ask(SYSTEM, buildPrompt(project, event, names.length ? names : ['the whole request']), analysisSchema, deadline);
    calls++;
    input += answer.tokens.input;
    output += answer.tokens.output;
  }

  // The model saw contact details removed, so its quotes are checked against the same text. The originals are put back after.
  const originals = new Map(current.sources.map((s) => [s.id, s]));
  const seen = { ...current, sources: current.sources.map((s) => ({ ...s, text: redactPii(s.text) })) };
  const result = applyAnalysis(seen, answer.data, event, answer.model);
  result.project.sources = result.project.sources.map((s) => originals.get(s.id) ?? s);
  console.info(`[agent] ${event.type} model=${answer.model} calls=${calls} in=${input} out=${output} blocked=${result.blocked.length} next=${result.project.next?.action}`);
  return { project: result.project, calls };
}
