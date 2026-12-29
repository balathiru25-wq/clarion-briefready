"use client";
import { useId } from "react";
import { MODES } from "@/lib/agent/authority";
import type { Mode } from "@/lib/state/agent";

export function ModePicker({ value, onChange }: { value: Mode; onChange: (mode: Mode) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">How the agent works on this project</legend>
      <div className="flex w-fit max-w-full flex-wrap rounded-lg border border-line bg-raised p-0.5">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <label key={m} className={`relative flex min-h-10 cursor-pointer items-center rounded-md px-3 text-sm has-focus-visible:outline-2 has-focus-visible:outline-accent-ink sm:min-h-8 ${value === m ? "bg-accent-tint font-medium text-accent-ink" : "text-muted hover:text-ink"}`}>
            <input type="radio" name={name} checked={value === m} onChange={() => onChange(m)} className="sr-only" />
            {MODES[m].label}
          </label>
        ))}
      </div>
      <p className="mt-1.5 max-w-[60ch] text-sm text-muted">{MODES[value].does}</p>
    </fieldset>
  );
}
