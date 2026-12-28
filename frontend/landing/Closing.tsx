'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Wordmark } from '@/frontend/brand/StatusLine';
import { saveStartRequest } from '@/frontend/lib/startRequest';
import { MAX_MESSAGE_LENGTH } from '@/shared/types';
import { HEADING } from './story/content';

export function Closing() {
  const router = useRouter();
  const [text, setText] = useState('');

  return (
    <>
      <section className="px-5 py-24 sm:px-10 lg:px-16 lg:py-36">
        <div className="mx-auto max-w-[1360px]">
          <h2 className={`max-w-[15ch] ${HEADING}`}>Paste the message you just got.</h2>
          <form
            className="mt-10 max-w-[860px] lg:ml-auto"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) saveStartRequest(text.trim());
              router.push('/brief');
            }}
          >
            <label htmlFor="closing-request" className="text-[16px] font-[600]">Client message</label>
            <textarea
              id="closing-request"
              rows={4}
              maxLength={MAX_MESSAGE_LENGTH}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Need a website for my shop, something simple…"
              className="mt-3 block w-full resize-y border-b-2 border-[var(--text)] bg-transparent py-3 text-[clamp(1.25rem,2vw,1.75rem)] leading-[1.45] outline-none placeholder:text-[var(--muted)] focus-visible:border-[var(--link)]"
            />
            <button type="submit" className="mt-7 inline-flex min-h-[52px] items-center rounded-[8px] bg-[var(--accent)] px-6 text-[17px] font-[580] text-[var(--on-accent)] transition-[background-color,transform] duration-300 hover:bg-[var(--accent-hover)] active:translate-y-px">Review this message</button>
          </form>
        </div>
      </section>
      <footer className="flex flex-wrap items-center justify-between gap-x-10 gap-y-3 border-t border-[var(--border)] px-5 py-8 text-[15px] text-[var(--muted)] sm:px-10 lg:px-16">
        <Wordmark className="text-[var(--text)]" />
        <p>Prototype by Team Clarion, Chennai Institute of Technology</p>
      </footer>
    </>
  );
}
