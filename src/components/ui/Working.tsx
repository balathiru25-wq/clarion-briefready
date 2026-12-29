"use client";
import { useEffect, useState } from "react";
import { actions, useStore, type Busy } from "@/lib/store/store";
import { Button } from "./Button";

export const WORKING: Record<Busy, string> = {
  request: "Reading the request",
  interpretation: "Comparing your reading with the client's words",
  reply: "Updating the project with this reply",
  brief: "Writing the brief",
  preview: "Finding the ways this request could go wrong",
  plan: "Working out who should decide what",
  investigate: "Checking the open points against everything the client has said",
};

export const Dots = () => (
  <span className="thinking flex shrink-0 gap-1" aria-hidden="true">
    <span className="size-1.5 rounded-full bg-accent" />
    <span className="size-1.5 rounded-full bg-accent" />
    <span className="size-1.5 rounded-full bg-accent" />
  </span>
);

/** What the AI is doing right now, for how long, and a way to stop it. Shown only while a request is really running. */
export function Working({ projectId, busy }: { projectId: string; busy: Busy }) {
  const since = useStore().since[projectId];
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor(((now ?? 0) - (since ?? 0)) / 1000));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
      <Dots />
      <p role="status">{WORKING[busy]}</p>
      {seconds > 2 && <span className="font-mono text-[13px] text-muted tabular-nums" aria-hidden="true">{seconds}s</span>}
      <Button variant="ghost" onClick={() => actions.cancel(projectId)}>Stop</Button>
      {seconds > 20 && <p className="basis-full text-sm text-muted">This is taking longer than usual. Your text is saved, so you can leave this page.</p>}
    </div>
  );
}

export const Skeleton = ({ lines = 4 }: { lines?: number }) => (
  <div aria-hidden="true" className="space-y-3">
    {Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton h-4" style={{ width: `${[92, 74, 84, 58][i % 4]}%` }} />)}
  </div>
);
