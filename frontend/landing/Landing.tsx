import type { SampleRead } from '@/shared/types';
import { ChangeDemo } from './ChangeDemo';
import { Closing } from './Closing';
import { Hero } from './hero/Hero';
import { Questions } from './Questions';
import { ReadDemo } from './ReadDemo';
import { Roles } from './Roles';
import { SiteHeader } from './SiteHeader';
import { Story } from './story/Story';

export function Landing({ samples }: { samples: SampleRead[] }) {
  return (
    <div className="theme-light bg-[var(--page)] text-[var(--text)]">
      <SiteHeader />
      <main>
        <Hero />
        <Story />
        <ReadDemo samples={samples} />
        <ChangeDemo />
        <Roles />
        <Questions />
        <Closing />
      </main>
    </div>
  );
}
