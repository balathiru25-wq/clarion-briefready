"use client";
import Link from "next/link";
import { comeBackHere, useAccount } from "@/lib/account/session";
import { useStore } from "@/lib/store/store";

const SYNC = { off: "", saving: "Saving to your account", saved: "Saved to your account", failed: "" };

/** Says where the projects are kept. */
export function StorageNote() {
  const { status } = useAccount();
  const { sync, syncProblem } = useStore();
  if (status === "loading") return null;
  if (status === "member") return <p role="status" className={sync === "failed" ? "text-warn" : ""}>{sync === "failed" ? syncProblem : SYNC[sync]}</p>;
  if (status === "off") return <p>Projects are stored in this browser only.</p>;
  return (
    <p>
      Projects are stored in this browser only.{" "}
      <Link href={status === "unverified" ? "/sign-in" : "/sign-up"} className="font-medium text-accent-ink underline-offset-4 hover:underline">{status === "unverified" ? "Confirm your email" : "Create a free account"}</Link> to keep them.
    </p>
  );
}

export function SignInToShare() {
  const { status } = useAccount();
  return (
    <p className="rounded-lg bg-accent-tint px-3 py-2.5 text-[15px]">
      <Link href="/sign-in" onClick={comeBackHere} className="font-medium text-accent-ink underline underline-offset-4">{status === "unverified" ? "Confirm your email" : "Sign in"}</Link> to send the client a link to this preview. Your project comes with you.
    </p>
  );
}
