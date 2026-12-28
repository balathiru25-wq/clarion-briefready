import { expect, it } from 'vitest';
import { SAMPLES, layoutFor, traceStrands } from '@/frontend/landing/hero/flowField';

it('draws the same artwork from the same seed, and a different one from another', () => {
  const a = traceStrands(7, 60, 1.6, 1);
  expect(traceStrands(7, 60, 1.6, 1)).toEqual(a);
  expect(traceStrands(8, 60, 1.6, 1)).not.toEqual(a);
  expect(a.every(Number.isFinite)).toBe(true);
});

it('ends every strand on a row', () => {
  const lines = 200, aspect = 1.6;
  const data = traceStrands(3, lines, aspect, 1);
  const { rowTop, rowBottom, rows } = layoutFor(aspect);
  const gap = (rowBottom - rowTop) / (rows - 1);
  let settled = 0;
  for (let i = 0; i < lines; i++) {
    const y = data[(i * SAMPLES + SAMPLES - 1) * 4 + 1];
    const row = Math.round((y - rowTop) / gap);
    if (Math.abs(y - rowTop - row * gap) < gap * 0.4) settled++;
  }
  expect(settled / lines).toBeGreaterThan(0.9);
});
