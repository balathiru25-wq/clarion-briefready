// A sketch that follows the client's corrections, and the freelancer's summary of them. No AI involved.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BadVersion } from "@/components/preview/MockPage";
import { reviewRef } from "@/lib/agent/interaction";
import { adapt, currentLayout, toCheckAgain } from "@/lib/preview/adapt";
import { applyPreview, liveFlaws } from "@/lib/preview/apply";
import { checkPreview } from "@/lib/preview/check";
import { PreviewOutput } from "@/lib/preview/contract";
import { styleOf, type Layout } from "@/lib/preview/layout";
import { packPreview, unpackPreview } from "@/lib/share/link";
import { buildReply, NOT_THIS, type Answers } from "@/lib/share/reply";
import { lastReview } from "@/lib/share/summary";
import type { Project, Proposal } from "@/lib/state/project";
import { SAMPLES } from "./layouts";

vi.mock("@/components/preview/fonts", () => ({ sketchFonts: "" })); // fonts are built by Next only
let n = 0;
const stamp = { newId: () => `a${++n}`, now: "2026-12-29T10:00:00.000Z" };
const made = (name: keyof typeof SAMPLES, change?: (l: Record<string, unknown>) => void) => {
  const raw = structuredClone(SAMPLES[name].raw);
  change?.(raw.layout as Record<string, unknown>);
  return applyPreview(SAMPLES[name].project, checkPreview(SAMPLES[name].project, PreviewOutput.parse(raw)).output, stamp);
};
const id = (p: Project, topic: string) => p.preview!.flaws.find((f) => f.topic === topic)!.id;
const draw = (p: Project, answers: Answers = {}) => renderToStaticMarkup(createElement(BadVersion, { surface: p.preview!.surface, layout: currentLayout(p), flaws: liveFlaws(p), answers, onPick: () => undefined }));
const run = (p: Project, answers: Answers) => adapt(p.preview!.layout!, p.preview!.flaws, answers);
const part = (l: Layout, title: string) => l.screens.flatMap((x) => x.sections).find((s) => s.title === title)!;

describe("a correction shows at once", () => {
  it("changes only the part it is about", () => {
    const p = made("badminton");
    const { layout, shown } = run(p, { [id(p, "length")]: "One hour" });
    expect(part(layout, "Pick a free court").choices).toHaveLength(6);
    expect(shown).toEqual(new Set([id(p, "length")]));
    expect(layout.screens.slice(1)).toEqual(p.preview!.layout!.screens.slice(1));
  });
  it("goes back completely when it is undone, and fine, unsure or silence change nothing", () => {
    const p = made("cars");
    const [f] = p.preview!.flaws;
    const plainOne = run(p, {});
    for (const a of [undefined, null, f.bad]) expect(run(p, { [f.id]: a })).toEqual(plainOne);
  });
  it("follows a new look, and drops a look that was only turned down", () => {
    const p = made("cars");
    const look = id(p, "style");
    expect(run(p, { [look]: "Bright and calm" }).layout).toMatchObject({ tone: "light", accent: "plain", style: "minimal" });
    expect(run(p, { [look]: NOT_THIS }).layout.tone).toBe("light");
    const photos = made("photos");
    expect(photos.preview!.layout!.photo).toBe("gray");
    expect(run(photos, { [id(photos, "mood")]: "Warm and golden" }).layout.photo).toBe("warm");
    expect(run(photos, { [id(photos, "mood")]: "Like in films" }).layout.photo).toBe("natural");
  });
  it("leaves a part out but keeps the guess, so it can be changed back", () => {
    const p = made("photos");
    const html = draw(p, { [id(p, "contact-way")]: "A message on the phone" });
    expect(html).toContain("Left out, as you chose");
    expect(html).toContain("Couples fill in a long form");
    expect(html).not.toContain("Tell me about your day");
  });
  it("says so when the preview cannot show the client's own words", () => {
    const p = made("badminton");
    expect(draw(p, { [id(p, "length")]: "45 minutes" })).toContain("The preview can’t show this one");
  });
  it("asks to look again at an answer that rests on a changed one, and never changes that answer", () => {
    const p = made("cars");
    const [driver, licence] = [id(p, "driver"), id(p, "licence")];
    const l = p.preview!.layout!;
    const both = { [driver]: "Always with a driver", [licence]: "Before the day" };
    expect(toCheckAgain(l, p.preview!.flaws, both)).toEqual([{ flaw: licence, on: driver }]);
    expect(toCheckAgain(l, p.preview!.flaws, both, [licence, driver])).toHaveLength(1);
    expect(toCheckAgain(l, p.preview!.flaws, both, [driver, licence])).toEqual([]); // looked at again since
    expect(toCheckAgain(l, p.preview!.flaws, { [driver]: "Always with a driver" })).toEqual([]);
    expect(toCheckAgain(l, p.preview!.flaws, { ...both, [driver]: undefined })).toEqual([]);
  });
  it("works the same from a link", async () => {
    const p = made("cars");
    const shared = (await unpackPreview(await packPreview({ ...p.preview!, ref: reviewRef(p, true) })))!;
    expect(adapt(shared.layout!, shared.flaws, { "0": "Bright and calm", "1": "Always with a driver" })).toMatchObject({ gone: new Set(["2-2"]), layout: { tone: "light", style: "minimal" } });
    expect(shared.layout!.depends).toEqual([{ flaw: "2", on: "1" }]);
  });
});

describe("what Gemini may send for corrections", () => {
  it("drops options that do not exist and changes the client ruled out", () => {
    const p = made("badminton", (l) => {
      const s = (l.screens as { sections: { swaps: unknown }[] }[])[0].sections[0];
      s.swaps = [{ topic: "length", option: "Three hours", choices: ["x"] }, { topic: "nothing", option: "One hour", hide: true }, { topic: "length", option: "One hour", button: "Pay by card" }];
    });
    expect(part(p.preview!.layout!, "Pick a free court").swaps).toEqual([]);
  });
  it("ignores unknown directions and drawings", () => {
    const p = made("cars", (l) => Object.assign(l, { style: "neon", picture: "celebrity", looks: "x", depends: [{ topic: "driver", on: "driver" }] }));
    expect(p.preview!.layout).toMatchObject({ looks: [], depends: [] });
    expect(styleOf(p.preview!.layout!)).toBe("luxury");
    expect(draw(p)).toContain('data-style="luxury"');
  });
});

describe("a settled decision", () => {
  const settle = (p: Project, topic: string, quote: string): Project => ({ ...p, facts: p.facts.map((f) => (f.topic === topic ? { ...f, status: "confirmed", quote, text: quote } : f)) });
  it("is built into the next link, so the sketch never goes against it", () => {
    const p = settle(made("cars"), "driver", "Always with a driver");
    const l = currentLayout(p)!;
    expect(part(l, "Your choice").text).toBe("A driver comes with this car.");
    expect(l.screens.flatMap((x) => x.sections).some((s) => s.title === "At pick-up")).toBe(false);
    expect(l.depends).toEqual([]);
    expect(draw(p)).toContain("The licence is checked at pick-up"); // its place is gone, the guess is not
  });
  it("keeps every button pointing at the right screen when a whole screen goes", () => {
    const p = made("cars", (l) => {
      const screens = l.screens as { name: string; sections: { swaps?: unknown }[] }[];
      screens[1].sections = screens[1].sections.map((s) => ({ ...s, swaps: [{ topic: "driver", option: "Always with a driver", hide: true }] }));
    });
    const l = currentLayout(settle(p, "driver", "Always with a driver"))!;
    expect(l.screens.map((x) => x.name)).toEqual(["Cars", "Dates", "Request"]);
    expect(part(l, "The cars").goto).toBeUndefined();
    expect(part(l, "From and until").goto).toBe(2);
  });
});

describe("the freelancer's summary", () => {
  const reply = (p: Project, answers: Answers, also = ""): Project => ({ ...p, messages: [...p.messages, { id: "r1", kind: "reply", text: buildReply(p.preview!.flaws, answers, { ref: reviewRef(p, true), also }), at: stamp.now }] });
  it("matches every answer to its guess, evidence, place and approval", () => {
    const p = made("cars");
    const all = reply(p, { [id(p, "style")]: NOT_THIS, [id(p, "driver")]: "Always with a driver" }, "Please add prices");
    const proposal = { id: "x", kind: "answer", origin: "client", status: "pending", later: false, at: stamp.now, impact: "", before: null, fact: { ...p.facts[2], messageId: "r1" } } as Proposal;
    const review = lastReview({ ...all, agent: { ...all.agent, proposals: [proposal] } })!;
    expect(review).toMatchObject({ old: false, also: "Please add prices", open: ["Look", "Driving licence"], items: [
      { verdict: "refused", wants: "", where: "Cars, Arrive in something special", flaw: { quote: "classy" } },
      { verdict: "changed", wants: "Always with a driver", where: "This car, Your choice", status: "waiting", check: ["Driving licence"], clash: false },
    ] });
  });
  it("warns when an answer goes against what was ruled out", () => {
    const p = made("badminton");
    expect(lastReview(reply(p, { [id(p, "cancel")]: "Pay online with a card to cancel" }))!.items[0].clash).toBe(true);
  });
  it("does not match answers about an earlier preview or another project", () => {
    const p = reply(made("bees"), { x: "y" });
    const q = made("bees");
    const answered = reply(q, { [id(q, "who")]: "My helpers too" });
    expect(lastReview({ ...answered, preview: { ...answered.preview!, at: "2026-12-30T10:00:00.000Z" } })).toMatchObject({ old: true, items: [] });
    expect(lastReview({ ...answered, id: "other" })).toBeNull();
    expect(lastReview(p)).toBeNull(); // nothing answered
  });
});
