// The sentences freelancers really receive: what is vague, what is only asked, and what is said plainly. No AI is called.
import { describe, expect, it } from "vitest";
import yoga from "./fixtures/live-yoga.json";
import { takeTurn } from "@/lib/agent/apply";
import { checkTurn } from "@/lib/agent/check";
import { TurnOutput } from "@/lib/agent/contract";
import { redactPii } from "@/lib/ai/redact";
import { vagueParts } from "@/lib/validation/meaning";
import { blankProject, type Project } from "@/lib/state/project";

const at = "2026-12-30T09:00:00.000Z";
const project = (text: string): Project => ({ ...blankProject("p", at), messages: [{ id: "m1", kind: "request", text, at }], pending: "request" });
/** An answer that claims every quote is confirmed, which is the mistake the checks must catch. */
const claims = (text: string, ...found: { topic: string; category: string; quote: string; text?: string; nature?: string }[]) =>
  checkTurn(project(text), TurnOutput.parse({ title: "", kind: "", details: [], reply: "", found: found.map((f) => ({ text: f.quote, status: "confirmed", why: "", nature: "requirement", relation: "answers", impact: "", ...f })), gaps: [], mismatches: [], matches: [], questions: [], suggestions: [], next: { action: "ask_client", reason: "" } })).output;

describe("vague words", () => {
  for (const [text, word] of [
    ["We need a modern website.", "modern"], ["Keep it simple.", "simple"], ["We want it quickly.", "quickly"], ["It should feel premium.", "premium"], ["A professional website please.", "professional"],
    ["We want an affordable website.", "affordable"], ["We need the logo ASAP.", "asap"], ["Make it like the big brands.", "like the big brands"], ["The app must be user-friendly.", "user-friendly"], ["We want something similar to Swiggy.", "similar to swiggy"],
  ]) it(`notices “${word}”`, () => {
    expect(vagueParts(text).map((v) => v.quote.toLowerCase()).join(" | ")).toContain(word);
    const { found, questions } = claims(text);
    expect(found.some((f) => f.status === "unclear" && f.quote.toLowerCase().includes(word))).toBe(true);
    expect(questions.length).toBeGreaterThan(0);
  });
  it("does not add a second question when the hurry comes with a date", () => {
    const { found } = claims("We need it quickly, by January 15.", { topic: "date", category: "timeline", quote: "by January 15" });
    expect(found.filter((f) => f.category === "timeline")).toHaveLength(1);
  });
});

describe("asked, said and maybe", () => {
  it("does not take a question about a date as a deadline", () => {
    expect(claims("Can you finish before Pongal?", { topic: "deadline", category: "timeline", quote: "before Pongal" }).found[0].status).toBe("unclear");
  });
  it("does not take a question about a price as a budget", () => {
    expect(claims("Can we do this for Rs 10,000?", { topic: "budget", category: "budget", quote: "Rs 10,000" }).found[0].status).toBe("unclear");
  });
  it("takes a plain date as confirmed", () => {
    expect(claims("We need delivery by January 15.", { topic: "deadline", category: "timeline", quote: "We need delivery by January 15" }).found[0].status).toBe("confirmed");
  });
  it("keeps a maybe open", () => {
    expect(claims("Maybe add online payments later.", { topic: "payments", category: "feature", quote: "add online payments" }).found[0].status).toBe("unclear");
  });
  it("leaves out both things in one refusal", () => {
    const { found } = claims("No online booking or payments.", { topic: "booking", category: "feature", quote: "No online booking or payments", nature: "exclusion", text: "No online booking" });
    expect(found.filter((f) => f.nature === "exclusion" && f.status === "confirmed").map((f) => f.text)).toEqual(["No online booking", "No payments"]);
  });
});

describe("the answer Gemini gave on the live site (2026-12-30)", () => {
  const text = "Hi, I run a small yoga studio in Chennai. I need a simple website with our class timings and a WhatsApp button. No online payments please. Can you finish it before Pongal?";
  it("keeps the unagreed date out of the brief, although the draft promised it", () => {
    let n = 0;
    const p = project(text);
    const done = takeTurn(p, "request", checkTurn(p, TurnOutput.parse(yoga)).output, { now: at, newId: () => `id${n++}` });
    expect(yoga.draft.overview).toContain("before Pongal");
    expect(done.brief!.overview).not.toMatch(/Pongal/);
    expect(done.brief!.overview).toMatch(/website/i);
    expect(done.brief!.deliverables.map((d) => d.text).join(" ")).toMatch(/class timings.*WhatsApp/);
    expect(done.facts.find((f) => f.topic === "deadline")!.status).toBe("unclear");
  });
});

describe("contact details", () => {
  for (const n of ["98765 43210", "+91 98765 43210", "+91-9876543210", "09876543210", "(044) 2345 6789", "+1 (415) 555-2671", "+44 20 7946 0958", "whatsapp:9876543210"]) it(`removes ${n}`, () => {
    expect(redactPii(`Call ${n} today`)).not.toMatch(/\d{4}/);
  });
  it("removes an email and keeps dates, prices and sizes", () => {
    expect(redactPii("Write to asha.k@example.co.in")).not.toContain("asha");
    for (const s of ["Launch by 15 March 2027", "Rs 1,50,000 in total", "2026-12-30", "about 1200 products"]) expect(redactPii(s)).toBe(s);
  });
});
