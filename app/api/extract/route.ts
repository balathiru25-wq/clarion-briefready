// Thin route: check the input, call the back end, return JSON. Logic belongs in /backend.
import { createProject } from "@/backend/extraction/createProject";
import { AiNotConnectedError } from "@/backend/extraction/extractor";
import { ExtractRequest } from "@/shared/api";

export async function POST(request: Request) {
  const input = ExtractRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    const error = input.error.issues[0]?.path.length ? input.error.issues[0].message : "Send a client message.";
    return Response.json({ error }, { status: 400 });
  }
  try {
    return Response.json(await createProject(input.data.message));
  } catch (error) {
    if (error instanceof AiNotConnectedError) {
      return Response.json({ error: error.message }, { status: 503 });
    }
    console.error("Extraction failed", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "The message could not be read. Please try again." }, { status: 502 });
  }
}
