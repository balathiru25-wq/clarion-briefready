// The one place where an AI model plugs in. To connect one, write a function of type
// Extractor and return it from getExtractor(). Nothing else needs to change.
import type { Requirement } from "@/shared/project";
import { sampleExtractor } from "./sampleExtractor";

export type Extraction = { requirements: Requirement[]; isSample: boolean };
export type Extractor = (message: string) => Promise<Extraction>;

/** Thrown when no AI is connected and the message is not the saved sample. */
export class AiNotConnectedError extends Error {}

export function getExtractor(): Extractor {
  return sampleExtractor;
}
