"use client";
import { inDemo } from "@/lib/demo/mode";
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
      Your projects are saved in this browser.{" "}
      <Link href={status === "unverified" ? "/sign-in" : "/sign-up"} className="font-medium text-accent-ink underline-offset-4 hover:underline">{status === "unverified" ? "Confirm your email" : "Create a free account"}</Link> to access them on other devices.
    </p>
  );
}

export function SignInToShare() {
  const { status } = useAccount();
  if (inDemo()) return <p className="text-sm text-muted">In your own projects, an account also lets you send this as a link the client can answer.</p>;
  return (
    <p className="rounded-lg bg-accent-tint px-3 py-2.5 text-[15px]">
      <Link href="/sign-in" onClick={comeBackHere} className="font-medium text-accent-ink underline underline-offset-4">{status === "unverified" ? "Confirm your email" : "Sign in"}</Link> to send your client a link they can answer. The link belongs to an account, so only you can change what it shows. Your work here is kept and comes with you.
    </p>
  );
}
