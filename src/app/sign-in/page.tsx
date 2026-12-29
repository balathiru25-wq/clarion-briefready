import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { AuthFlow } from "@/components/account/AuthFlow";

export const metadata: Metadata = { title: "Sign in | Brief Ready" };

export default function SignInPage() {
  return (
    <AccountShell>
      <AuthFlow mode="sign-in" />
    </AccountShell>
  );
}
