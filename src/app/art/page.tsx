import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Studio } from "@/components/art/Studio";

export const metadata: Metadata = { title: "Artwork | Brief Ready", robots: { index: false } };

/** A workbench for the drawing behind the front page. It exists only while developing. */
export default function ArtPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Studio />;
}
