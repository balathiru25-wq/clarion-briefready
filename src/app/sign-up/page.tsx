import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { AuthFlow } from "@/components/account/AuthFlow";

export const metadata: Metadata = { title: "Create your account | Brief Ready" };

export default function SignUpPage() {
  return (
    <AccountShell>
      <AuthFlow mode="sign-up" />
    </AccountShell>
  );
}
