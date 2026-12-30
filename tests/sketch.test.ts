import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BadVersion } from "@/components/preview/MockPage";
import { currentLayout } from "@/lib/preview/adapt";
import { applyPreview, liveFlaws } from "@/lib/preview/apply";
import { checkPreview } from "@/lib/preview/check";
import { PreviewOutput } from "@/lib/preview/contract";
import { blankProject, type Fact, type Project } from "@/lib/state/project";
import { SAMPLES } from "./layouts";

vi.mock("@/components/preview/fonts", () => ({ sketchFonts: "" })); // fonts are built by Next only

let n = 0;
const stamp = { newId: () => `f${++n}`, now: "2026-12-30T10:00:00.000Z" };
const without = (project: Project, raw: PreviewOutput) => applyPreview(project, checkPreview(project, PreviewOutput.parse({ ...raw, layout: undefined })).output, stamp);
const draw = (p: Project) => renderToStaticMarkup(createElement(BadVersion, { surface: p.preview!.surface, layout: currentLayout(p), flaws: liveFlaws(p), onPick: () => undefined }));
const fact = (topic: string, status: Fact["status"], text: string, quote?: string, nature: Fact["nature"] = "requirement"): Fact => ({ id: topic, topic, category: "feature", text, status, ...(quote ? { quote, messageId: "m1" } : {}), importance: "important", why: "", nature, addedAfterOriginal: false });

const TEXT = "I need a modern website for my restaurant. Customers should see the menu and book a table. No online payments. Make it lively.";
export const restaurant = (...more: Fact[]): Project => ({ ...blankProject("r", stamp.now), title: "Restaurant website", revision: 1, messages: [{ id: "m1", kind: "request", text: TEXT, at: stamp.now }], facts: [
  fact("menu", "confirmed", "Customers can see the menu", "see the menu"), fact("booking", "confirmed", "Customers can book a table", "book a table"),
  fact("payments", "confirmed", "No online payments", "No online payments", "exclusion"), fact("lively", "unclear", "A lively look", "lively"), fact("confirming", "missing", "How a booking is confirmed"), ...more,
] });
const RAW = { surface: "page", flaws: [
  { topic: "lively", label: "Movement", part: "look", quote: "lively", bad: "heavy animations on every scroll", why: "x", ask: "How should it feel?", options: ["Warm and calm", "Bright colours"], theme: "bare", screen: "" },
  { topic: "confirming", label: "Main button", part: "action", quote: "", bad: "Book a table now", why: "x", ask: "What happens after booking?", options: ["Ask for a table", "Call to book"], theme: "bare", screen: "" },
] } as PreviewOutput;

describe("a preview that came without a layout", () => {
  it.each(Object.keys(SAMPLES) as (keyof typeof SAMPLES)[])("still gives %s a designed version with every guess in it", (name) => {
    const p = without(SAMPLES[name].project, SAMPLES[name].raw);
    if (p.preview!.surface === "cards") return expect(currentLayout(p)).toBeUndefined();
    const html = draw(p);
    expect(html).toContain("data-style");
    expect(html).not.toContain("Welcome to your business");
    for (const f of liveFlaws(p)) expect(html).toContain(f.bad); // on the page, or under it when a page cannot show it
  });

  it("shows a restaurant its own request, and nothing it ruled out", () => {
    const html = draw(without(restaurant(), RAW));
    for (const text of ["A table is waiting", "From the menu", "Customers can book a table", "Pick a day and a time", "heavy animations on every scroll"]) expect(html).toContain(text);
    expect(html).not.toMatch(/card number|pay now|checkout/i);
  });

  it("does not offer a booking the client ruled out", () => {
    const p = restaurant(fact("no-booking", "confirmed", "No online booking", "No online payments", "exclusion"));
    const html = draw(without({ ...p, facts: p.facts.filter((f) => f.topic !== "booking") }, RAW));
    expect(html).not.toContain("Pick a day and a time");
    expect(html).toContain("Send a message");
  });

  it("follows an answer it can show", () => {
    const p = without(restaurant(), RAW);
    const look = p.preview!.flaws.find((f) => f.part === "look")!;
    expect(currentLayout(p)!.looks).toEqual(expect.arrayContaining([expect.objectContaining({ flaw: look.id, option: 1, tone: "vivid" })]));
  });

  it("leaves work that is not on a screen as cards", () => {
    expect(currentLayout(without(restaurant(), { ...RAW, surface: "cards" }))).toBeUndefined();
  });
});
