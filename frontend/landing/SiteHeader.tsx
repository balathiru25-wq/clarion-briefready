'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Wordmark } from '@/frontend/brand/StatusLine';

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  const link = 'hidden min-h-[44px] items-center text-[15px] font-[540] underline-offset-[6px] hover:underline sm:inline-flex';
  return (
    <header className={`fixed inset-x-0 top-0 z-30 flex h-16 items-center justify-between px-5 transition-colors duration-300 sm:px-10 lg:px-16 ${scrolled ? 'bg-[var(--page)] shadow-[0_1px_0_var(--border)]' : ''}`}>
      <Link href="/" aria-label="Clarion home" className="inline-flex min-h-[44px] items-center"><Wordmark /></Link>
      <nav aria-label="Main" className="flex items-center gap-7">
        <a href="#how" className={link}>How it works</a>
        <a href="#read" className={link}>Try a sample</a>
        <Link href="/brief" className="inline-flex min-h-[44px] items-center rounded-[8px] bg-[var(--accent)] px-4 text-[15px] font-[560] text-[var(--on-accent)] transition-colors duration-300 hover:bg-[var(--accent-hover)]">Open Clarion</Link>
      </nav>
    </header>
  );
}
