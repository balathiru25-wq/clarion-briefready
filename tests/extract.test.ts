import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/extract/route";
import { createProject } from "@/backend/extraction/createProject";
import { bakerySample } from "@/shared/sample/bakery";
import { ExtractResponse } from "@/shared/api";

const post = (body: string) => POST(new Request("http://test/api/extract", { method: "POST", body }));

describe("POST /api/extract", () => {
  it("returns the bakery sample, marked as a sample", async () => {
    const response = await post(JSON.stringify({ message: bakerySample.originalMessage }));
    const body = ExtractResponse.parse(await response.json());
    expect(response.status).toBe(200);
    expect(body).toEqual({ project: bakerySample, isSample: true });
  });
  it("says so when no AI is connected, instead of inventing an answer", async () => {
    const response = await post(JSON.stringify({ message: "I need a gym website" }));
    expect(response.status).toBe(503);
  });
  it.each(["not json", "{}", '{"message":"   "}', JSON.stringify({ message: "a".repeat(10_001) })])("refuses bad input %#", async (body) => {
    expect((await post(body)).status).toBe(400);
  });
});

it("does not let an AI confirm something the client never said", async () => {
  const { project } = await createProject("I need a gym website", async () => ({
    isSample: false,
    requirements: [{ id: "1", topic: "payment", text: "Online payment", status: "confirmed", source: "client_choice", addedAfterOriginal: false }],
  }));
  expect(project.requirements[0].status).toBe("missing");
});
