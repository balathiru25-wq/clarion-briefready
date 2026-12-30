import { Compass } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";

/** Opens the example project. A plain link on purpose: the example starts with a page of its own, so it never shares memory with real projects. Inside the app it gets its own tab, so work that is still running is not cut off. */
export const DemoLink = ({ className, plain, newTab }: { className?: string; plain?: boolean; newTab?: boolean }) => (
  <a href="/demo" {...(newTab ? { target: "_blank", rel: "noreferrer" } : {})} className={plain ? className : `${buttonClass()} ${className ?? ""}`}><Compass className="size-4 text-accent-ink" aria-hidden /> See how it works{newTab && <span className="sr-only"> (opens a new tab)</span>}</a>
);
