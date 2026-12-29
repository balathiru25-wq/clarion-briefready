import Link from "next/link";
import { Play } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";

export const DemoLink = ({ children = "Demo", className = "" }: { children?: string; className?: string }) => (
  <Link href="/demo" className={`${buttonClass()} ${className}`}><Play className="size-4 text-accent-ink" aria-hidden /> {children}</Link>
);
