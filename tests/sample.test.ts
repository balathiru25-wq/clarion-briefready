import { expect, it } from "vitest";
import { bakerySample } from "@/shared/sample/bakery";
import { ProjectState } from "@/shared/project";
import { enforceQuotes } from "@/backend/validation/quotes";

it("sample matches the shared data format", () => {
  expect(ProjectState.parse(bakerySample)).toEqual(bakerySample);
});
it("every quote in the sample is real", () => {
  expect(enforceQuotes(bakerySample.originalMessage, bakerySample.requirements)).toEqual(bakerySample.requirements);
});
