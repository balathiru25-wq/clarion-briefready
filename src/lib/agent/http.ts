// Shared request handling for the AI routes: size limit, sign-in check, request limits, input check and plain-language errors.
import { z } from "zod";
import { Preferences } from "@/lib/account/preferences";
import { AiError, callerSignal, type AiErrorCode } from "@/lib/ai/gemini";
import { isClientMessage, Project, type TurnEvent } from "@/lib/state/project";
import { aiRun, noUsage, usageLine } from "@/lib/ai/usage";
import { identify, IdentityError, type Caller } from "@/lib/server/identity";
import { takeRequest } from "@/lib/server/limits";
import { runTurn } from "./run";

/** What a question to the assistant is about, besides the project itself. */
const Around = z.object({
  history: z.array(z.object({ question: z.string().max(500), answer: z.string().max(1200) })).max(6).catch([]),
  selection: z.string().transform((s) => s.slice(0, 600)).catch(""),
  view: z.string().max(40).catch(""),
});
export type Around = z.infer<typeof Around>;

const MAX_BODY = 400_000;
/** Lowers this request to one Gemini call at most. It can only ever save calls, so anyone may send it. */
const SINGLE_CALL = "x-brief-ready-single-call";

const LIMIT_MESSAGES = {
  minute: ["rate_limited", "Too many requests. Wait a minute and try again."],
  guest_day: ["guest_limit", "You have used today's free guest requests. Sign in to keep going, or come back tomorrow."],
  member_day: ["member_limit", "You have reached today's request limit. Try again tomorrow."],
} as const;

const AI_ERRORS: Record<AiErrorCode, [status: number, message: string]> = {
  missing_key: [503, "The AI is not connected to this site yet. Your text is saved. The owner needs to add GEMINI_API_KEY to the server settings."],
  bad_key: [503, "Gemini rejected the API key. Check GEMINI_API_KEY in the server environment and restart the server."],
  model_missing: [503, "This API key cannot use the chosen Gemini model. Check GEMINI_MODEL and GEMINI_BACKUP_MODEL in the server environment, or remove them to use the defaults, and restart the server."],
  bad_request: [502, "Gemini did not accept this request. If it happens again, check GEMINI_MODEL in the server environment."],
  rate_limit: [503, "Too many Gemini requests in one minute for this API key. Wait a minute and try again."],
  busy: [503, "Gemini is busy. Wait a minute and try again."],
  daily_limit: [503, "Today's Gemini allowance for this API key is used up. Try again tomorrow, or raise the limit in Google AI Studio."],
  timeout: [504, "Gemini took too long to answer. Try again."],
  bad_output: [502, "Gemini returned an answer that could not be read. Try again."],
  unavailable: [502, "Gemini could not be reached. Try again."],
};

const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });

export async function handleProject<T>(
  request: Request,
  run: (project: Project, preferences: Preferences | undefined, question: string, around: Around) => Promise<T>,
  problem: (project: Project, question: string) => string | undefined = () => undefined,
): Promise<Response> {
  const body = await request.text();
  if (body.length > MAX_BODY) return fail(413, "too_large", "This project is too large to process.");
  let caller: Caller;
  try {
    caller = await identify(request);
  } catch (err) {
    if (!(err instanceof IdentityError)) throw err;
    return err.code === "invalid"
      ? fail(401, "signed_out", "Your sign-in has expired. Sign in again.")
      : fail(503, "identity_unavailable", "Your sign-in could not be checked. Try again in a moment.");
  }
  let project: Project;
  let preferences: Preferences | undefined;
  let question = "";
  let around: Around;
  let again = false;
  try {
    const input = z.object({ project: Project, again: z.boolean().catch(false), preferences: Preferences.optional().catch(undefined), question: z.string().catch(""), around: Around.catch({ history: [], selection: "", view: "" }) }).parse(JSON.parse(body));
    project = input.project;
    question = input.question;
    again = input.again;
    around = input.around;
    // Personalised AI belongs to members, whatever the request claims.
    if (caller.kind === "member") preferences = input.preferences;
  } catch {
    return fail(400, "invalid_input", "The project data could not be read.");
  }
  if (!project.messages.some((m) => isClientMessage(m) && m.text.trim())) {
    return fail(400, "invalid_input", "Add the client's request first.");
  }
  const reason = problem(project, question);
  if (reason) return fail(400, "invalid_input", reason);
  const limit = takeRequest(request, caller);
  if (!limit.ok) {
    const [code, message] = LIMIT_MESSAGES[limit.reason];
    return fail(429, code, message);
  }
  const usage = noUsage();
  try {
    return Response.json(await aiRun.run({ usage, again, single: request.headers.get(SINGLE_CALL) === "1" }, () => callerSignal.run(request.signal, () => run(project, preferences, question, around))), limit.cookie ? { headers: { "Set-Cookie": limit.cookie } } : undefined);
  } catch (err) {
    if (err instanceof AiError) return fail(AI_ERRORS[err.code][0], err.code, AI_ERRORS[err.code][1]);
    console.error("[agent] unexpected failure", err instanceof Error ? err.name : "unknown");
    return fail(500, "server_error", "Something went wrong. Try again.");
  } finally {
    if (usage.calls + usage.reused) console.info(usageLine(new URL(request.url).pathname.split("/").at(-1)!, usage));
  }
}

export const turnRoute = (event: TurnEvent) => (request: Request) =>
  handleProject(request, (project, preferences) => runTurn(project, event, preferences));
