// The agent's decision: look at the project, choose one move, check that it worked, and stop. Plain code only, no AI.
import { planMessage } from "@/lib/plan/flow";
import { toExamine } from "@/lib/investigate/check";
import type { Project } from "@/lib/state/project";
import { mayStartAlone, type AgentAction } from "./authority";
import { briefProblem } from "./propose";
import { nextStep } from "./workspace";

export type Move = "extract" | "compare" | "investigate" | "clarify" | "preview" | "brief" | "wait";

interface Rule {
  action: AgentAction | null;
  does: string; // for the project's history, after "I chose to"
  needs: string;
  stops: string;
  /** The move did what it was for. If not, the agent stops instead of trying again. */
  worked: (p: Project) => boolean;
}

export const MOVES: Record<Move, Rule> = {
  extract: { action: "analyse", does: "read the client's new words", needs: "a client message nobody has read yet", stops: "when every message has been read", worked: (p) => p.pending !== "request" && p.pending !== "reply" },
  compare: { action: "analyse", does: "compare your reading with the client's words", needs: "your own reading", stops: "when the reading has been compared once", worked: (p) => p.pending === null },
  investigate: { action: "investigate", does: "investigate the points that are new", needs: "an open point or a confirmed feature that has not been looked at", stops: "when every point has been looked at once", worked: (p) => fresh(p) === 0 },
  clarify: { action: "draft_message", does: "draft a message to the client", needs: "a decision only the client can make, asked fewer than twice", stops: "when a draft is ready for you to check", worked: (p) => Boolean(p.plan?.draft && planMessage(p).text) },
  preview: { action: "generate_preview", does: "prepare a preview to check for misunderstandings", needs: "a matter of taste, and your approval", stops: "when you decide", worked: (p) => Boolean(p.preview) },
  brief: { action: "draft_brief", does: "write a first draft of the brief", needs: "something to deliver that the client confirmed", stops: "after the first draft", worked: (p) => p.brief?.revision === p.revision && Boolean(p.brief.overview || p.brief.deliverables.length) },
  wait: { action: null, does: "wait", needs: "", stops: "when you or the client do something", worked: () => true },
};

export interface Decision {
  move: Move;
  purpose: string; // one sentence for the freelancer
  waitsFor: "you" | "client" | null;
  alone: boolean; // the agent may do this without being asked, in this mode
}

const fresh = (p: Project) => {
  const { open, features, repeated } = toExamine(p);
  return repeated ? 0 : open.length + features.length;
};

/** More moves than this in a row would mean the agent is going in circles. */
export const MAX_MOVES = 4;

/** The one move that helps most now. It depends only on the project, so another state gives another move. `tried` holds what this run has already done. */
export function decide(p: Project, tried: ReadonlySet<Move> = new Set()): Decision {
  const next = nextStep(p);
  const wait = (purpose = next.reason, waitsFor: Decision["waitsFor"] = next.step === "waiting" ? "client" : next.step === "none" ? "client" : "you"): Decision => ({ move: "wait", purpose, waitsFor, alone: false });
  const choose = (move: Move, purpose: string): Decision => {
    if (tried.has(move)) return wait("I have already done this once, and doing it again would not help.", "you");
    const alone = mayStartAlone(p.agent.mode, MOVES[move].action!);
    return { move, purpose, waitsFor: alone ? null : "you", alone };
  };

  if (p.pending) return p.pending === "interpretation" ? choose("compare", "Your reading has not been compared with the client's words yet.") : choose("extract", "The client wrote something that has not been read yet.");
  // Whatever is waiting for a person comes first, because the answer changes what is worth doing.
  if (["approvals", "waiting", "differences", "message"].includes(next.step)) return wait();
  if (mayStartAlone(p.agent.mode, "investigate") && !tried.has("investigate") && fresh(p) > 0) return choose("investigate", "Some points may already be answered in the client's words, so nobody should be asked yet.");
  if (next.step === "plan") return choose("clarify", next.reason);
  if (next.step === "preview") return choose("preview", next.reason);
  // Only the first draft is written unasked. Later versions wait for the freelancer, who may have edited it.
  if (!p.brief && !briefProblem(p)) return choose("brief", "There is something confirmed to write down, even if other points are still open.");
  return wait();
}

/** One line for the history on what the agent did by itself and why it stopped. */
export const runNote = (moves: Move[], stopped: string) => {
  const did = moves.map((m) => MOVES[m].does);
  return `I chose to ${did.length > 1 ? `${did.slice(0, -1).join(", ")} and ${did.at(-1)}` : did[0]}. I stopped here: ${stopped}`;
};
