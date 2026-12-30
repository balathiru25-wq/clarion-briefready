import type { Fact } from "@/lib/state/project";
import { isNegative } from "@/lib/validation/meaning";

/** The heading of a proposed change. "Not wanted: No app" would say the opposite, and an open point never reads as settled. */
export const proposalHeading = (f: Pick<Fact, "nature" | "status" | "text">) =>
  f.nature !== "exclusion" || isNegative(f.text) ? f.text : `${f.status === "confirmed" ? "Not wanted" : "Perhaps not wanted"}: ${f.text}`;
