// Stand-in until an AI model is chosen. It answers only the bakery sample,
// so nobody mistakes saved data for a real reading of their own message.
import { bakerySample } from "@/shared/sample/bakery";
import { AiNotConnectedError, type Extractor } from "./extractor";

export const sampleExtractor: Extractor = async (message) => {
  if (message.trim() !== bakerySample.originalMessage) {
    throw new AiNotConnectedError("No AI model is connected yet. Use the bakery sample for now.");
  }
  return { requirements: bakerySample.requirements, isSample: true };
};
