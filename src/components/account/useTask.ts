"use client";
import { useState } from "react";
import { accountError } from "@/lib/account/errors";

/** Runs one account action at a time and turns its failure into a sentence. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await work();
      return true;
    } catch (err) {
      setError(accountError(err) ?? "");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}
