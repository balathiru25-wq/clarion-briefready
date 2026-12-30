import Link from "next/link";
import { PaperStack } from "@/components/art/PaperStack";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center px-5 py-10 text-center">
      <PaperStack className="lost mx-auto mb-14 scale-75" />
      <h1 className="display text-[clamp(2.4rem,7vw,4rem)]">There is no page here</h1>
      <p className="mt-4 text-base text-muted">The address may be mistyped, or the page has moved.</p>
      <div className="mt-5"><Link href="/workspace" className={buttonClass("primary")}>Go to your workspace</Link></div>
    </main>
  );
}
