// What the agent may start by itself. Everything else needs the freelancer to press something.
import type { Mode } from "@/lib/state/agent";

export type AgentAction =
  | "analyse"
  | "investigate"
  | "draft_message"
  | "draft_brief"
  | "send_message"
  | "generate_preview"
  | "change_requirement"
  | "accept_scope"
  | "finalise_brief";

const ALONE: Record<Mode, readonly AgentAction[]> = {
  manual: [],
  assisted: ["analyse", "draft_brief"],
  autonomous: ["analyse", "investigate", "draft_message", "draft_brief"],
};

export const mayStartAlone = (mode: Mode, action: AgentAction) => ALONE[mode].includes(action);

export const MODES: Record<Mode, { label: string; does: string }> = {
  manual: { label: "Manual", does: "Reads and investigates only when you press a button." },
  assisted: { label: "Assisted", does: "Reads every new message, writes a first draft of the brief and recommends what to do next." },
  autonomous: { label: "Autonomous", does: "Also investigates open points and drafts the next message. You still approve everything that leaves or changes the project." },
};

/** Words a client should never have to answer a question about. */
export const TECHNICAL = /\b(?:operating systems?|os version|hosting|servers?|databases?|apis?|frameworks?|cms|back-?end|front-?end|ssl|dns|sync(?:ing|hroni[sz]\w*)?|tech stack|browser versions?|file formats?|authentication)\b/i;

const PRICE = /(?:[₹$€£]|\b(?:rs\.?|inr|usd|eur|gbp)\s?)\s?\d|\b\d[\d,.]*\s?(?:rupees|dollars|euros|lakhs?|₹|\$)/i;
const DEADLINE = /\b(?:in|within|by|before|under)\s+(?:the\s+)?(?:next\s+)?(?:\d+|one|two|three|four|five|six|a few)\s+(?:hours?|days?|weeks?|months?)\b|\b(?:ready|done|finished|delivered|live|launched?)\s+(?:by|before|within|on)\b/i;
const PROMISE = /\bguarantee|\bcontract\b|\bagreement\b|\brefund|\bfree of (?:charge|cost)\b/i;
/** A price, a date or a contract term must never be promised in words the agent wrote. */
export const makesCommitment = (text: string) => PRICE.test(text) || DEADLINE.test(text) || PROMISE.test(text);
