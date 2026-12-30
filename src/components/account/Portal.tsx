"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PaperStack } from "@/components/art/PaperStack";
import { Tilt } from "@/components/art/Tilt";
import { useAccount } from "@/lib/account/session";

const KEY = "briefready:way-in-opened";
const quiet = () => () => undefined;
/** Straight to the form: the visitor opened it before, asked for it in the address, or prefers no motion. */
const direct = () => {
  try {
    return window.location.hash === "#form" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || sessionStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
};

/** The way in: a stack of paper that opens into the form. The form itself is untouched by this and never moves once it is there. */
export function Portal({ always, children }: { always?: boolean; children: ReactNode }) {
  const { status } = useAccount();
  const creating = usePathname() === "/sign-up";
  const skip = useSyncExternalStore(quiet, direct, () => false);
  const [opened, setOpened] = useState<"" | "slowly" | "at once">("");
  const form = useRef<HTMLDivElement>(null);
  // Somebody halfway through signing up sees their next step, not a closed door.
  const open = always || skip || opened !== "" || status === "unverified" || status === "member";
  const go = (how: "slowly" | "at once") => {
    setOpened(how);
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      // Private windows may refuse. The form opens all the same.
    }
  };
  useEffect(() => {
    if (opened) form.current?.focus({ preventScroll: true });
  }, [opened]);

  return (
    <div className="portal" data-open={open || undefined} data-slowly={opened === "slowly" || undefined}>
      {!open && (
        <div className="portal-door">
          <h1 className="display text-center text-[clamp(2.4rem,6.4vw,5rem)] leading-[0.95]!">{creating ? "Create your account" : "Log in to Brief Ready"}</h1>
          <button type="button" onClick={() => go("slowly")} className="portal-open group">
            <Tilt degrees={12} far className="transform-3d"><PaperStack className="portal-stack" /></Tilt>
            <span className="cta cta-pink mt-10 sm:mt-12">{creating ? "Create account" : "Log in"}</span>
          </button>
          <div className="flex flex-wrap items-center justify-center gap-x-7 text-[15px]">
            <button type="button" onClick={() => go("at once")} className="min-h-11 text-muted underline-offset-4 hover:text-ink hover:underline">Go straight to the form</button>
            <Link href="/workspace" className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline">Continue as Guest</Link>
          </div>
        </div>
      )}
      <div className="portal-inside" inert={!open}>
        <div aria-hidden className="portal-leaves"><PaperStack open={open} /></div>
        <div ref={form} tabIndex={-1} id="form" className="portal-sheet day">{children}</div>
      </div>
    </div>
  );
}
