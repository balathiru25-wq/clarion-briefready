import { HEADING } from './story/content';

const QUESTIONS = [
  ['Is this using a live AI model?', 'Not yet. This prototype reads requests with built-in rules, so its wording is limited. The AI model plugs into the same place, and the same checks will run on whatever it says.'],
  ['Who is it for?', 'Freelancers and small agencies who get a two-line message and have to turn it into a website the client recognises. Clients can answer the questions themselves.'],
  ['What if the client does not know the answer?', 'They can say they are not sure. Clarion marks the decision as open and keeps it in the brief, instead of guessing.'],
  ['Where is my brief saved?', 'In this browser only. Clearing your browser data removes it, so download a PDF or copy the brief when you finish.'],
];

export function Questions() {
  return (
    <section className="bg-[var(--panel)] px-5 py-24 sm:px-10 lg:px-16 lg:py-32">
      <div className="mx-auto grid max-w-[1360px] gap-x-20 gap-y-10 lg:grid-cols-[1fr_1.6fr]">
        <h2 className={`max-w-[10ch] ${HEADING}`}>Fair questions.</h2>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="group border-b border-[var(--border)]">
              <summary className="flex min-h-[72px] cursor-pointer list-none items-center justify-between gap-6 py-4 text-[20px] font-[580] [&::-webkit-details-marker]:hidden">
                {question}
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="shrink-0 transition-transform duration-300 group-open:rotate-45"><path d="M8 1v14M1 8h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </summary>
              <p className="max-w-[62ch] pb-7 text-[17px] leading-relaxed text-[var(--muted)]">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
