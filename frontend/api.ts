// Every call from the screens to the back end goes through this file.
import { ApiError, ExtractResponse } from "@/shared/api";

export async function extractProject(message: string): Promise<ExtractResponse> {
  const response = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  }).catch(() => {
    throw new Error("Could not reach the server. Check your connection and try again.");
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = ApiError.safeParse(body);
    throw new Error(parsed.success ? parsed.data.error : "Something went wrong. Please try again.");
  }
  const result = ExtractResponse.safeParse(body);
  if (!result.success) throw new Error("The server sent an unexpected answer. Please try again.");
  return result.data;
}
