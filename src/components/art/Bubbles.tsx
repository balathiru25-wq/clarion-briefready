"use client";
import { useEffect, useRef } from "react";
import type { Cast, Talk } from "./talk";

/** Speech bubbles in real 3D. They run only while on screen, stand still when motion is not wanted, and the 3D code is fetched after the page is there. "open" falls into order as the page leaves it, "close" as the page reaches it. */
export function Bubbles({ cast = "open", className = "" }: { cast?: Cast; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0.5, y: 0.5, on: false };
    let scene: Talk | null = null, gone = false, seen = false, frame = 0, last = 0, top = 0, width = 0, height = 0;
    const clarity = () => {
      if (still.matches) return cast === "close" ? 1 : 0;
      if (!height) return 0;
      return cast === "open" ? (window.scrollY - top) / (height * 0.7) : (window.scrollY + window.innerHeight - top - height * 0.35) / (height * 0.75);
    };
    const paint = (passed: number) => scene?.draw(passed, Math.min(1, Math.max(0, clarity())), pointer);
    const loop = (now: number) => {
      paint(now - last);
      last = now;
      frame = requestAnimationFrame(loop);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      const on = seen && !still.matches && !document.hidden;
      canvas.dataset.running = String(on);
      if (!scene || !width) return;
      if (on) {
        last = performance.now();
        frame = requestAnimationFrame(loop);
      } else {
        if (still.matches) scene.settle();
        paint(0);
      }
    };
    const size = new ResizeObserver(() => {
      const box = canvas.getBoundingClientRect();
      if (!box.width) return;
      top = box.top + window.scrollY;
      width = canvas.offsetWidth;
      height = canvas.offsetHeight;
      scene?.resize(width, height);
      if (still.matches) scene?.settle();
      paint(0);
    });
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    const at = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = (e.clientX - box.left) / box.width;
      pointer.y = (e.clientY - box.top) / box.height;
    };
    const move = (e: PointerEvent) => { if (e.pointerType !== "touch" && seen) { at(e); pointer.on = true; } };
    const press = (e: PointerEvent) => { if (seen && !still.matches) { at(e); scene?.poke(pointer.x, pointer.y); } };
    const leave = () => { pointer.on = false; };
    size.observe(canvas);
    watch.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", press, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", run);
    still.addEventListener("change", run);
    void import("./talk").then(({ talk }) => {
      if (gone) return;
      scene = talk(canvas, cast);
      if (width) scene.resize(width, height);
      run();
    }).catch(() => undefined); // Without WebGL the page is complete, only without the bubbles.
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      watch.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", press);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", run);
      still.removeEventListener("change", run);
      scene?.dispose();
    };
  }, [cast]);
  return <canvas ref={ref} aria-hidden className={`block size-full ${className}`} />;
}
