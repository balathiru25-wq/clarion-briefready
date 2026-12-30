import type { Metadata } from "next";
import { Demo } from "@/components/demo/Demo";

export const metadata: Metadata = { title: "See how it works | Brief Ready", description: "Explore an example project: a bakery website request, its open questions, a preview to correct and the brief." };

export default function DemoPage() {
  return <Demo />;
}
