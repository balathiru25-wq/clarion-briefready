import type { Metadata } from "next";
import { ClientReview } from "@/components/client/ClientReview";

export const metadata: Metadata = {
  title: "Your project preview",
  description: "Check an early version of your project and correct anything that isn't right.",
  robots: { index: false, follow: false },
};

export default function ClientPage() {
  return <ClientReview />;
}
