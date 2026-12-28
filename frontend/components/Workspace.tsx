"use client";

import { useState } from "react";
import type { ExtractResponse } from "@/shared/api";
import { extractProject } from "@/frontend/api";
import { RequestForm } from "./RequestForm";
import { Review } from "./Review";

export function Workspace() {
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(message: string) {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      setResult(await extractProject(message));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold">Exactly What You Asked For</h1>
      <p className="mt-2 text-neutral-700">Paste a client&apos;s message to see what is clear and what is missing.</p>
      <RequestForm loading={loading} onSubmit={submit} />
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      {result && <Review {...result} />}
    </main>
  );
}
