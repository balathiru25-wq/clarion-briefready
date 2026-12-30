"use client";
import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { Status, type StatusId } from "@/components/ui/Status";

// The sample message of the demo, in pieces. Where each piece ends up is what the demo's own checks decide.
interface Piece { text: string; said: boolean; from: [x: number, y: number, z: number, rx: number, ry: number, rz: number] }
const GROUPS: { status: StatusId; title: string; pieces: Piece[] }[] = [
  { status: "confirmed", title: "Confirmed", pieces: [
    { text: "A website for my bakery", said: true, from: [-20, 4, 220, 38, -30, -17] },
    { text: "Customers can order custom cakes", said: true, from: [18, 30, 120, -30, 34, 13] },
  ] },
  { status: "unclear", title: "Said, but unclear", pieces: [
    { text: "Something like the big brands", said: true, from: [27, -30, 60, 24, -44, 21] },
    { text: "Can you finish it before Pongal?", said: true, from: [-16, 12, 260, -26, 26, 9] },
    { text: "We haven’t decided the budget yet", said: true, from: [13, -6, 200, 44, 18, -24] },
  ] },
  { status: "missing", title: "Never mentioned", pieces: [
    { text: "How customers pay", said: false, from: [-22, -34, 40, 10, 50, -30] },
    { text: "Delivery or pick-up", said: false, from: [14, -22, 70, -44, -20, 28] },
  ] },
];
const TOTAL = GROUPS.reduce((n, g) => n + g.pieces.length, 0);
const STAGES = ["One message, everything at once.", "Each point finds its place.", "What is open stays open."];

/** The signature scene: the pieces of a message fly into a brief as the page moves. The brief is a real layout, so without motion it is simply there. */
export function Assemble() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const paper = useTransform(p, [0.42, 0.68], [0, 1]);
  const paperTurn = useTransform(p, [0.42, 0.72], ["translateZ(-240px) rotateX(52deg)", "translateZ(-1px) rotateX(0deg)"]);
  const turn = useTransform(p, [0, 0.7], [-13, 0]);
  const marks = useTransform(p, [0.56, 0.74], [0, 1]);
  return (
    <section ref={ref} data-tone="coral" aria-labelledby="assemble" className="pin relative z-10 h-[300svh] bg-coral text-night">
      <div className="pin-stage sticky top-0 flex h-svh min-h-[620px] flex-col overflow-hidden px-5 pt-14 pb-24 sm:px-8 sm:pt-16 lg:px-12">
        <div className="relative z-10 mx-auto grid w-full max-w-[1320px] items-end gap-x-10 gap-y-2 md:grid-cols-[1.4fr_1fr]">
          <h2 id="assemble" className="display text-[clamp(2rem,5.2vw,4.6rem)] leading-[0.92]!">A message goes in. A brief comes out.</h2>
          <p className="grid text-lg font-medium sm:text-xl">
            {STAGES.map((s, i) => <Caption key={s} p={p} i={i}>{s}</Caption>)}
          </p>
        </div>
        <div className="grid flex-1 place-items-center perspective-(--depth)">
          <motion.div style={{ rotateY: turn }} className="fly day relative w-full max-w-[860px] bg-transparent! transform-3d">
            <motion.div aria-hidden style={{ opacity: paper, transform: paperTurn }} className="fly sheet-paper absolute -inset-3 sm:-inset-7" />
            <motion.p style={{ opacity: marks }} className="fly relative mb-2 flex justify-between gap-4 text-sm text-muted sm:mb-4"><span className="display text-xl text-ink sm:text-3xl">Bakery website</span> <span>Sample brief</span></motion.p>
            <div className="relative grid gap-x-8 gap-y-2.5 transform-3d sm:gap-y-5 md:grid-cols-2">
              {GROUPS.map((g, gi) => (
                <div key={g.status} className={`transform-3d ${gi === 0 ? "md:col-span-2" : ""}`}>
                  <motion.h3 style={{ opacity: marks }} className="fly mb-1.5"><Status is={g.status}>{g.title}</Status></motion.h3>
                  <ul className={`grid gap-1.5 transform-3d sm:gap-2.5 ${gi === 0 ? "sm:grid-cols-2" : ""}`}>
                    {g.pieces.map((x, i) => <Fragment key={x.text} piece={x} p={p} order={GROUPS.slice(0, gi).reduce((n, y) => n + y.pieces.length, 0) + i} />)}
                  </ul>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function Caption({ p, i, children }: { p: MotionValue<number>; i: number; children: string }) {
  const at = [0, 0.3, 0.7][i];
  const opacity = useTransform(p, i === 0 ? [0.24, 0.3] : i === 1 ? [at, at + 0.06, 0.64, 0.7] : [at, at + 0.06], i === 0 ? [1, 0] : i === 1 ? [0, 1, 1, 0] : [0, 1]);
  return <motion.span style={{ opacity }} className="fly caption col-start-1 row-start-1">{children}</motion.span>;
}

function Fragment({ piece, p, order }: { piece: Piece; p: MotionValue<number>; order: number }) {
  const { from: [x, y, z, rx, ry, rz], said, text } = piece;
  const late = (order / TOTAL) * 0.14;
  // Loose, then level and closer, then home.
  const k = useTransform(p, [0.02 + late, 0.36 + late, 0.46 + late, 0.7 + late * 0.8], [1, 0.42, 0.42, 0]);
  const spin = useTransform(p, [0.02 + late, 0.38 + late], [1, 0]);
  const transform = useTransform([k, spin], ([a, s]: number[]) => (a === 0 ? "none" : `translate3d(${x * a}vw, ${y * a}svh, ${z * a}px) rotateX(${rx * s}deg) rotateY(${ry * s}deg) rotateZ(${rz * s}deg)`));
  return (
    <motion.li style={{ transform }} className={`fly rounded-md px-3 py-1.5 text-[14px] leading-snug sm:px-4 sm:py-3 sm:text-[17px] ${said ? "border border-line bg-raised font-serif shadow-lift" : "border border-dashed border-ink/60 bg-page font-medium"}`}>{text}</motion.li>
  );
}
