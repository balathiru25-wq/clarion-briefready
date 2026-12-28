'use client';

// Temporary controls for choosing the hero artwork. They only load at /?tune.
import { useState } from 'react';
import { copyToClipboard } from '@/frontend/lib/clipboard';
import { HERO_FLOW, type FlowConfig } from './config';

const SLIDERS: { key: 'speed' | 'lines' | 'flow' | 'cursor'; label: string; min: number; max: number; step: number }[] = [
  { key: 'speed', label: 'Speed', min: 0, max: 3, step: 0.1 },
  { key: 'lines', label: 'Lines', min: 400, max: 4000, step: 100 },
  { key: 'flow', label: 'Flow intensity', min: 0.2, max: 2, step: 0.05 },
  { key: 'cursor', label: 'Cursor influence', min: 0, max: 2.5, step: 0.1 },
];

export function FlowControls({ config, onChange }: { config: FlowConfig; onChange: (next: FlowConfig) => void }) {
  const [copied, setCopied] = useState(false);
  const set = (part: Partial<FlowConfig>) => { setCopied(false); onChange({ ...config, ...part }); };

  return (
    <aside aria-label="Artwork controls" className="fixed right-4 bottom-4 z-50 w-[270px] rounded-[10px] border border-[var(--border)] bg-[var(--raised)] p-4 text-[13px] shadow-[var(--shadow-overlay)]">
      <h2 className="text-[14px] font-semibold">Artwork controls</h2>
      <p className="mt-0.5 text-[var(--muted)]">Only visible at /?tune</p>
      <div className="mt-3 flex items-end gap-2">
        <label className="flex-1">
          Seed
          <input type="number" min={0} value={config.seed} onChange={(e) => set({ seed: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className="mt-1 block w-full rounded-[5px] border border-[var(--border)] px-2 py-1.5 tabular-nums" />
        </label>
        <button type="button" onClick={() => set({ seed: Math.floor(Math.random() * 100000) })} className="rounded-[5px] border border-[var(--border)] px-3 py-1.5 hover:bg-[var(--panel)]">Random</button>
      </div>
      {SLIDERS.map((s) => (
        <label key={s.key} className="mt-3 block">
          <span className="flex justify-between"><span>{s.label}</span><span className="tabular-nums">{config[s.key]}</span></span>
          <input type="range" min={s.min} max={s.max} step={s.step} value={config[s.key]} onChange={(e) => set({ [s.key]: Number(e.target.value) })} className="mt-1 w-full accent-[var(--link)]" />
        </label>
      ))}
      <div className="mt-3 flex gap-3">
        <label className="flex-1">Unclear<input type="color" value={config.from} onChange={(e) => set({ from: e.target.value })} className="mt-1 block h-8 w-full" /></label>
        <label className="flex-1">Clear<input type="color" value={config.to} onChange={(e) => set({ to: e.target.value })} className="mt-1 block h-8 w-full" /></label>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={async () => setCopied(await copyToClipboard(JSON.stringify(config, null, 2)))} className="flex-1 rounded-[5px] bg-[var(--accent)] px-3 py-2 font-medium text-[var(--on-accent)]">{copied ? 'Copied' : 'Copy settings'}</button>
        <button type="button" onClick={() => set(HERO_FLOW)} className="rounded-[5px] border border-[var(--border)] px-3 py-2 hover:bg-[var(--panel)]">Reset</button>
      </div>
    </aside>
  );
}
