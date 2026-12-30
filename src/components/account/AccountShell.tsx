import Link from "next/link";
import type { ReactNode } from "react";
import { DemoLink } from "@/components/demo/DemoLink";
import { Brand } from "@/components/ui/Brand";

export function AccountShell({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-raised">
        <div className="flex h-14 items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Brief Ready, home" className="rounded-md py-2"><Brand /></Link>
          <DemoLink plain className="mr-4 ml-auto inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-sm font-medium text-muted hover:text-ink max-sm:hidden" />
          <Link href="/workspace" className="inline-flex min-h-11 items-center rounded-md px-1 text-sm font-medium text-accent-ink underline-offset-4 hover:underline">Go to workspace</Link>
        </div>
      </header>
      <main className={`mx-auto px-4 py-10 sm:px-6 ${wide ? "max-w-[720px]" : "max-w-[440px] sm:py-[10vh]"}`}>{children}</main>
    </div>
  );
}
