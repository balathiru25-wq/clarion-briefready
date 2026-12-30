"use client";
import { useEffect } from "react";
import Link from "next/link";
import { PaperStack } from "@/components/art/PaperStack";
import { Button, buttonClass } from "@/components/ui/Button";

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center px-5 py-10 text-center">
      <PaperStack className="lost mx-auto mb-14 scale-75" />
      <h1 className="display text-[clamp(2.2rem,6vw,3.6rem)]">Brief Ready could not show this page</h1>
      <p className="mt-4 text-base leading-relaxed text-muted">Your projects are saved. Try once more, or go back to the home page.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button variant="primary" onClick={() => retry()}>Try again</Button>
        <Link href="/workspace" className={buttonClass()}>Go to your workspace</Link>
      </div>
    </main>
  );
}
