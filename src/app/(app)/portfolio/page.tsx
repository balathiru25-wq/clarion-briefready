import type { Metadata } from "next";
import { Portfolio } from "@/components/account/Portfolio";

export const metadata: Metadata = { title: "Portfolio | Brief Ready" };

export default function Page() {
  return <Portfolio />;
}
