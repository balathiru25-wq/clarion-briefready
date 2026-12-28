// Phones, reduced motion and browsers without WebGL2 get the same story with still pictures.
import Image from 'next/image';
import { BriefPreview, ClientMessage, Group, GROUPS, HEADING } from './content';

function Still({ name }: { name: 'understand' | 'clarify' | 'align' }) {
  return <Image src={`/story/${name}.webp`} alt="" width={name === 'clarify' ? 760 : 640} height={name === 'clarify' ? 560 : 580} sizes="(max-width: 1023px) 100vw, 50vw" className="h-auto w-full" />;
}

export function StoryStill() {
  return (
    <div className="mx-auto max-w-[1240px] space-y-24 px-5 py-24 sm:px-10">
      <div className="grid items-center gap-8 lg:grid-cols-2">
        <Still name="understand" />
        <div><h2 className={HEADING}>Every project begins with a conversation.</h2><div className="mt-7"><ClientMessage /></div></div>
      </div>
      <div>
        <h2 className={HEADING}>Find what was left unsaid.</h2>
        <div className="mx-auto max-w-[640px]"><Still name="clarify" /></div>
        <div className="mt-6 grid gap-8 sm:grid-cols-3">{GROUPS.map((g) => <Group key={g.status} {...g} />)}</div>
      </div>
      <div className="grid items-center gap-8 lg:grid-cols-2">
        <Still name="align" />
        <div><h2 className={HEADING}>Start building with confidence.</h2><div className="mt-7"><BriefPreview /></div></div>
      </div>
    </div>
  );
}
