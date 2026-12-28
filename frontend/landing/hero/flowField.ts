// Traces every strand through a seeded flow field, once.
// On the left the field is noise. Further right each strand is pulled towards a row,
// and the rows end unevenly, like the lines of a written brief.
export const SAMPLES = 110;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(random: () => number) {
  const perm = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  const grad = (h: number, x: number, y: number) => {
    const a = (h / 256) * Math.PI * 2;
    return Math.cos(a) * x + Math.sin(a) * y;
  };
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const u = fade(xf), v = fade(yf);
    const a = grad(perm[perm[X] + Y], xf, yf), b = grad(perm[perm[X + 1] + Y], xf - 1, yf);
    const c = grad(perm[perm[X] + Y + 1], xf, yf - 1), d = grad(perm[perm[X + 1] + Y + 1], xf - 1, yf - 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface FlowLayout {
  startTop: number;
  startBottom: number;
  rowTop: number;
  rowBottom: number;
  rows: number;
  orderFrom: number;
  orderTo: number;
}

export function layoutFor(aspect: number): FlowLayout {
  return aspect < 1
    ? { startTop: -0.02, startBottom: 0.36, rowTop: 0.115, rowBottom: 0.36, rows: 6, orderFrom: 0.14, orderTo: 0.62 }
    : { startTop: -0.05, startBottom: 0.62, rowTop: 0.2, rowBottom: 0.86, rows: 9, orderFrom: 0.3, orderTo: 0.7 };
}

/** Returns x, y (height = 1), order (0 ambiguous, 1 clear) and fade for each sample of each strand. */
export function traceStrands(seed: number, lines: number, aspect: number, flow: number): Float32Array {
  const random = mulberry32(seed);
  const noise = makeNoise(random);
  const layout = layoutFor(aspect);
  const data = new Float32Array(lines * SAMPLES * 4);

  const rowGap = (layout.rowBottom - layout.rowTop) / (layout.rows - 1);
  const rowEnds = Array.from({ length: layout.rows }, (_, r) => aspect * (r === layout.rows - 1 ? 0.8 : 0.9 + random() * 0.14));

  const wildAngle = (x: number, y: number, order: number) =>
    (noise(x * 1.5, y * 1.9) * 4.4 + noise(x * 4.1 + 40, y * 4.6) * 1.5) * flow * (1 - order) ** 1.2 +
    // Keep strays from leaving over the top.
    Math.max(0, 0.04 - y) * 9;

  const strands = Array.from({ length: lines }, () => ({
    x: aspect * (-0.12 + random() * random() * 0.62),
    y: layout.startTop + random() * (layout.startBottom - layout.startTop),
    angle: (random() - 0.5) * 2.4 * flow,
    step: ((aspect * 1.35) / SAMPLES) * (0.85 + random() * 0.3),
    jitter: random() * 0.12 - 0.06,
    stray: random() < 0.16,
    rank: 0,
  }));

  // First pass: let each strand drift freely, and note the height where order takes over.
  // Handing out rows in that order keeps the sorting graceful, with a few strays crossing over.
  const arrival = strands.map((strand, i) => {
    let { x, y, angle } = strand;
    for (let s = 0; s < SAMPLES && x < aspect * (layout.orderFrom + 0.12); s++) {
      angle += (wildAngle(x, y, 0) - angle) * 0.16;
      x += Math.cos(angle) * strand.step;
      y += Math.sin(angle) * strand.step;
    }
    return { i, y: strand.stray ? random() : y };
  });
  arrival.sort((a, b) => a.y - b.y).forEach(({ i }, rank) => { strands[i].rank = rank / lines; });

  for (let i = 0; i < lines; i++) {
    const { step, jitter, rank } = strands[i];
    let { x, y, angle } = strands[i];
    const row = Math.min(layout.rows - 1, Math.floor(rank * layout.rows));
    const spread = (random() + random() - 1) * rowGap * 0.36;
    const target = layout.rowTop + row * rowGap + spread;
    const end = rowEnds[row] - random() * random() * 0.16;

    for (let s = 0; s < SAMPLES; s++) {
      const order = smooth(layout.orderFrom, layout.orderTo, x / aspect + jitter);
      const travelled = s / SAMPLES;
      const k = (i * SAMPLES + s) * 4;
      data[k] = x;
      data[k + 1] = y;
      data[k + 2] = order;
      data[k + 3] = smooth(0, 0.12, travelled) * (1 - smooth(end - 0.1, end, x));

      const pull = Math.atan2((target - y) * (0.5 + order * 9), 1) * order;
      angle += (wildAngle(x, y, order) + pull - angle) * (0.16 + order * 0.3);
      if (x < end) {
        x += Math.cos(angle) * step;
        y += Math.sin(angle) * step;
        if (order > 0.985) y += (target - y) * 0.25;
      }
    }
  }
  return data;
}
