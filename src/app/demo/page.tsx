import type { Metadata } from "next";
import { Demo } from "@/components/demo/Demo";

export const metadata: Metadata = { title: "Demo | Brief Ready", description: "A short walk through Brief Ready with an example project." };

export default function DemoPage() {
  return <Demo />;
}
