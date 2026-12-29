import { handleProject } from "@/lib/agent/http";
import { briefProblem } from "@/lib/agent/propose";
import { runBrief } from "@/lib/agent/run";

export const maxDuration = 60;
export const POST = (request: Request) =>
  handleProject(request, runBrief, (project) => briefProblem(project) ?? undefined);
