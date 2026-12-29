import type { Metadata } from "next";
import { SettingsPage } from "@/components/account/SettingsPage";

export const metadata: Metadata = { title: "Settings | Brief Ready" };

export default function Page() {
  return <SettingsPage />;
}
