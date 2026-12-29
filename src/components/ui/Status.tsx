import { Ban, CircleCheck, CircleDashed, CircleHelp, CircleUserRound, Clock, Sparkles } from "lucide-react";

// Colour is never the only sign: every state has its own icon and its own word.
const STATUS = {
  confirmed: { label: "Confirmed", icon: CircleCheck, tone: "text-good" },
  unclear: { label: "Unclear", icon: CircleHelp, tone: "text-warn" },
  missing: { label: "Missing", icon: CircleDashed, tone: "text-bad" },
  excluded: { label: "Excluded", icon: Ban, tone: "text-muted" },
  unapproved: { label: "Not approved", icon: Clock, tone: "text-accent-ink" },
  yours: { label: "Your view", icon: CircleUserRound, tone: "text-ink" },
  idea: { label: "AI idea", icon: Sparkles, tone: "text-accent-ink" },
} as const;
export type StatusId = keyof typeof STATUS;

export function Status({ is, children }: { is: StatusId; children?: string }) {
  const { label, icon: Icon, tone } = STATUS[is];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${tone}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden /> {children ?? label}
    </span>
  );
}
