import type { Project } from '@/shared/types';
import { redactPii, wrapClientData } from '@/backend/agent/redact';

export const BRIEF_PROMPT = `Write the final sections of a website project brief from the project state. Use only confirmed requirements. Do not add features, technologies, prices or dates.
overview: two or three plain sentences saying what the site is, who it is for and what visitors can do.
deliverables: concrete things the developer hands over. Each lists the topics it comes from.
acceptance: checks a non-technical client can perform, such as "A customer can add two items to the cart and pay by UPI." Each lists its topics.
Leave deferred and missing items out of all three sections; they appear separately under "To be confirmed".`;

export const BRIEF_SYSTEM_INSTRUCTION = BRIEF_PROMPT;

export function buildBriefPrompt(project: Project): string {
  const payload = {
    title: wrapClientData(redactPii(project.title)),
    siteType: project.siteType,
    requirements: project.requirements
      .filter((r) => r.status === 'confirmed')
      .map((r) => ({
        topic: r.topic,
        title: wrapClientData(redactPii(r.title)),
        value: r.value ? wrapClientData(redactPii(r.value)) : null,
        category: r.category,
        status: r.status,
        scope: r.scope,
      })),
  };

  return [
    'Generate a concise, evidence-grounded brief summary for this project:',
    JSON.stringify(payload),
    '',
    'Return ONLY JSON with keys: overview (2-3 plain sentences), deliverables[{text, topics}], acceptance[{text, topics}].',
  ].join('\n');
}
