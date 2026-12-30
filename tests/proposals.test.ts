import { writeFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BadVersion } from "@/components/preview/MockPage";
import { SETS } from "@/components/preview/photos";
import { mend } from "@/lib/ai/gemini";
import { currentLayout } from "@/lib/preview/adapt";
import { applyPreview, liveFlaws } from "@/lib/preview/apply";
import { checkPreview } from "@/lib/preview/check";
import { PreviewOutput } from "@/lib/preview/contract";
import { styleOf } from "@/lib/preview/layout";
import { finishedFlaws } from "@/lib/preview/run";
import { patternOf } from "@/lib/preview/trade";
import { packPreview, withoutNotes } from "@/lib/share/link";
import credits from "../public/preview/credits.json";
import { existsSync } from "node:fs";
import { BUSINESSES } from "./businesses";

vi.mock("@/components/preview/fonts", () => ({ sketchFonts: "" })); // fonts are built by Next only

let n = 0;
const stamp = { newId: () => `f${++n}`, now: "2026-12-30T10:00:00.000Z" };
type Name = keyof typeof BUSINESSES;
const NAMES = Object.keys(BUSINESSES) as Name[];
/** The answer as it arrives when the model stops in the middle of its second part of the page. */
const cutOff = (raw: PreviewOutput) => { const all = JSON.stringify(raw); return PreviewOutput.parse(finishedFlaws(mend(all.slice(0, all.indexOf('"layout"') + 900)))); };
const build = (name: Name, cut: boolean) => {
  const { project, raw } = BUSINESSES[name];
  return applyPreview(project, checkPreview(project, cut ? cutOff(raw) : PreviewOutput.parse(raw)).output, stamp);
};
const draw = (p: ReturnType<typeof build>) => renderToStaticMarkup(createElement(BadVersion, { surface: p.preview!.surface, layout: currentLayout(p), flaws: liveFlaws(p), onPick: () => undefined }));

describe.each(NAMES)("the website proposed for %s", (name) => {
  it.each([["a complete answer", false], ["an answer that was cut off", true]])("is a designed page with %s", async (_, cut) => {
    const p = build(name, cut);
    const html = draw(p);
    if (name !== "startup") expect(html).toContain('src="/preview/'); // a product is drawn from its own list instead
    expect(html).toContain("<footer");
    expect(html).not.toContain("Welcome to your business"); // the plain built-in version
    expect(liveFlaws(p)).toHaveLength(3);
    for (const f of liveFlaws(p)) expect(html).toContain(`data-guess="${f.id}"`);
    if (process.env.PROPOSALS) writeFileSync(`${process.env.PROPOSALS}/${name}-${cut ? "cut" : "full"}.txt`, await packPreview({ surface: "page", layout: currentLayout(p), flaws: withoutNotes(p, liveFlaws(p)), ref: "" }));
  });

  it("never offers what the client ruled out, also when the answer was cut off", () => {
    const html = draw(build(name, true));
    expect(html).not.toMatch(/checkout|card number|add to (?:cart|basket)|track your/i);
  });
});

it("puts the five together in five different ways", () => {
  for (const cut of [false, true]) {
    const patterns = NAMES.map((name) => { const l = currentLayout(build(name, cut))!; return patternOf(l.trade!, styleOf(l)); });
    expect(new Set(patterns).size).toBe(5);
  }
});

it("uses only photos that are there, with their source and licence written down", () => {
  const used = new Set(Object.values(SETS).flatMap((s) => [s.hero, s.band, s.end, ...s.items, ...(s.words ?? []).map(([, file]) => file)]));
  for (const file of used) {
    expect(existsSync(`public/preview/${file}.webp`) && existsSync(`public/preview/${file}-s.webp`), file).toBe(true);
    expect(credits.find((c) => c.file === file), file).toMatchObject({ licence: expect.stringMatching(/CC0|Unsplash|Public Domain/) });
  }
});

describe("mending a cut-off answer", () => {
  it.each([
    ['{"a":[{"b":1},{"b":2', { a: [{ b: 1 }] }],
    ['{"a":[{"b":"x } ]"},{"b', { a: [{ b: "x } ]" }] }],
    ['{"a":"no finished part', undefined],
  ])("keeps only what is whole in %s", (text, left) => expect(mend(text)).toEqual(left));
  it("keeps nothing without a single guess", () => expect(finishedFlaws({ surface: "page", flaws: [] })).toBeUndefined());
});
