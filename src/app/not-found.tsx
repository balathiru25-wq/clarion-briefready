import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-5 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">There is no page here</h1>
      <p className="mt-2 text-[15px] text-muted">The address may be mistyped, or the page has moved.</p>
      <div className="mt-5"><Link href="/workspace" className={buttonClass("primary")}>Go to your workspace</Link></div>
    </main>
  );
}
