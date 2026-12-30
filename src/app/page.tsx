import type { Viewport } from "next";
import { Landing } from "@/components/landing/Landing";
import { lab, notThat } from "@/lib/demo/landing";

export const viewport: Viewport = { themeColor: "#08362a" };

/** The samples are worked out while the site is built, by the same rules the app uses. */
export default function HomePage() {
  return <Landing lab={lab()} story={notThat()} />;
}
