// Previews that Gemini composes: what is let through, what is left out, and that nothing about corrections changes.
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { BadVersion } from "@/components/preview/MockPage";
import { applyPreview, liveFlaws } from "@/lib/preview/apply";
import { checkPreview } from "@/lib/preview/check";
import { currentLayout } from "@/lib/preview/adapt";
import { tooThin } from "@/lib/preview/run";
import { PreviewOutput } from "@/lib/preview/contract";
import { KINDS, type Layout } from "@/lib/preview/layout";
import { MAX_COMPOSED, packPreview, unpackPreview } from "@/lib/share/link";
import { buildReply, wantedText } from "@/lib/share/reply";
import { readAnswers } from "@/lib/share/read";
import { reviewRef } from "@/lib/agent/interaction";
import { Project } from "@/lib/state/project";
import { SAMPLES } from "./layouts";

vi.mock("@/components/preview/fonts", () => ({ sketchFonts: "" })); // fonts are built by Next only
let n = 0;
const stamp = { newId: () => `id${++n}`, now: "2026-12-29T10:00:00.000Z" };
type Name = keyof typeof SAMPLES;
const names = Object.keys(SAMPLES) as Name[];
const parsed = (name: Name) => PreviewOutput.parse(structuredClone(SAMPLES[name].raw));
const made = (name: Name) => applyPreview(SAMPLES[name].project, checkPreview(SAMPLES[name].project, parsed(name)).output, stamp);
const draw = (p: Project) => renderToStaticMarkup(createElement(BadVersion, { surface: p.preview!.surface, layout: currentLayout(p), flaws: liveFlaws(p), onPick: () => undefined }));
const all = (l: Layout) => l.screens.flatMap((x) => x.sections);

describe("a sketch that is too small to try", () => {
  it("is asked for once more, and a full one is not", () => {
    const full = made("cars").preview!.layout!;
    expect(tooThin(full)).toBeNull();
    expect(tooThin(undefined)).toBeNull(); // our own design takes its place, without a second request
    expect(tooThin(undefined, "cards")).toBeNull();
    expect(tooThin({ ...full, screens: full.screens.slice(0, 1).map((x) => ({ ...x, sections: x.sections.slice(0, 1) })) })).toMatch(/1 parts? and 1 kinds/);
  });
});

describe("five unlike projects", () => {
  it.each(names)("%s is composed, drawn and shared with every decision in place", async (name) => {
    const { problems } = checkPreview(SAMPLES[name].project, parsed(name));
    expect(problems).toEqual([]);
    const p = made(name);
    const layout = p.preview!.layout!;
    expect(all(layout).flatMap((s) => s.flaws).sort()).toEqual(p.preview!.flaws.map((f) => f.id).sort());
    const html = draw(p);
    for (const f of p.preview!.flaws) expect(html).toContain(f.bad);
    expect(html).toContain("You asked for this");
    const code = await packPreview({ ...p.preview!, ref: reviewRef(p, true) });
    expect(code.length).toBeLessThan(3_200);
    const shared = (await unpackPreview(code))!;
    expect(all(shared.layout!).map((s) => s.kind)).toEqual(all(layout).map((s) => s.kind));
    expect(all(shared.layout!).flatMap((s) => s.flaws).sort()).toEqual(shared.flaws.map((f) => f.id));
    expect(Project.parse(JSON.parse(JSON.stringify(p)))).toEqual(Project.parse(p));
  });
  it("differ in structure, not only in words", () => {
    const shape = (l: Layout) => [l.nav, ...l.screens.map((x) => x.sections.map((s) => `${s.kind}/${s.variant}/${s.size}`).join("+"))];
    const shapes = names.map((x) => shape(made(x).preview!.layout!));
    expect(new Set(names.map((x) => made(x).preview!.layout!.style)).size).toBe(5); // five design directions
    expect(new Set(shapes.map((s) => s[0])).size).toBe(5); // five ways to move around
    expect(new Set(shapes.flatMap((s) => s.slice(1))).size).toBe(shapes.flatMap((s) => s.slice(1)).length); // no screen appears twice
    expect(new Set(names.flatMap((x) => all(made(x).preview!.layout!).map((s) => s.kind))).size).toBeGreaterThanOrEqual(10);
  });
});

describe("what a sketch may say", () => {
  it("drops what the client ruled out, praise, unknown prices and people's names", () => {
    expect(JSON.stringify(made("badminton").preview!.layout)).not.toMatch(/card/i); // fees are collected offline
    const cars = JSON.stringify(made("cars").preview!.layout);
    expect(cars).not.toMatch(/Trusted|25,000/);
    expect(cars).toContain("Your price");
    const hospital = JSON.stringify(made("hospital").preview!.layout);
    expect(hospital).not.toContain("Kumar");
    expect(hospital).toContain("Example 3");
  });
  it("keeps a price the client wrote", () => {
    const p = { ...SAMPLES.cars.project, messages: [{ ...SAMPLES.cars.project.messages[0], text: `${SAMPLES.cars.project.messages[0].text} The classic car is ₹25,000 a day.` }] };
    expect(JSON.stringify(checkPreview(p, parsed("cars")).output.layout)).toContain("₹25,000");
  });
  it("does not repeat a decision as ordinary text, where a correction could not reach it", () => {
    const raw = structuredClone(SAMPLES.bees.raw) as PreviewOutput & { layout: { screens: { sections: { text: string }[] }[] } };
    raw.layout.screens[1].sections[0].text = "It only works with internet.";
    expect(JSON.stringify(checkPreview(SAMPLES.bees.project, PreviewOutput.parse(raw)).output.layout)).not.toContain("only works with internet");
  });
  it("calls something asked for only when that point is confirmed", () => {
    const raw = structuredClone(SAMPLES.bees.raw) as { layout: { screens: { sections: { asked: string }[] }[] } } & PreviewOutput;
    raw.layout.screens[0].sections[0].asked = "offline";
    expect(all(checkPreview(SAMPLES.bees.project, PreviewOutput.parse(raw)).output.layout as Layout)[0].asked).toBe("");
  });
});

describe("a layout that cannot be used", () => {
  const withLayout = (layout: unknown) => checkPreview(SAMPLES.cars.project, PreviewOutput.parse({ ...SAMPLES.cars.raw, layout }));
  it.each([["missing", undefined], ["not an object", "<script>alert(1)</script>"], ["without screens", { tone: "dark", screens: [] }], ["with unknown parts only", { screens: [{ name: "A", sections: [{ kind: "script" }, { kind: "iframe" }] }] }], ["with nothing to do", { screens: [{ name: "A", sections: [{ kind: "hero", title: "Hi" }, { kind: "hero", title: "Ho" }] }] }]])("%s is replaced by our own page", (_, layout) => {
    const { output, problems } = withLayout(layout);
    expect(problems).toEqual([]);
    expect(output.layout).toBeUndefined();
    const html = draw(applyPreview(SAMPLES.cars.project, output, stamp));
    expect(html).not.toContain("Welcome to your business");
    expect(html).toContain("data-style");
    expect(html).toContain("Every car comes without a driver");
  });
  it("loses only the parts that are wrong", () => {
    const raw = structuredClone(SAMPLES.cars.raw) as PreviewOutput & { layout: { nav: string; screens: { sections: unknown[] }[] } };
    raw.layout.nav = "none";
    raw.layout.screens[0].sections.push({ kind: "script", title: "x" });
    const l = checkPreview(SAMPLES.cars.project, PreviewOutput.parse(raw)).output.layout as Layout;
    expect(l.nav).toBe("top"); // otherwise some screens could not be reached
    expect(all(l).every((s) => KINDS.includes(s.kind))).toBe(true);
  });
  it("is drawn as text, never as code", () => {
    const raw = structuredClone(SAMPLES.bees.raw) as PreviewOutput & { layout: { screens: { sections: { title: string }[] }[] } };
    raw.layout.screens[0].sections[0].title = "<img src=x onerror=alert(1)>";
    expect(draw(applyPreview(SAMPLES.bees.project, checkPreview(SAMPLES.bees.project, PreviewOutput.parse(raw)).output, stamp))).not.toContain("<img");
  });
  it("saved in a damaged form costs only the layout", () => {
    const p = JSON.parse(JSON.stringify(made("cars")));
    p.preview.layout.tone = "neon";
    const back = Project.parse(p);
    expect(back.preview!.layout).toBeUndefined();
    expect(back.preview!.flaws).toHaveLength(3);
  });
  it("too long for a chat link is left out of the link", async () => {
    const p = made("cars");
    const noise = () => Array.from({ length: 80 }, () => String.fromCharCode(0x0b85 + Math.floor(Math.random() * 40))).join("");
    const layout: Layout = { ...p.preview!.layout!, screens: Array.from({ length: 5 }, () => ({ name: "A", sections: Array.from({ length: 5 }, () => ({ kind: "text" as const, variant: "plain", size: "full" as const, title: noise(), text: noise(), button: "", search: false, choices: [], items: Array.from({ length: 4 }, () => ({ name: noise().slice(0, 50), note: noise(), tag: "", price: "", choices: [] })), flaws: [], asked: "", swaps: [] })) })) };
    const code = await packPreview({ ...p.preview!, layout });
    expect(code.length).toBeLessThan(MAX_COMPOSED);
    expect(await unpackPreview(code)).toMatchObject({ flaws: [{ label: "Look" }, { label: "Driver" }, { label: "Driving licence" }] });
    expect((await unpackPreview(code))!.layout).toBeUndefined();
  });
});

describe("corrections on a composed preview", () => {
  it("are matched to their requirement as before", async () => {
    const p = made("hospital");
    const shared = (await unpackPreview(await packPreview({ ...p.preview!, ref: reviewRef(p, true) })))!;
    const read = readAnswers(p, buildReply(shared.flaws, { "0": "They choose" }, { ref: shared.ref }));
    expect(read!.found).toMatchObject([{ topic: "doctor", quote: "They choose" }]);
  });
  it("can also name something that was not asked about, which a full reading picks up", () => {
    const p = made("hospital");
    const text = buildReply(p.preview!.flaws, { [p.preview!.flaws[0].id]: "They choose" }, { also: "No calendar please", ref: reviewRef(p, true) });
    expect(text).toContain("Also: No calendar please");
    expect(wantedText(text)).toBe("They choose\nNo calendar please");
    expect(wantedText(text.replaceAll("\n", " "))).toBe("They choose\nNo calendar please");
    expect(readAnswers(p, text)).toBeNull();
  });
  it("switching a decision off takes it out of the sketch and the link", async () => {
    const p = made("bees");
    p.preview!.flaws[0].on = false;
    expect(draw(p)).not.toContain("It only works with internet");
    const shared = (await unpackPreview(await packPreview({ ...p.preview!, flaws: liveFlaws(p) })))!;
    expect(all(shared.layout!).flatMap((s) => s.flaws)).toEqual(["0"]);
  });
});
