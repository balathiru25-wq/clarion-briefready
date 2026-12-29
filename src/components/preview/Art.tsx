// Our own simple drawings that stand in for photos we do not have. They take the colours of the sketch.
import type { ReactNode } from "react";
import type { Picture } from "@/lib/preview/layout";

const A = "var(--a1)", B = "var(--a2)", C = "var(--ac)", INK = "var(--fg)", BG = "var(--bg)";
const line = { fill: "none", stroke: BG, strokeWidth: 4 } as const;

/** Two people, seen from far enough away to be nobody in particular. */
const Pair = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle cx="-22" cy="-118" r="13" fill={INK} /><path d="M-42 0V-78q0-24 20-24t20 24V0Z" fill={INK} />
    <circle cx="20" cy="-110" r="12" fill={C} /><path d="M20 -98q14 0 14 26l30 72H-14L6 -72q0-26 14-26Z" fill={BG} /><path d="M12 -112q-16 30-8 92l-14 20q-6-70 10-112Z" fill={BG} opacity=".55" />
  </g>
);

const wheels = (l: number, r: number, size = 25) => [l, r].map((x) => <g key={x}><circle cx={x} cy="212" r={size} fill="#0b0c0e" /><circle cx={x} cy="212" r={size * 0.58} fill={B} /><circle cx={x} cy="212" r={size * 0.2} fill="#0b0c0e" /></g>);
const car = (body: string, glass: string, l = 112, r = 296, size?: number) => (
  <><rect width="400" height="300" fill={A} /><path d="M0 0H400V120L0 190Z" fill={B} opacity=".35" /><rect y="212" width="400" height="88" fill={INK} opacity=".16" /><ellipse cx="204" cy="238" rx="172" ry="9" fill="#000" opacity=".35" /><path d={body} fill={"var(--car)"} /><path d={glass} fill={BG} opacity=".8" /><path d="M66 184H348" stroke={C} strokeOpacity=".9" strokeWidth="3" />{wheels(l, r, size)}</>
);

const SCENES: Record<Exclude<Picture, "none">, ReactNode[]> = {
  vehicle: [
    car("M46 214V186q2-16 34-21l58-9q34-38 78-39h38q38 2 66 40l28 7q12 6 12 26v24Z", "M156 154q26-26 58-27v27ZM224 127h28q26 3 46 27h-74Z"),
    car("M42 214V188q4-17 40-22l84-7 28-32 9 3-15 29h118q48 7 54 32v23Z", "M176 157l20-24 5 2-12 22Z"),
    car("M44 214q0-46 50-46l44-4 12-50q3-10 16-10h84q14 0 19 11l18 49h22q46 4 50 50Z", "M160 158l9-39h30v39ZM210 119h36l15 39h-51Z", 104, 306, 29),
    car("M38 214l2-22q22-20 92-27 44-32 92-33 44 1 82 30l48 11q14 8 10 41Z", "M158 163q32-20 62-21v21ZM230 142q28 1 52 19l-52 2Z", 108, 302, 28),
  ],
  court: [
    <><rect width="400" height="300" fill={A} /><path d="M60 40H340V260H60ZM60 60H340M60 240H340M60 150H340M200 40V126M200 174V260M60 126H340M60 174H340M84 40V260M316 40V260" {...line} /></>,
    <><rect width="400" height="300" fill={B} /><path d="M128 110H272L372 300H28Z" fill={A} /><path d="M128 110H272L372 300H28ZM200 110V152M200 214V300M106 152H294M73 214H327" {...line} /><path d="M70 96H330V150H70Z" fill={INK} opacity=".2" /><path d="M70 96H330M70 80V176M330 80V176" stroke={INK} strokeWidth="5" /></>,
    <><rect width="400" height="300" fill={B} /><g transform="rotate(38 200 150)"><ellipse cx="170" cy="110" rx="58" ry="74" fill={BG} stroke={C} strokeWidth="11" /><path d="M130 70V150M150 50V170M170 40V180M190 50V170M210 70V150M116 90H224M114 110H226M116 130H224" stroke={A} strokeWidth="2.5" /><path d="M170 184V300" stroke={INK} strokeWidth="10" /></g><g transform="translate(296 96) rotate(24)"><path d="M-24 -44L24 -44L11 8H-11Z" fill={BG} /><path d="M-10 -44L-4 8M10 -44L4 8M-19 -24H19" stroke={A} strokeWidth="2.5" /><path d="M-12 8H12Q12 28 0 28T-12 8Z" fill={C} /></g></>,
  ],
  people: [
    <><rect width="400" height="300" fill={B} /><path d="M108 262V130a92 92 0 0 1 184 0v132" fill="none" stroke={A} strokeWidth="15" /><g fill={C}>{[[108, 140], [118, 96], [146, 62], [188, 42], [232, 46], [268, 78], [290, 122]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="15" />)}</g><rect y="256" width="400" height="44" fill={A} /><Pair x={200} y={262} /></>,
    <><rect width="400" height="300" fill={A} /><path d="M0 210L400 150V300H0Z" fill={B} /><circle cx="172" cy="158" r="56" fill="none" stroke={BG} strokeWidth="13" /><circle cx="236" cy="172" r="48" fill="none" stroke={C} strokeWidth="11" /><path d="M172 84l18 16-18 20-18-20Z" fill={BG} /></>,
    <><rect width="400" height="300" fill={INK} /><path d="M0 46Q100 96 200 52T400 58M0 92Q120 132 220 88T400 104" fill="none" stroke={B} strokeWidth="2" />{[[30, 58], [90, 74], [150, 66], [210, 50], [270, 48], [340, 62], [50, 106], [130, 114], [200, 96], [280, 88], [360, 100]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="6" fill={B} />)}<ellipse cx="200" cy="274" rx="190" ry="34" fill={A} /><g transform="rotate(-9 200 200)"><circle cx="186" cy="140" r="14" fill={B} /><path d="M166 268V182q0-26 20-26t20 26V268Z" fill={A} /><circle cx="218" cy="146" r="13" fill={C} /><path d="M218 160q14 0 14 26l46 82H190L204 186q0-26 14-26Z" fill={BG} /></g></>,
    <><rect width="400" height="300" fill={B} /><path d="M200 300L176 176M200 300L200 170M200 300L226 176" stroke={A} strokeWidth="9" /><g>{[[160, 150, 34, C], [212, 128, 38, BG], [250, 164, 31, C], [196, 180, 30, A], [150, 112, 22, BG], [252, 112, 21, A]].map(([x, y, r, c]) => <g key={`${x}${y}`}><circle cx={x as number} cy={y as number} r={r as number} fill={c as string} /><circle cx={x as number} cy={y as number} r={(r as number) * 0.45} fill={INK} opacity=".18" /></g>)}</g><path d="M176 214H226L214 256H188Z" fill={BG} /></>,
    <><rect width="400" height="300" fill={A} /><rect x="212" y="30" width="132" height="210" fill={BG} /><path d="M278 30V240M212 124H344" stroke={A} strokeWidth="7" /><path d="M212 240L120 300H330L344 240Z" fill={B} opacity=".6" /><circle cx="150" cy="112" r="16" fill={INK} /><path d="M150 128q18 0 18 34l40 138H98l34-138q0-34 18-34Z" fill={BG} /><path d="M140 100q-30 50-34 200H88Q92 150 140 100Z" fill={B} /></>,
    <><rect width="400" height="300" fill={B} /><circle cx="292" cy="104" r="44" fill={C} opacity=".75" /><path d="M0 196Q96 132 208 178T400 160V300H0Z" fill={A} /><path d="M0 248Q140 204 400 252V300H0Z" fill={INK} opacity=".75" /><Pair x={150} y={236} s={0.55} /></>,
  ],
  place: [
    <><rect width="400" height="300" fill={B} /><circle cx="290" cy="92" r="38" fill={C} /><path d="M0 220L110 96L190 190L250 130L400 250V300H0Z" fill={A} /><path d="M0 262Q200 220 400 270V300H0Z" fill={INK} opacity=".7" /></>,
    <><rect width="400" height="300" fill={A} /><path d="M50 300V150a60 60 0 0 1 120 0V300ZM230 300V150a60 60 0 0 1 120 0V300Z" fill={B} /><path d="M80 300V166a30 30 0 0 1 60 0V300Z" fill={C} /><rect y="280" width="400" height="20" fill={INK} opacity=".5" /></>,
    <><rect width="400" height="180" fill={B} /><rect y="150" width="400" height="150" fill={A} /><path d="M0 200H400M0 236H400" stroke={B} strokeWidth="3" /><path d="M150 206H262L240 232H172ZM204 84V200L264 194Z" fill={BG} /><path d="M196 104V198L150 194Z" fill={C} /></>,
  ],
  room: [
    <><rect width="400" height="300" fill={B} /><rect y="226" width="400" height="74" fill={A} /><rect x="236" y="36" width="116" height="110" fill={BG} /><path d="M294 36V146" stroke={A} strokeWidth="5" /><path d="M52 176q0-22 22-22h126q22 0 22 22v62H52Z" fill={C} /><path d="M40 194h28v52H40ZM206 194h28v52H206Z" fill={INK} /></>,
    <><rect width="400" height="300" fill={A} /><rect y="230" width="400" height="70" fill={INK} opacity=".35" /><rect x="70" y="112" width="250" height="90" rx="6" fill={INK} opacity=".6" /><path d="M60 176H330V244H60Z" fill={BG} /><rect x="84" y="156" width="84" height="32" rx="8" fill={B} /><path d="M60 204H330V244H60Z" fill={C} /></>,
    <><rect width="400" height="300" fill={B} /><path d="M200 0V60M150 104q0-44 50-44t50 44Z" stroke={INK} strokeWidth="4" fill={C} /><ellipse cx="200" cy="206" rx="126" ry="20" fill={INK} /><path d="M196 220h8v80h-8Z" fill={INK} /><path d="M84 190v110M316 190v110" stroke={A} strokeWidth="14" /></>,
  ],
  food: [
    <><rect width="400" height="300" fill={A} /><circle cx="200" cy="150" r="112" fill={BG} /><circle cx="200" cy="150" r="82" fill={B} /><path d="M150 150a50 50 0 0 1 100 0Z" fill={C} /><circle cx="180" cy="176" r="18" fill={INK} opacity=".7" /><circle cx="222" cy="178" r="13" fill={A} /></>,
    <><rect width="400" height="300" fill={B} /><rect y="220" width="400" height="80" fill={A} /><path d="M116 130H266V180q0 54-54 54H170q-54 0-54-54Z" fill={C} /><path d="M266 146q44-4 44 28t-50 28" fill="none" stroke={C} strokeWidth="13" /><ellipse cx="191" cy="130" rx="75" ry="13" fill={INK} /></>,
    <><rect width="400" height="300" fill={A} /><rect y="232" width="400" height="68" fill={INK} opacity=".4" /><path d="M96 234V170q0-54 104-54t104 54v64Z" fill={B} /><path d="M140 136l18 34M190 122l18 36M244 126l16 36" stroke={C} strokeWidth="9" /></>,
  ],
  goods: [
    <><rect width="400" height="300" fill={B} /><rect y="236" width="400" height="64" fill={A} /><path d="M164 250V136q0-18 14-26V66h44v44q14 8 14 26V250Z" fill={C} /><rect x="164" y="160" width="72" height="48" fill={BG} /></>,
    <><rect width="400" height="300" fill={A} /><path d="M112 126H288L306 262H94Z" fill={BG} /><path d="M156 150v-32a44 44 0 0 1 88 0v32" fill="none" stroke={C} strokeWidth="10" /></>,
    <><rect width="400" height="300" fill={B} /><path d="M92 144L200 98 308 144 200 192Z" fill={BG} /><path d="M92 144V232L200 282V192Z" fill={C} /><path d="M308 144V232L200 282V192Z" fill={A} /></>,
  ],
  nature: [
    <><rect width="400" height="300" fill={A} />{[[120, 90], [206, 90], [292, 90], [163, 164], [249, 164], [120, 238], [206, 238], [292, 238]].map(([x, y], i) => <path key={i} transform={`translate(${x} ${y})`} d="M0-44L38-22V22L0 44-38 22V-22Z" fill={i % 3 === 0 ? C : B} />)}</>,
    <><rect width="400" height="300" fill={B} /><path d="M200 300V120" stroke={INK} strokeWidth="6" />{[[250, 1], [206, -1], [160, 1]].map(([y, d]) => <path key={y} d={`M200 ${y}q${d * 26}-66 ${d * 112}-72q${d * -12} 68 ${d * -112} 72Z`} fill={A} />)}<circle cx="200" cy="96" r="36" fill={C} /></>,
    <><rect width="400" height="300" fill={B} /><path d="M0 232Q200 190 400 238V300H0Z" fill={A} /><path d="M192 250V160h16V250Z" fill={INK} /><circle cx="200" cy="120" r="66" fill={A} /><circle cx="236" cy="96" r="34" fill={C} opacity=".7" /></>,
  ],
};

const NAMED: [RegExp, number][] = [[/open|convert|cabrio/i, 1], [/classic|vintage|old/i, 2], [/sport|fast/i, 3], [/saloon|sedan|limo/i, 0], [/^$/, 3]];

export function Art({ picture, n, name = "", className = "" }: { picture: Picture; n: number; name?: string; className?: string }) {
  if (picture === "none") return null;
  const scenes = SCENES[picture];
  const named = picture === "vehicle" ? NAMED.find(([word]) => word.test(name))?.[1] : undefined;
  return <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={`art block w-full ${className}`}>{scenes[(named ?? Math.max(0, n)) % scenes.length]}</svg>;
}
