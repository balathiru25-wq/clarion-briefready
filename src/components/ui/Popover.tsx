"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  label: string; // names the panel for screen readers
  button: (props: { onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "dialog" }) => ReactNode;
  className?: string;
  children: (close: () => void) => ReactNode;
}

/** A small panel attached to a button. It closes with Escape, a click elsewhere, or when focus leaves it. */
export function Popover({ label, button, className = "right-0 w-64", children }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      {button({ onClick: () => setOpen(!open), "aria-expanded": open, "aria-haspopup": "dialog" })}
      {open && (
        <div role="dialog" aria-label={label} className={`absolute top-full z-50 mt-1.5 max-h-[min(36rem,calc(100dvh-5rem))] overflow-y-auto rounded-xl border border-line bg-raised shadow-pop ${className}`}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

export const menuItem = "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors hover:bg-panel sm:min-h-9";
