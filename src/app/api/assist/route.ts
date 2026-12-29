import { handleProject } from "@/lib/agent/http";
import { MAX_QUESTION, runAssist } from "@/lib/assist/run";

export const maxDuration = 60;
export const POST = (request: Request) =>
  handleProject(
    request,
    (project, preferences, question, around) => runAssist(project, question, preferences, around),
    (project, question) => (!question.trim() ? "Write a question first." : question.length > MAX_QUESTION ? "That question is too long." : project.revision === 0 ? "Analyse the request first." : undefined),
  );
