"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Artwork } from "./Artwork";
import { ART } from "./strands";

const RANGES = [
  ["density", "Density", 0.3, 2],
  ["speed", "Speed", 0, 4],
  ["movement", "Movement", 0, 2],
  ["pointer", "Pointer influence", 0, 2],
] as const;
const COLORS = [["word", "Words"], ["quote", "Client's own words"], ["wrong", "Misunderstandings"]] as const;

export function Studio() {
  const [s, set] = useState(ART);
  return (
    <main className="grid min-h-dvh bg-night text-paper lg:grid-cols-[1fr_300px]">
      <div className="h-[70dvh] lg:h-dvh"><Artwork settings={s} /></div>
      <div className="space-y-5 p-6">
        <h1 className="display text-2xl">Chaos becoming clarity</h1>
        <label className="block text-sm">Seed<input type="number" min={0} value={s.seed} onChange={(e) => set({ ...s, seed: Number(e.target.value) || 0 })} className="mt-1 block min-h-11 w-full rounded-lg border border-white/25 bg-transparent px-3" /></label>
        <Button onClick={() => set({ ...s, seed: Math.floor(Math.random() * 100_000) })}>Another seed</Button>
        {RANGES.map(([key, label, min, max]) => (
          <label key={key} className="block text-sm">{label}: {s[key].toFixed(2)}<input type="range" min={min} max={max} step={0.05} value={s[key]} onChange={(e) => set({ ...s, [key]: Number(e.target.value) })} className="mt-1 block w-full accent-coral" /></label>
        ))}
        {COLORS.map(([key, label]) => (
          <label key={key} className="flex items-center justify-between text-sm">{label}<input type="color" value={s.colors[key]} onChange={(e) => set({ ...s, colors: { ...s.colors, [key]: e.target.value } })} /></label>
        ))}
        <Button onClick={() => set(ART)}>Back to the published settings</Button>
      </div>
    </main>
  );
}
