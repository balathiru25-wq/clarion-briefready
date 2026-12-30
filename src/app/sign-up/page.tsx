import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/AccountShell";
import { AuthFlow } from "@/components/account/AuthFlow";

export const metadata: Metadata = { title: "Create your account | Brief Ready" };

export default function SignUpPage() {
  return (
    <AccountShell>
      <AuthFlow mode="sign-up" />
      <Link href="/privacy" className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-accent-ink underline-offset-4 hover:underline">What happens to client messages</Link>
    </AccountShell>
  );
}
