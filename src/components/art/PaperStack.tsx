import type { ReactNode } from "react";

/** Three sheets with a fold, lit from the top left. The way in opens it, and the front page ends with it. */
export function PaperStack({ open, children, className = "" }: { open?: boolean; children?: ReactNode; className?: string }) {
  return (
    <div aria-hidden className={`stack transform-3d ${open ? "is-open" : ""} ${className}`}>
      <Leaf className="leaf-3" tone="#ff6547"><i style={{ width: "62%" }} /><i style={{ width: "40%" }} /></Leaf>
      <Leaf className="leaf-2" tone="#c4b5fd"><i style={{ width: "76%" }} /><i style={{ width: "88%" }} /><i style={{ width: "52%" }} /></Leaf>
      <Leaf className="leaf-1" tone="#fffdf8">
        {children ?? (
          <>
            <svg viewBox="0 0 20 20" className="mb-3 size-12 text-coral" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 5c4 0 4 5 8 5h8M2 15c4 0 4-5 8-5" /></svg>
            <i style={{ width: "84%" }} /><i style={{ width: "92%" }} /><b style={{ width: "58%" }} /><i style={{ width: "80%" }} /><i style={{ width: "44%" }} />
            <span className="mt-auto flex items-center gap-2"><svg viewBox="0 0 24 24" className="size-7" aria-hidden><rect width="24" height="24" rx="6" fill="#2c6432" /><path d="m6.500 12.500 3.600 3.600 7.400-8" fill="none" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg><i style={{ width: "34%" }} /></span>
          </>
        )}
      </Leaf>
    </div>
  );
}

const Leaf = ({ className, tone, children }: { className: string; tone: string; children: ReactNode }) => (
  <div className={`leaf ${className}`} style={{ "--leaf": tone } as React.CSSProperties}><div className="leaf-face">{children}</div></div>
);
