"use client";
import { useEffect, useRef } from "react";

const LINES = 22;
const POINTS = 90;

/** The same small random numbers on every visit, so the drawing is always this drawing. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/**
 * What the product does, as a drawing: loose threads on the left settle into straight lines on the right.
 * The more of the client's words there are, the sooner they settle. `order` goes from 0 to 1.
 */
export function Threads({ order, className = "" }: { order: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(order);
  const wake = useRef<() => void>(() => undefined);

  useEffect(() => {
    target.current = order;
    wake.current();
  }, [order]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const random = seeded(29);
    const threads = Array.from({ length: LINES }, () => ({ a: random() * Math.PI * 2, b: random() * Math.PI * 2, f: 1.2 + random() * 2.4, g: 3 + random() * 3.5, size: 0.35 + random() * 0.65, start: random() }));
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let now = target.current;
    let frame = 0;
    let last = 0;
    let time = 0;
    let visible = true;

    const draw = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      if (el.width !== Math.round(width * scale) || el.height !== Math.round(height * scale)) {
        el.width = Math.round(width * scale);
        el.height = Math.round(height * scale);
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = getComputedStyle(el).color;
      ctx.lineWidth = 1.25;
      const settle = 0.88 - now * 0.6; // where along the width the threads have become straight
      threads.forEach((t, i) => {
        const row = (height * (i + 0.5)) / LINES;
        ctx.beginPath();
        for (let n = 0; n <= POINTS; n++) {
          const x = n / POINTS;
          const loose = Math.max(0, 1 - x / settle) ** 1.6;
          const wander = Math.sin(x * t.f * 5 + t.a + time * 0.22) * 0.62 + Math.sin(x * t.g * 4 + t.b - time * 0.16) * 0.38;
          const y = row + (height * (t.start - 0.5) * 0.9 + wander * height * 0.3 * t.size) * loose * (1 - Math.abs(row / height - 0.5) * 0.4);
          if (n) ctx.lineTo(x * width, y);
          else ctx.moveTo(0, y);
        }
        ctx.globalAlpha = i % 7 === 3 ? 0.95 : 0.3;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    };
    const tick = (at: number) => {
      frame = 0;
      if (!visible || document.hidden) return;
      // Thirty frames a second is plenty for something this slow.
      if (at - last > 32) {
        time += Math.min(0.1, (at - last) / 1000);
        last = at;
        now += (target.current - now) * 0.08;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      if (still.matches) {
        now = target.current;
        draw();
      } else if (!frame) frame = requestAnimationFrame(tick);
    };
    wake.current = run;
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) run(); });
    const sized = new ResizeObserver(draw);
    const recolour = new MutationObserver(draw);
    seen.observe(el);
    sized.observe(el);
    recolour.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", run);
    still.addEventListener("change", run);
    run();
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      sized.disconnect();
      recolour.disconnect();
      document.removeEventListener("visibilitychange", run);
      still.removeEventListener("change", run);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className={`text-accent ${className}`} />;
}
