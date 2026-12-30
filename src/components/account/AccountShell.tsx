import Link from "next/link";
import type { ReactNode } from "react";
import { DemoLink } from "@/components/demo/DemoLink";
import { Brand } from "@/components/ui/Brand";
import { Portal } from "./Portal";
import "./portal.css";
import "@/components/landing/landing.css";

export function AccountShell({ wide, open, children }: { wide?: boolean; open?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-h-dvh flex-col ${wide ? "" : "night"}`}>
      <header>
        <div className="flex h-16 items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="Brief Ready, home" className="rounded-md py-2"><Brand /></Link>
          <DemoLink plain className="mr-5 ml-auto inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-[15px] font-medium text-muted hover:text-ink max-sm:hidden" />
          <Link href="/workspace" className="inline-flex min-h-11 items-center rounded-md px-1 text-[15px] font-medium underline-offset-4 hover:underline">Go to workspace</Link>
        </div>
      </header>
      <main className={wide ? "mx-auto w-full max-w-[820px] px-4 py-8 sm:px-6 sm:py-14" : "relative grid flex-1 overflow-x-clip px-4 pt-2 pb-10 sm:px-6"}>
        {wide ? <div className="sheet-paper px-5 py-8 sm:px-14 sm:py-14">{children}</div> : <Portal always={open}>{children}</Portal>}
      </main>
    </div>
  );
}
