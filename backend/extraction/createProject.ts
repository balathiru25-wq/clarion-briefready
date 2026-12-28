import { ProjectState } from "@/shared/project";
import type { ExtractResponse } from "@/shared/api";
import { enforceQuotes } from "@/backend/validation/quotes";
import { getExtractor, type Extractor } from "./extractor";

/** Client message in, checked project out. Every AI answer must pass through here. */
export async function createProject(message: string, extract: Extractor = getExtractor()): Promise<ExtractResponse> {
  const { requirements, isSample } = await extract(message);
  // The message is the only source at this stage, whatever the AI claims.
  const fromMessage = requirements.map((r) => ({ ...r, source: r.quote ? ("client_message" as const) : undefined }));
  const project = ProjectState.parse({
    version: 1,
    originalMessage: message,
    requirements: enforceQuotes(message, fromMessage),
  });
  return { project, isSample };
}
