'use client';

import { useState } from 'react';
import { addSource } from '@/shared/edits';
import { MAX_TEXT } from '@/shared/project';
import { useStore } from '@/frontend/store';
import { Button } from '@/frontend/ui/Button';

const SAMPLES = [
  ['Gym', 'Hi, we run a gym in Velachery with about 400 members. We need something modern where people can see class timings and join online. Our trainers keep changing the schedule so it should be easy. We already take UPI at the desk. Want it live before the New Year rush, not too expensive please.'],
  ['Dental clinic', 'Our dental clinic needs online appointments. Patients should pick a slot and get a reminder. Dr. Meena only works Tuesday and Thursday. We have lots of old records on paper, can that go in too? Keep it simple, most of our patients are above 50.'],
  ['Logistics company', 'We move goods between Chennai port and Bangalore, 35 trucks. Customers call all day asking where their shipment is. I want them to track it themselves. Drivers are not good with phones. We use Tally for billing and the new system must work with it. Need it fast.'],
  ['Software tool', 'Need a tool that reads supplier invoices from our email, pulls out the amounts and flags anything that looks wrong before accounts pays it. About 300 invoices a month, mostly PDFs, some are photos. It should learn over time. Finance must approve everything, nothing gets paid automatically.'],
];

export function Start() {
  const store = useStore();
  const [text, setText] = useState('');
  return (
    <div className="mx-auto grid w-full max-w-[1280px] gap-x-16 gap-y-10 px-5 py-10 sm:px-6 lg:grid-cols-[1.6fr_1fr] lg:py-16">
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) store.editAndRun((p) => addSource(p, 'request', text)); }}>
        <h1 className="max-w-[18ch] text-[clamp(1.9rem,3.6vw,2.9rem)] font-[660] leading-[1.06] tracking-[-0.028em] [font-stretch:106%]">Paste what your client sent you.</h1>
        <p className="mt-3 max-w-[52ch] text-[17px] text-[var(--muted)]">Brief Ready finds what is settled, what could be misread and what nobody has said yet.</p>
        <label htmlFor="request" className="sr-only">Client’s message</label>
        <textarea id="request" autoFocus rows={9} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder="An email, a chat message, notes from a call…" className="field mt-7 resize-y !p-5 !text-[18px]" />
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button type="submit" variant="primary" disabled={!text.trim() || store.ready === false} className="!min-h-[48px] !px-6 !text-[16px]">Analyse this request</Button>
          <span className="text-[14px] text-[var(--muted)]">Emails and phone numbers are removed before it goes to Gemini.</span>
        </div>
      </form>
      <aside className="lg:pt-[8.2rem]">
        <h2 className="font-[600]">Or try an invented request</h2>
        <ul className="mt-2">
          {SAMPLES.map(([name, body]) => (
            <li key={name} className="border-b border-[var(--border)]">
              <button type="button" onClick={() => { setText(body); document.getElementById('request')?.focus(); }} className="group w-full py-3 text-left">
                <span className="font-[580] group-hover:text-[var(--link)]">{name}</span>
                <span className="line-clamp-2 text-[14px] text-[var(--muted)]">{body}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
