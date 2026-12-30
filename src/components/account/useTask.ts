"use client";
import { useRef, useState } from "react";
import { accountError } from "@/lib/account/errors";

/** Runs one account action at a time and turns its failure into a sentence. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false); // a second press can come before the button is drawn as disabled
  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
      return true;
    } catch (err) {
      setError(accountError(err) ?? "");
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}
