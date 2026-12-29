import type { ReactNode } from "react";

const widths = { text: "max-w-[760px]", wide: "max-w-[1120px]", full: "max-w-[1400px]" };

export function Page({ title, intro, actions, width = "wide", children }: { title: string; intro?: ReactNode; actions?: ReactNode; width?: keyof typeof widths; children: ReactNode }) {
  return (
    <div className={`mx-auto w-full px-4 pt-6 pb-16 sm:px-6 sm:pt-8 lg:px-8 ${widths[width]}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 print:hidden">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
          {intro && <p className="mt-1.5 max-w-[62ch] text-[15px] leading-relaxed text-muted">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="mt-6 sm:mt-7">{children}</div>
    </div>
  );
}

export const Heading = ({ id, children, aside }: { id?: string; children: ReactNode; aside?: ReactNode }) => (
  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
    <h2 id={id} className="scroll-mt-20 text-[17px] font-semibold tracking-[-0.01em]">{children}</h2>
    {aside}
  </div>
);
