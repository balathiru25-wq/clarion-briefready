// Compares the two Flash Lite models on one unfamiliar request, with real Gemini calls (at most 8). Needs GEMINI_API_KEY in .env.local.
import { mkdirSync, writeFileSync } from "node:fs";
import { beforeAll, expect, it, vi } from "vitest";
import { takeTurn } from "@/lib/agent/apply";
import { runTurn } from "@/lib/agent/run";
import type { Layout } from "@/lib/preview/layout";
import { runPreview } from "@/lib/preview/run";
import { blankProject, type Message, type Project } from "@/lib/state/project";

beforeAll(() => process.loadEnvFile(".env.local"));
const REQUEST = "We run a small seed library in our village. Farmers borrow heritage seeds and give back some of their harvest after the season. I want them to see which seeds we have and ask for some from their phone. We have about 60 kinds, mostly rice and millets. No money is involved.";
const OUT = process.env.PHASE6A_OUT ?? "";

it("reads and draws the same unfamiliar request with each model", async () => {
  for (const model of ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]) {
    vi.stubEnv("GEMINI_MODEL", model);
    vi.stubEnv("GEMINI_BACKUP_MODEL", model); // no other model may answer for it
    vi.stubEnv("GEMINI_PREVIEW_MODEL", model);
    let n = 0;
    const start: Project = { ...blankProject("seeds", new Date().toISOString()), messages: [{ id: "m0", kind: "request", text: REQUEST, at: "" } as Message], pending: "request" };
    try {
      const t0 = Date.now();
      const turn = await runTurn(start, "request");
      const p = takeTurn(start, "request", turn.output, { newId: () => `id${++n}`, now: new Date().toISOString() });
      const t1 = Date.now();
      const preview = await runPreview(p);
      const { flaws } = preview.output;
      const layout = preview.output.layout as Layout | undefined;
      console.log(`\n== ${model}: reading ${t1 - t0}ms (${turn.dropped} parts rejected), preview ${Date.now() - t1}ms (${preview.dropped} rejected)`);
      console.log(p.facts.map((f) => `  ${f.status}/${f.nature}: ${f.text}${f.quote ? ` <${f.quote}>` : ""}`).join("\n"));
      console.log(flaws.map((f) => `  ASSUMPTION ${f.label}: ${f.bad} | ${f.ask} [${f.options.join(" / ")}]`).join("\n"));
      console.log(layout?.screens.map((s) => `  SCREEN ${s.name}: ${s.sections.map((x) => `${x.kind} "${x.title}" goto=${x.goto} items=${x.items.map((i) => i.name).join(",")} flaws=${x.flaws.length}`).join(" ; ")}`).join("\n") ?? "  no layout");
      if (OUT) {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(`${OUT}/${model}.json`, JSON.stringify({ project: p, preview: preview.output }, null, 1));
      }
      expect(flaws.length).toBeGreaterThan(1);
    } catch (err) {
      console.log(`\n== ${model}: FAILED ${String(err)}`);
    }
  }
}, 180_000);
