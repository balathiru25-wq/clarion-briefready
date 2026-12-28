'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { saveStartExample, saveStartRequest } from '@/frontend/lib/startRequest';

interface Props {
  children: ReactNode;
  primary?: boolean;
  /** Opens the finished sample brief. */
  example?: boolean;
  /** Fills in this request. */
  request?: string;
  className?: string;
}

export function StartLink({ children, primary, example, request, className = '' }: Props) {
  return (
    <Link
      href="/brief"
      onClick={() => {
        if (example) saveStartExample();
        else if (request) saveStartRequest(request);
      }}
      className={
        primary
          ? `inline-flex min-h-[52px] items-center rounded-[8px] bg-[var(--accent)] px-6 text-[17px] font-[580] text-[var(--on-accent)] transition-[background-color,transform] duration-300 hover:bg-[var(--accent-hover)] active:translate-y-px ${className}`
          : `inline-flex min-h-[44px] items-center text-[17px] font-[560] underline decoration-1 underline-offset-[6px] transition-[text-underline-offset] duration-300 hover:underline-offset-[9px] ${className}`
      }
    >
      {children}
    </Link>
  );
}
