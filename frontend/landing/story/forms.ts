// The three shapes of the liquid object. The same 12 parts take part in every stage.
// 0 Understand: loose fragments. 1 Clarify: three sorted groups. 2 Align: a checklist of six rows.
export const PARTS = 12;

export interface Part {
  at: [number, number, number];
  half: [number, number, number];
  round: number;
  color: [number, number, number];
}

const ORANGE: Part['color'] = [0.8, 0.33, 0.09];
const AMBER: Part['color'] = [0.9, 0.52, 0.24];
const PETROL: Part['color'] = [0.05, 0.36, 0.31];
const MIST: Part['color'] = [0.68, 0.76, 0.73];

const fragments: Part[] = (
  [
    [-1.12, 0.62, 0.2, 0.36], [-0.5, 1.02, -0.35, 0.26], [0.1, 0.52, 0.3, 0.46], [0.86, 0.98, -0.1, 0.24],
    [-0.72, -0.12, -0.2, 0.3], [0.02, -0.32, 0.35, 0.38], [1.2, 0.3, 0.15, 0.34], [-1.38, -0.62, 0.05, 0.2],
    [0.62, -0.62, -0.3, 0.28], [-0.3, -1.05, 0.1, 0.27], [1.32, -0.55, 0.2, 0.19], [0.42, -1.25, -0.1, 0.16],
  ] as const
).map(([x, y, z, r], i) => ({
  at: [x, y, z],
  // Uneven bodies, so nothing in the first stage looks finished.
  half: [r * (0.12 + 0.3 * ((i * 7) % 5) / 5), r * 0.32 * ((i * 3) % 4) / 4, r * 0.2],
  round: r * 0.84,
  color: i % 5 === 2 ? PETROL : i % 3 === 0 ? AMBER : ORANGE,
}));

const GROUP_GAP = 1.75;
const groups: Part[] = Array.from({ length: PARTS }, (_, i) => {
  const group = i % 3;
  const step = Math.floor(i / 3);
  return {
    at: [(group - 1) * GROUP_GAP, 0.87 - step * 0.58, 0],
    half: group === 0 ? [0.2, 0.04, 0.04] : [0, 0, 0],
    round: group === 1 ? 0.25 - step * 0.02 : 0.2,
    color: [PETROL, ORANGE, MIST][group],
  };
});

// Even parts are the tick boxes, odd parts the lines of the brief.
const LENGTHS = [0.92, 0.7, 0.86, 0.56, 0.8, 0.42];
const checklist: Part[] = Array.from({ length: PARTS }, (_, i) => {
  const row = Math.floor(i / 2);
  const y = 1.12 - row * 0.45;
  const length = LENGTHS[row];
  return i % 2 === 0
    ? { at: [-1.2, y, 0], half: [0.08, 0.08, 0.1], round: 0.06, color: row === 5 ? ORANGE : PETROL }
    : { at: [-0.82 + length, y, 0], half: [length - 0.09, 0.05, 0.1], round: 0.07, color: PETROL };
});

export const FORMS = [fragments, groups, checklist];
/** How far neighbouring parts melt into each other, per stage. */
export const MELT = [0.38, 0.12, 0.015];
/** Where the object sits: x in screen heights, y in object units. */
export const SEAT: [number, number][] = [[0.36, 0], [0, 0.24], [-0.34, 0]];
/** Distance between the three groups as a share of the screen height, so the captions line up. */
export const FOCAL = 1.9;
export const DISTANCE = 9.8;
export const GROUP_VH = (GROUP_GAP * FOCAL * 100) / DISTANCE;
