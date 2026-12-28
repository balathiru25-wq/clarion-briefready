// Reads the sample requests on the landing page with the same steps as a real project.
import { runAgentTurn } from './agent/runTurn';
import { applyClientMessage, createEmptyProject } from '@/shared/engine/reducer';
import type { SampleRead } from '@/shared/types';

export async function readSamples(samples: { label: string; text: string }[]): Promise<SampleRead[]> {
  'use cache';
  return Promise.all(samples.map(async ({ label, text }) => {
    const { project, event } = applyClientMessage(createEmptyProject('sample'), text, 'request.submitted');
    const { proposal } = await runAgentTurn(project.id, project.revision, event, project, { preferBasic: true });
    return {
      label,
      text,
      found: proposal.found.map(({ title, quote, status }) => ({ title, quote, status })),
      missing: proposal.gaps.map((gap) => gap.title),
      question: proposal.card.prompt,
      risk: proposal.card.risk,
    };
  }));
}
