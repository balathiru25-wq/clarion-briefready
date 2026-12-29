import { handleProject } from "@/lib/agent/http";
import { openTopics } from "@/lib/preview/check";
import { runPreview } from "@/lib/preview/run";

export const maxDuration = 60;
export const POST = (request: Request) =>
  handleProject(request, runPreview, (project) => (openTopics(project).length > 0 ? undefined : "Every decision is settled, so there is nothing left to mock."));
