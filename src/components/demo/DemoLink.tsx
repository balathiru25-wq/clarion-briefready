import Link from "next/link";
import { Play } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";

export const DemoLink = ({ children = "Demo", className = "", short }: { children?: string; className?: string; short?: boolean }) => (
  <Link href="/demo" className={`${buttonClass()} ${className}`}><Play className="size-4 text-accent-ink" aria-hidden /> <span className={short ? "max-sm:sr-only" : ""}>{children}</span></Link>
);
