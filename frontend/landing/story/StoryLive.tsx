'use client';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef } from 'react';
import { BriefPreview, ClientMessage, Group, GROUPS, HEADING } from './content';
import { GROUP_VH } from './forms';
import { createLiquid } from './liquid';

gsap.registerPlugin(ScrollTrigger);

export function StoryLive() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const liquid = createLiquid(canvas);
    const state = { stage: 0 };

    const ctx = gsap.context(() => {
      const hidden = { opacity: 0, y: 36 };
      const shown = { opacity: 1, y: 0, ease: 'power2.out' };
      const gone = { opacity: 0, y: -36, ease: 'power2.in' };
      gsap.set('[data-clarify], [data-align]', hidden);

      // One timeline, tied to scroll, so everything plays backwards just as well.
      gsap.timeline({
        defaults: { duration: 0.08 },
        scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.8, invalidateOnRefresh: true },
      })
        .to('[data-understand]', { ...gone, stagger: 0.02 }, 0.16)
        .to(state, { stage: 1, duration: 0.24, ease: 'none', onUpdate: () => liquid.setStage(state.stage) }, 0.17)
        .to('[data-clarify]', { ...shown, stagger: 0.03 }, 0.27)
        .to('[data-clarify]', { ...gone, stagger: 0.01 }, 0.6)
        .to(state, { stage: 2, duration: 0.24, ease: 'none', onUpdate: () => liquid.setStage(state.stage) }, 0.6)
        .to('[data-align]', { ...shown, stagger: 0.04 }, 0.71)
        .to({}, { duration: 0.08 }, 0.92);
    }, root);

    const seen = new IntersectionObserver(([entry]) => liquid.setRunning(entry.isIntersecting && !document.hidden), { rootMargin: '120px' });
    seen.observe(root);
    const onVisibility = () => {
      const box = root.getBoundingClientRect();
      liquid.setRunning(!document.hidden && box.bottom > 0 && box.top < window.innerHeight);
    };
    const onMove = (e: PointerEvent) => liquid.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    document.addEventListener('visibilitychange', onVisibility);
    root.addEventListener('pointermove', onMove);
    void document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => {
      ctx.revert();
      seen.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      root.removeEventListener('pointermove', onMove);
      liquid.dispose();
    };
  }, []);

  return (
    <div ref={rootRef} className="relative h-[430vh]" data-story>
      <div className="sticky top-0 h-svh overflow-hidden">
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />

        <div className="absolute inset-0 flex flex-col justify-center px-16 pt-10">
          <h2 data-understand className={`max-w-[11ch] ${HEADING}`}>Every project begins with a conversation.</h2>
          <div data-understand className="mt-9"><ClientMessage /></div>
        </div>

        <div className="absolute inset-0">
          <h2 data-clarify className={`absolute top-[max(84px,11vh)] left-16 ${HEADING}`}>Find what was left unsaid.</h2>
          <div className="absolute bottom-[5vh] left-1/2 grid -translate-x-1/2" style={{ gridTemplateColumns: `repeat(3, max(230px, ${GROUP_VH}vh))` }}>
            {GROUPS.map((g) => (
              <div key={g.status} data-clarify className="pr-8 pl-[max(20px,9vh)]"><Group {...g} /></div>
            ))}
          </div>
        </div>

        <div className="absolute inset-y-0 right-0 flex w-[46%] flex-col justify-center pt-10 pr-16">
          <h2 data-align className={`max-w-[14ch] ${HEADING}`}>Start building with confidence.</h2>
          <div data-align className="mt-8"><BriefPreview /></div>
        </div>

        <a href="#read" className="absolute right-6 bottom-5 rounded-[6px] bg-[var(--page)]/80 px-3 py-2 text-[14px] text-[var(--muted)] underline-offset-4 hover:text-[var(--text)] hover:underline">Skip this part</a>
      </div>
    </div>
  );
}
