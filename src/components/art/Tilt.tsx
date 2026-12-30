"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";

/** Turns an object a little towards the pointer. `far` lets the whole window steer it. Touch and reduced motion leave it still. */
export function Tilt({ degrees = 7, far = false, className = "", children }: { degrees?: number; far?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const spring = { stiffness: 140, damping: 20, mass: 0.6 };
  const x = useMotionValue(0), y = useMotionValue(0);
  const rotateY = useSpring(x, spring), rotateX = useSpring(y, spring);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const on: HTMLElement | Window = far ? window : el;
    let box: DOMRect | null = null;
    const move = (e: Event) => {
      const p = e as PointerEvent;
      box ??= far ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : el.getBoundingClientRect(); // measured once per visit
      x.set(((p.clientX - box.left) / box.width - 0.5) * 2 * degrees);
      y.set(-((p.clientY - box.top) / box.height - 0.5) * 2 * degrees);
    };
    const leave = () => {
      box = null;
      x.set(0);
      y.set(0);
    };
    const end: HTMLElement = far ? document.documentElement : el;
    on.addEventListener("pointermove", move, { passive: true });
    end.addEventListener("pointerleave", leave);
    return () => {
      on.removeEventListener("pointermove", move);
      end.removeEventListener("pointerleave", leave);
    };
  }, [degrees, far, x, y]);
  return <motion.div ref={ref} style={{ rotateX, rotateY }} className={className}>{children}</motion.div>;
}
