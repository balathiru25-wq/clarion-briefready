// DRAFT shared project state. The team reviews this in the first meeting (docs/OPEN_QUESTIONS.md).
// Change this file only with the whole team's agreement (see CONTRIBUTING.md).
import { z } from "zod";

export const RequirementStatus = z.enum([
  "confirmed", // backed by the client's own words or an explicit choice
  "unclear", // the client used a word that needs a meaning ("modern", "quickly")
  "missing", // never mentioned: shown as "To be confirmed"
  "suggested", // an AI idea the client has not accepted yet
  "deferred", // the client chose to decide later
]);
export type RequirementStatus = z.infer<typeof RequirementStatus>;

export const RequirementSource = z.enum([
  "client_message", // quoted from the pasted request
  "client_choice", // picked by the client on the preview page
  "ai_suggestion_accepted", // "Suggested by AI, accepted by client"
]);

export const Requirement = z.object({
  id: z.string(),
  topic: z.string(), // e.g. "ordering_method", "payment", "fulfilment"
  text: z.string(), // e.g. "Customers order through an online cart"
  status: RequirementStatus,
  quote: z.string().optional(), // exact words from the client message
  source: RequirementSource.optional(),
  addedAfterOriginal: z.boolean().default(false), // scope tracking
});
export type Requirement = z.infer<typeof Requirement>;

export const ProjectState = z.object({
  version: z.literal(1),
  originalMessage: z.string(),
  requirements: z.array(Requirement),
  rejectedSuggestions: z.array(z.string()).default([]), // topics never to suggest again
  rejectionsInARow: z.number().int().default(0),
  approvedByFreelancer: z.boolean().default(false),
});
export type ProjectState = z.infer<typeof ProjectState>;
