// What the front end sends to the back end, and what comes back.
import { z } from "zod";
import { ProjectState } from "./project";

export const MAX_MESSAGE_LENGTH = 10_000;

export const ExtractRequest = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Paste a client message first.")
    .max(MAX_MESSAGE_LENGTH, `Keep the message under ${MAX_MESSAGE_LENGTH.toLocaleString("en-US")} characters.`),
});

export const ExtractResponse = z.object({
  project: ProjectState,
  isSample: z.boolean(), // true when the answer is saved sample data, not real AI output
});
export type ExtractResponse = z.infer<typeof ExtractResponse>;

export const ApiError = z.object({ error: z.string() });
