import type { Metadata } from "next";
import { Home } from "@/components/home/Home";

export const metadata: Metadata = { title: "Workspace | Brief Ready" };

export default function WorkspacePage() {
  return <Home />;
}
