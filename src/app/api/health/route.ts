import { connection } from "next/server";
import { isAiConfigured } from "@/lib/ai/gemini";
import { checkModels } from "@/lib/ai/models";
import { takeRequest } from "@/lib/server/limits";

/** Tells the page whether a key exists. On your own computer, ?models=1 also asks each model for a small answer, at most once an hour. Never returns the key. */
export async function GET(request: Request) {
  await connection();
  const aiConfigured = isAiConfigured();
  // On the live site anyone could open that address, and each check costs Gemini requests.
  if (!aiConfigured || process.env.NODE_ENV === "production" || new URL(request.url).searchParams.get("models") !== "1") return Response.json({ aiConfigured });
  // It costs Gemini requests, so it counts as one like any other.
  if (!takeRequest(request, { kind: "guest" }).ok) return Response.json({ aiConfigured, error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  const { checkedAt, states } = checkModels();
  const models = await states;
  return Response.json({ aiConfigured, working: models.some((m) => m.ok), models, checkedAt });
}
