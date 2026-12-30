// "Chaos becoming clarity": the drawing behind the front page. See docs/design/CHAOS_BECOMING_CLARITY.md.
// Pure arithmetic on a canvas. The same seed always gives the same picture.

export interface ArtSettings {
  seed: number;
  density: number; // how full the picture is, 0.3 to 2
  speed: number;
  movement: number; // how far fragments drift, 0 to 2
  pointer: number; // how much order the pointer brings, 0 to 2
  colors: { word: string; quote: string; wrong: string };
}
export const ART: ArtSettings = { seed: 1207, density: 1, speed: 1, movement: 1, pointer: 1, colors: { word: "#f5f1e8", quote: "#c4b5fd", wrong: "#ff6547" } };

/** Small seeded generator (mulberry32). */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Fragment {
  x: number; y: number; // loose place, as a share of the picture
  angle: number; depth: number; phase: number;
  line: number; at: number; length: number; // place on the sheet, as a share of it
  kind: 0 | 1 | 2; // word, quote, wrong
  late: number;
}
export interface Sheet { x: number; y: number; w: number; h: number; tilt: number }

const LINES = 17;
export function fragments({ seed, density }: Pick<ArtSettings, "seed" | "density">): Fragment[] {
  const r = seeded(seed);
  const all: Fragment[] = [];
  const copies = Math.max(1, Math.round(density * 3)); // each place on the page has several fragments on their way to it
  for (let copy = 0; copy < copies; copy++) {
    for (let line = 0; line < LINES; line++) {
      const end = line % 5 === 4 ? 0.35 + r() * 0.25 : 0.82 + r() * 0.18; // paragraphs end short
      for (let at = 0; at < end; ) {
        const length = Math.min(0.035 + r() * r() * 0.16, end - at);
        if (length > 0.015) {
          const pick = r();
          all.push({ x: r() * 1.16 - 0.08, y: r() * 1.16 - 0.08, angle: (r() - 0.5) * 5, depth: 0.35 + r() * 0.95, phase: r() * Math.PI * 2, line, at, length, kind: pick > 0.93 ? 2 : pick > 0.8 ? 1 : 0, late: r() });
        }
        at += length + 0.018;
      }
    }
  }
  return all;
}

const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

export interface Frame { width: number; height: number; time: number; pointer: { x: number; y: number; on: number }; clarity: number; sheet: Sheet; calm?: { x: number; y: number; w: number; h: number } }

export function draw(ctx: CanvasRenderingContext2D, all: Fragment[], s: ArtSettings, f: Frame) {
  const { width: w, height: h, sheet, pointer } = f;
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = "round";
  const t = f.time * 0.00016 * s.speed;
  const cos = Math.cos(sheet.tilt), sin = Math.sin(sheet.tilt);
  const reach = Math.min(w, h) * 0.26 * s.pointer;
  const groups: [string, number][] = [[s.colors.word, 0], [s.colors.quote, 1], [s.colors.wrong, 2]];
  for (const [color, kind] of groups) {
    ctx.strokeStyle = color;
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (p.kind !== kind) continue;
      // The drift: a slow field made of a few waves, stronger for what is near.
      const drift = s.movement * p.depth;
      const field = Math.sin(p.x * 5.1 + t * 3.1 + p.phase) + Math.cos(p.y * 4.3 - t * 2.3 + p.phase * 0.6);
      const looseX = (p.x + field * 0.018 * drift) * w - (pointer.x - 0.5) * 34 * p.depth * pointer.on;
      const looseY = (p.y + Math.sin(t * 2.7 + p.phase + p.x * 4) * 0.022 * drift) * h - (pointer.y - 0.5) * 24 * p.depth * pointer.on;
      // Its line on the page.
      const px = (p.at + p.length / 2 - 0.5) * sheet.w, py = ((p.line + 0.5) / LINES - 0.5) * sheet.h;
      const homeX = sheet.x + px * cos - py * sin - (pointer.x - 0.5) * 12 * pointer.on;
      const homeY = sheet.y + px * sin + py * cos - (pointer.y - 0.5) * 8 * pointer.on;
      // Fragments that start near the sheet have already arrived. Misunderstandings come last.
      const near = 1 - Math.min(1, Math.hypot(looseX - sheet.x, (looseY - sheet.y) * 0.8) / (Math.max(w, h) * 0.62));
      const k = smooth((near * 1.25 - 0.52 - p.late * 0.32 - (kind === 2 ? 0.12 : 0)) * 2.3 + f.clarity * 3.2);
      const x = looseX + (homeX - looseX) * k, y = looseY + (homeY - looseY) * k;
      // The pointer brings order without moving anything away.
      const touch = pointer.on && reach ? smooth(1 - Math.hypot(x - pointer.x * w, y - pointer.y * h) / reach) * pointer.on : 0;
      const level = Math.max(k, touch * 0.94);
      const angle = (p.angle + Math.sin(t * 2 + p.phase) * 0.35 * drift) * (1 - level) + sheet.tilt * k;
      const long = (p.length * sheet.w * (0.55 + p.depth * 0.75)) * (1 - k) + p.length * sheet.w * k;
      const c = f.calm;
      const hush = c && x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h ? 0.42 : 1;
      ctx.globalAlpha = Math.min(1, (0.13 + p.depth * 0.27) * (1 - k) + (kind ? 0.95 : 0.6) * k + touch * 0.45 + (kind && k < 0.5 ? 0.22 : 0)) * (hush + (1 - hush) * k * 0.3);
      ctx.lineWidth = (1.2 + p.depth * 3.4) * (1 - k) + Math.max(2.2, sheet.h * 0.0115) * k;
      const dx = (Math.cos(angle) * long) / 2, dy = (Math.sin(angle) * long) / 2;
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
