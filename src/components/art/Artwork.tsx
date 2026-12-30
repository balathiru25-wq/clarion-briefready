"use client";
import { useEffect, useRef } from "react";
import { ART, draw, fragments, type ArtSettings, type Sheet } from "./strands";

export type Place = (width: number, height: number) => { sheet: Sheet; calm?: { x: number; y: number; w: number; h: number } };
const beside: Place = (w, h) => ({ sheet: { x: w * 0.5, y: h * 0.5, w: Math.min(w * 0.6, h * 0.62), h: h * 0.72, tilt: 0.08 } });

/** The drawing on its own canvas. It runs only while it is on screen, and draws one still picture when motion is not wanted. `leaves` ties its order to how far the page has moved past it. */
export function Artwork({ settings = ART, place = beside, leaves = false, className = "" }: { settings?: ArtSettings; place?: Place; leaves?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 767px)");
    const target = { x: 0.5, y: 0.5, on: 0 };
    const pointer = { ...target };
    let all = fragments(settings), width = 0, height = 0, top = 0, frame = 0, last = 0, time = 9_000, seen = false;
    const paint = () => {
      const clarity = leaves && height ? Math.min(1, Math.max(0, (window.scrollY - top) / height)) : 0;
      draw(ctx, all, settings, { width, height, time, pointer, clarity, ...place(width, height) });
    };
    const loop = (now: number) => {
      const passed = Math.min(50, now - last);
      last = now;
      time += passed;
      const ease = 1 - Math.pow(0.94, passed / 16.7);
      for (const k of ["x", "y", "on"] as const) pointer[k] += (target[k] - pointer[k]) * ease;
      paint();
      frame = requestAnimationFrame(loop);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      canvas.dataset.running = String(seen && !still.matches && !document.hidden);
      if (canvas.dataset.running === "true") {
        last = performance.now();
        frame = requestAnimationFrame(loop);
      } else if (width) paint();
    };
    const size = new ResizeObserver(() => {
      const box = canvas.getBoundingClientRect();
      top = box.top + window.scrollY;
      width = box.width;
      height = box.height;
      const sharp = Math.min(window.devicePixelRatio || 1, 1.5); // more costs a lot and shows little
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
      all = fragments(small.matches ? { ...settings, density: settings.density * 0.6 } : settings);
      if (width) paint();
    });
    const watch = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      run();
    });
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !seen) return;
      target.x = e.clientX / width;
      target.y = (e.clientY + window.scrollY - top) / height;
      target.on = 1;
    };
    const leave = () => void (target.on = 0);
    size.observe(canvas);
    watch.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", run);
    still.addEventListener("change", run);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      watch.disconnect();
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", run);
      still.removeEventListener("change", run);
    };
  }, [settings, place, leaves]);
  return <canvas ref={ref} aria-hidden className={`block size-full ${className}`} />;
}
