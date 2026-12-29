// What a freelancer can tell Brief Ready about themselves. Everything except the name is optional.
import { z } from "zod";

const text = (max: number) => z.string().max(max).catch("");
const list = z.array(z.string().min(1).max(60)).max(20).catch([]);

export const TONES = { friendly: "Friendly", formal: "Formal", direct: "Short and direct" } as const;
export const CLARIFICATION = { one: "One question at a time", two: "Up to two questions" } as const;
export const AUTONOMY = { ask_more: "Check with the client more", balanced: "Balanced", decide_more: "Decide more for the client" } as const;
const choice = <T extends string>(options: Record<T, string>) => z.enum(["", ...Object.keys(options)] as ["", ...T[]]).catch("" as never);

export const AiPreferences = z.object({
  tone: choice(TONES),
  language: text(40),
  design: text(300),
  clarification: choice(CLARIFICATION),
  autonomy: choice(AUTONOMY),
});
export type AiPreferences = z.infer<typeof AiPreferences>;

export const isWebAddress = (url: string) => {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

export const Profile = z.object({
  name: text(80),
  role: text(80),
  language: text(40),
  photo: z.string().max(60_000).startsWith("data:image/").or(z.literal("")).catch(""), // a small uploaded picture
  expertise: text(300),
  services: list,
  stack: list,
  portfolio: z.array(z.object({ title: z.string().max(80), url: z.string().max(300).refine(isWebAddress) })).max(20).catch([]),
  ai: AiPreferences.catch({ tone: "", language: "", design: "", clarification: "", autonomy: "" }),
  declined: list, // prompts the freelancer said no to, so they are not shown again
  onboarded: z.boolean().catch(false),
});
export type Profile = z.infer<typeof Profile>;
export const EMPTY_PROFILE: Profile = Profile.parse({});

export const MAX_MEMORIES = 30;
export const MAX_MEMORY_LENGTH = 200;
export const Memory = z.object({
  id: z.string(),
  text: z.string().min(1).max(MAX_MEMORY_LENGTH),
  source: z.enum(["written", "suggested"]),
  createdAt: z.string().catch(""),
});
export type Memory = z.infer<typeof Memory>;
