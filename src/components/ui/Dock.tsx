"use client";
import { createContext, useContext, useRef, type ReactNode, type RefObject } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import type { LucideIcon } from "lucide-react";

const Pointer = createContext<{ x: MotionValue<number>; box: RefObject<HTMLElement | null> } | null>(null);
const AWAY = -10_000;

/** The way around, at the bottom of the screen. Icons near the pointer grow. Every place has its name under it. */
export function Dock({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  const x = useMotionValue(AWAY);
  const box = useRef<HTMLElement>(null);
  return (
    <nav
      ref={box}
      aria-label={label}
      onPointerMove={(e) => e.pointerType === "mouse" && x.set(e.clientX - box.current!.getBoundingClientRect().left)}
      onPointerLeave={() => x.set(AWAY)}
      className={`fixed bottom-[calc(0.625rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100vw-0.75rem)] -translate-x-1/2 items-stretch gap-0.5 rounded-[22px] border border-line bg-raised p-1 shadow-pop transition-colors duration-300 sm:gap-1 sm:p-1.5 print:hidden ${className}`}
    >
      <Pointer value={{ x, box }}>{children}</Pointer>
    </nav>
  );
}

export const dockItem = (current: boolean) =>
  `group relative flex min-h-13 min-w-11 flex-col items-center justify-end gap-1 rounded-[17px] px-1.5 pt-1.5 pb-1.5 text-[11px] leading-none font-medium whitespace-nowrap transition-colors sm:min-w-17 sm:px-2.5 sm:text-xs ${current ? "bg-accent-tint text-accent-ink" : "text-muted hover:text-ink"}`;

export function DockIcon({ icon: Icon }: { icon: LucideIcon }) {
  const dock = useContext(Pointer)!;
  const ref = useRef<HTMLSpanElement>(null);
  const calm = useReducedMotion();
  const size = useTransform(dock.x, (x) => {
    const el = ref.current?.parentElement;
    if (!el || x === AWAY || calm) return 1;
    const away = Math.abs(x - el.offsetLeft - el.offsetWidth / 2) / 92;
    return away > 1 ? 1 : 1 + 0.62 * Math.cos((away * Math.PI) / 2) ** 2;
  });
  const scale = useSpring(size, { stiffness: 420, damping: 26, mass: 0.4 });
  const y = useTransform(scale, (s) => (1 - s) * 9);
  return <motion.span ref={ref} style={{ scale, y }} className="origin-bottom group-active:brightness-90"><Icon className="size-5 sm:size-[22px]" strokeWidth={1.9} aria-hidden /></motion.span>;
}
