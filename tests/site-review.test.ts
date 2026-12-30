// Findings from the review of the live site: vague words, questions read as deadlines, contact details, titles.
import { describe, expect, it } from "vitest";
import { redactBody } from "@/lib/ai/redact";
import { checkTurn } from "@/lib/agent/check";
import { TurnOutput } from "@/lib/agent/contract";
import { firstWords, plainArticles } from "@/lib/agent/wording";
import { blankProject, type Project } from "@/lib/state/project";
import { vagueParts } from "@/lib/validation/meaning";

const BAKERY = "Hi, I need a modern website for my bakery, quickly if possible. It should have our menu and people should be able to order. Something like the big brands but simple. Can you do it before Pongal?";
const project = (text: string): Project => ({ ...blankProject("p", "2026-12-30T00:00:00Z"), messages: [{ id: "m1", kind: "request", text, at: "2026-12-30T00:00:00Z" }] });
const found = (topic: string, quote: string, over: object = {}) => ({ topic, category: "scope", text: quote, status: "confirmed", quote, why: "", ...over });
const read = (text: string, over: object) => checkTurn(project(text), TurnOutput.parse({ found: [], gaps: [], questions: [], suggestions: [], next: { action: "ask_client", reason: "" }, ...over })).output;

describe("vague words", () => {
  it("finds the ones in the bakery sample", () => {
    const quotes = vagueParts(BAKERY).map((v) => v.quote);
    expect(quotes).toEqual(["a modern website", "quickly if possible", "Something like the big brands but simple"]);
    for (const q of quotes) expect(BAKERY).toContain(q);
  });
  it("leaves plain requests alone", () => {
    for (const s of ["A page with our menu and three photos.", "We like the blue logo.", "Please add a contact form.", "Fast food menu for 3 outlets", "A simple yes or no form is not needed"]) expect(vagueParts(s).filter((v) => v.kind !== "style")).toEqual([]);
    expect(vagueParts("No modern design, please.")).toEqual([]);
  });
  it("keeps them as unclear points with a question each when the AI drops them", () => {
    const out = read(BAKERY, { found: [found("website", "a modern website for my bakery", { text: "A website for the bakery" }), found("menu", "It should have our menu")] });
    const open = out.found.filter((f) => f.status === "unclear");
    expect(open.map((f) => f.quote)).toEqual(expect.arrayContaining(["a modern website", "quickly if possible", "Something like the big brands but simple"]));
    for (const f of open) expect(out.questions.some((q) => q.topic === f.topic), f.topic).toBe(true);
    expect(out.found.find((f) => f.topic === "website")?.status).toBe("confirmed");
  });
  it("does not repeat one the AI already reported", () => {
    const out = read(BAKERY, { found: [found("style", "a modern website", { status: "unclear" }), found("speed", "quickly if possible", { status: "unclear" }), found("reference", "like the big brands but simple", { status: "unclear" })] });
    expect(out.found).toHaveLength(3);
  });
});

describe("a question is not a decision", () => {
  it.each([["Can you do it before Pongal?", "before Pongal", "timeline"], ["Could it be ready by 5 March?", "ready by 5 March", "timeline"], ["Can you do it for ₹20,000?", "₹20,000", "budget"]])("%s", (text, quote, category) => {
    const f = read(`A page for my shop. ${text}`, { found: [found("point", quote, { category })] }).found.find((x) => x.topic === "point")!;
    expect(f.status).toBe("unclear");
    expect(f.why).toContain("asked");
  });
  it("a stated date is still confirmed, and a polite request is still a request", () => {
    expect(read("We need it before Pongal.", { found: [found("point", "before Pongal", { category: "timeline" })] }).found[0].status).toBe("confirmed");
    expect(read("Can you add a menu?", { found: [found("point", "add a menu", { category: "feature" })] }).found[0].status).toBe("confirmed");
  });
});

describe("what the real model left out", () => {
  const text = "A page. No online booking or payments. We have no fixed budget yet.";
  it("a list after “no” rules out every item", () => {
    const out = read(text, { found: [found("booking", "No online booking", { nature: "exclusion" })] }).found.filter((f) => f.nature === "exclusion");
    expect(out.map((f) => [f.text, f.quote])).toEqual([["No online booking", "No online booking"], ["No payments", "No online booking or payments"]]);
    const both = read(text, { found: [found("booking", "No online booking", { nature: "exclusion" }), found("pay", "No online booking or payments", { nature: "exclusion", text: "No payments" })] });
    expect(both.found.filter((f) => f.nature === "exclusion")).toHaveLength(2);
  });
  it("a place is not who it is for", () => {
    const where = (quote: string) => read("A page for families in Chennai.", { found: [found("where", quote, { category: "audience" })] }).found[0].category;
    expect(where("in Chennai")).toBe("scope");
    expect(where("families in Chennai")).toBe("audience");
  });
  it("an unset budget is an open point, not background", () =>
    expect(read(text, { found: [found("budget", "We have no fixed budget yet", { nature: "practice", category: "budget" })] }).found.find((f) => f.category === "budget")).toMatchObject({ topic: "budget", nature: "requirement", status: "unclear" }));
});

describe("private details", () => {
  const text = "Call me on 98765 43210 or mail asha@example.com. I need a gym website by 2027-03-15.";
  it("leave no request body", () => {
    const p = { ...project(text), id: "9876543210", interpretation: "Ring 98765 43210", createdAt: "2026-12-30T00:00:00Z" };
    const body = redactBody({ project: p, question: "Is asha@example.com right?" });
    const sent = JSON.stringify(body);
    expect(sent).not.toMatch(/98765 43210|asha@/);
    expect(body.project.id).toBe("9876543210"); // names of things are not text
    expect(body.project.createdAt).toBe(p.createdAt);
    expect(body.project.messages[0].text).toContain("2027-03-15");
  });
  it("never become the project's name", () => {
    expect(firstWords(text)).toBe("I need a gym website by 2027-03-15.");
    expect(firstWords("98765 43210")).toBe("New request");
    expect(firstWords("Hi, I need a cake")).toBe("Hi, I need a cake");
  });
});

it("fixes “an complex” and leaves the rest", () => {
  expect(plainArticles("Building an complex automated system for an hour, an SEO page and an order")).toBe("Building a complex automated system for an hour, an SEO page and an order");
});
