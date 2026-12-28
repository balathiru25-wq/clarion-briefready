import { describe, expect, it } from "vitest";
import { enforceQuotes, quoteExists } from "@/backend/validation/quotes";
import type { Requirement } from "@/shared/project";

const msg = "Build a modern bakery website quickly, with a menu and ordering.";
const point = (over: Partial<Requirement>): Requirement => ({
  id: "1", topic: "payment", text: "Online payments", status: "confirmed", addedAfterOriginal: false, ...over,
});

describe("quote check", () => {
  it("finds real quotes", () => expect(quoteExists(msg, "a menu")).toBe(true));
  it("rejects invented quotes", () => expect(quoteExists(msg, "online payments")).toBe(false));
  it("rejects empty quotes", () => expect(quoteExists(msg, "“”")).toBe(false));
  it("marks a point with an invented quote as missing", () =>
    expect(enforceQuotes(msg, [point({ quote: "online payments", source: "client_message" })])[0].status).toBe("missing"));
  it("does not trust a point that has no source and no quote", () =>
    expect(enforceQuotes(msg, [point({})])[0].status).toBe("missing"));
  it("keeps a choice the client made later", () =>
    expect(enforceQuotes(msg, [point({ source: "client_choice" })])[0].status).toBe("confirmed"));
});
