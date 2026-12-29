// Runs one AI turn on the server: build context, ask Gemini, check the answer, ask once more if a quote was wrong.
import { describe, PREFERENCE_RULES, type Preferences } from "@/lib/account/preferences";
import { AiError, TURN_BUDGET_MS, type JsonRequest } from "@/lib/ai/gemini";
import { askOnce } from "@/lib/ai/reuse";
import { redactPii } from "@/lib/ai/redact";
import { lastSent } from "@/lib/plan/reply";
import { clientMessages, pendingProposals, putOff, type Message, type Project, type TurnEvent } from "@/lib/state/project";
import { checkTurn, reviewBrief } from "./check";
import { BRIEF_SCHEMA, BriefOutput, REQUEST_SCHEMA, TURN_SCHEMA, TurnOutput } from "./contract";
import { BRIEF_SYSTEM, DRAFT_NOTE, EVENT_NOTES, TURN_SYSTEM } from "./prompts";
import { confirmedRequirements } from "./propose";

/** Quotes are checked against the same redacted text the AI saw. */
export const redactProject = (p: Project): Project => ({
  ...p,
  interpretation: redactPii(p.interpretation),
  details: p.details.map((d) => ({ ...d, value: redactPii(d.value) })),
  messages: p.messages.map((m) => ({ ...m, text: redactPii(m.text), ...(m.thread ? { thread: redactPii(m.thread) } : {}) })),
});

/** One client message for a prompt. Notes say who really wrote them. */
export const said = (m: Message) => ({ ...(m.notes ? { writtenBy: "the freelancer, from what the client told them" } : {}), ...(m.context ? { question: m.context } : {}), text: m.text });

export function turnContext(p: Project, event: TurnEvent, preferences?: Preferences): string {
  const sent = lastSent(p);
  return JSON.stringify({
    event: event === "request" && p.interpretation.trim() ? `${EVENT_NOTES.request} ${EVENT_NOTES.interpretation}` : EVENT_NOTES[event],
    ...describe(preferences),
    clientMessages: clientMessages(p)
      .map((m) => ({ kind: m.kind, ...said(m), ...(m.thread ? { conversation: m.thread } : {}) })),
    ...(sent ? { lastMessageToClient: { text: sent.text, questions: sent.sent?.questions.map(({ topic, question }) => ({ topic, question })) } } : {}),
    freelancerDecisions: p.decisions.map(({ topic, text, state }) => ({ topic, text, state })),
    freelancerReading: p.interpretation || null,
    // Lets answers from the "Not That!" page reuse the topic each one was about.
    ...(p.preview ? { reviewPage: p.preview.flaws.map(({ label, topic }) => ({ label, topic })) } : {}),
    facts: p.facts.map(({ topic, status, text, quote, nature }) => ({ topic, status, text, quote, ...(nature === "requirement" ? {} : { nature }) })),
    savedDetails: p.details.filter((d) => d.value).map(({ label, value }) => ({ label, value })),
    waitingForApproval: pendingProposals(p).map(({ fact }) => ({ topic: fact.topic, text: fact.text })),
    turnedDown: p.agent.proposals.filter((x) => x.status === "rejected").map(({ fact }) => ({ topic: fact.topic, quote: fact.quote })),
    openMismatches: p.mismatches.filter((m) => m.status === "open").map(({ kind, topic, freelancerQuote }) => ({ kind, topic, freelancerQuote })),
    dismissedMismatches: p.mismatches.filter((m) => m.status === "dismissed").map((m) => m.topic),
    openQuestions: p.questions.filter((q) => q.status === "open").map(({ topic, question }) => ({ topic, question })),
    closedTopics: [...putOff(p)],
    dismissedSuggestions: p.suggestions.filter((s) => s.status === "dismissed").map((s) => s.text),
  });
}

/** Asks Gemini, checks the answer in code, and asks once more when something was rejected. `usable` says when the rest is good enough to skip that. */
export async function askChecked<Raw, Out>(
  request: Omit<JsonRequest<Raw>, "deadline">,
  check: (raw: Raw) => { output: Out; problems: string[] },
  usable: (output: Out) => boolean = () => false,
): Promise<{ output: Out; dropped: number }> {
  const deadline = Date.now() + TURN_BUDGET_MS;
  const first = await askOnce({ ...request, deadline });
  const checked = check(first);
  if (checked.problems.length === 0 || usable(checked.output)) return { output: checked.output, dropped: checked.problems.length };

  try {
    const retry = await askOnce({
      ...request,
      deadline,
      input: `${request.input}\n\nYour previous answer:\n${JSON.stringify(first)}\n\nCode rejected these parts:\n- ${checked.problems.join("\n- ")}\n\nReturn the complete corrected JSON. Copy quotes exactly, or leave the item out. Add no new facts.`,
    }, 1); // a correction is worth one call, not a second round of attempts
    const rechecked = check(retry);
    if (rechecked.problems.length < checked.problems.length) {
      return { output: rechecked.output, dropped: rechecked.problems.length };
    }
  } catch (err) {
    // The first answer is still valid without its rejected parts.
    if (!(err instanceof AiError)) throw err;
  }
  return { output: checked.output, dropped: checked.problems.length };
}

export function runTurn(input: Project, event: TurnEvent, preferences?: Preferences): Promise<{ output: TurnOutput; dropped: number }> {
  const project = redactProject(input);
  const first = event === "request";
  return askChecked({ system: `${TURN_SYSTEM}${first ? DRAFT_NOTE : ""}\n\n${PREFERENCE_RULES}`, jsonSchema: first ? REQUEST_SCHEMA : TURN_SCHEMA, schema: TurnOutput, input: turnContext(project, event, preferences) }, (raw) => checkTurn(project, raw));
}

export async function runBrief(input: Project): Promise<BriefOutput> {
  const project = redactProject(input);
  const { output } = await askChecked({
    system: BRIEF_SYSTEM,
    jsonSchema: BRIEF_SCHEMA,
    schema: BriefOutput,
    input: JSON.stringify({
      title: redactPii(project.title),
      confirmedFacts: confirmedRequirements(project)
        .map((f) => ({ topic: f.topic, category: f.category, text: redactPii(f.text), quote: redactPii(f.quote ?? "") })),
      notIncluded: project.facts.filter((f) => f.nature === "exclusion").map((f) => redactPii(f.text)),
      stillOpen: project.facts.filter((f) => f.status !== "confirmed").map((f) => f.topic),
    }),
  }, (raw) => reviewBrief(project, raw));
  return output;
}
