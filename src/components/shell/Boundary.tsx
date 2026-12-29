"use client";
import type { ReactNode } from "react";
import { catchError, type ErrorInfo } from "next/error";
import { Button } from "@/components/ui/Button";

/** One part of the app can fail without taking the rest with it. */
export const Boundary = catchError(function Failed({ title }: { title: string; children?: ReactNode }, { reset }: ErrorInfo) {
  return (
    <div role="alert" className="mx-auto max-w-[560px] space-y-3 px-4 py-16 sm:px-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-[15px] leading-relaxed text-muted">Your projects are saved and the rest of Brief Ready still works. Open this part again, or reload the page if that does not help.</p>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => reset()}>Open it again</Button>
        <Button onClick={() => window.location.reload()}>Reload the page</Button>
      </div>
    </div>
  );
});
