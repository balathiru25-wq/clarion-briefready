import type { Metadata } from "next";
import { ActivityPage } from "@/components/home/ActivityPage";

export const metadata: Metadata = { title: "AI activity | Brief Ready" };

export default function Page() {
  return <ActivityPage />;
}
