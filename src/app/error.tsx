"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/Button";

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-5">
      <h1 className="text-2xl font-semibold tracking-tight">Brief Ready could not show this page</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">Your projects are saved. Try once more, or go back to the home page.</p>
      <div className="mt-5 flex gap-2">
        <Button variant="primary" onClick={() => retry()}>Try again</Button>
        <Link href="/workspace" className={buttonClass()}>Go to your workspace</Link>
      </div>
    </main>
  );
}
