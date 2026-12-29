import { handleProject } from "@/lib/agent/http";
import { canInvestigate } from "@/lib/investigate/check";
import { runInvestigation } from "@/lib/investigate/run";

export const maxDuration = 60;
export const POST = (request: Request) =>
  handleProject(request, runInvestigation, (project) => (canInvestigate(project) ? undefined : "There is nothing to investigate yet."));
