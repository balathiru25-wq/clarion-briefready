'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { StoryStill } from './StoryStill';

// Three.js and GSAP load only where the moving version can run well.
const StoryLive = dynamic(() => import('./StoryLive').then((m) => m.StoryLive), { ssr: false, loading: () => <StoryStill /> });

export function Story() {
  const [live, setLive] = useState(false);

  useEffect(() => {
    const roomy = window.matchMedia('(min-width: 1024px) and (min-height: 600px)');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const gl = Boolean(document.createElement('canvas').getContext('webgl2'));
    const update = () => setLive(gl && roomy.matches && !calm.matches);
    update();
    roomy.addEventListener('change', update);
    calm.addEventListener('change', update);
    return () => {
      roomy.removeEventListener('change', update);
      calm.removeEventListener('change', update);
    };
  }, []);

  return (
    <section id="how" aria-label="How a vague request becomes a clear brief" className="scroll-mt-16">
      {live ? <StoryLive /> : <StoryStill />}
    </section>
  );
}
