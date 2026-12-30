import type { Metadata } from "next";
import { AccountShell } from "@/components/account/AccountShell";
import { AuthFlow } from "@/components/account/AuthFlow";

export const metadata: Metadata = { title: "Reset your password | Brief Ready" };

export default function ForgotPasswordPage() {
  return (
    <AccountShell open>
      <AuthFlow mode="forgot" />
    </AccountShell>
  );
}
