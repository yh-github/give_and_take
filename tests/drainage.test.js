import { describe, it, expect } from 'vitest';
import { drain, traceBrooks } from '../src/logic/drainage.ts';

// A valley that falls to the south, with its floor along the middle column and a hollow half way down
const [cols, rows] = [21, 40];
const heights = new Float32Array(cols * rows);
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) heights[r * cols + c] = (rows - r) * 5 + Math.abs(c - 10) * 4;
heights[20 * cols + 10] -= 60;
const outlet = new Uint8Array(cols * rows);
for (let c = 0; c < cols; c++) outlet[(rows - 1) * cols + c] = 1;
const flow = drain({ cell: 1, cols, rows, heights }, outlet, new Uint8Array(cols * rows).fill(1));

describe('drainage', () => {
  it('brings all the rain to the outlet, through the hollow', () => {
    let total = 0;
    for (let i = 0; i < outlet.length; i++) if (outlet[i]) total += flow.area[i];
    expect(total).toBe(cols * rows);
    expect(flow.area[(rows - 2) * cols + 10]).toBeGreaterThan(cols * rows * 0.6);
  });

  it('gathers a brook on the valley floor', () => {
    const [main] = traceBrooks(flow, 60, 5);
    expect(outlet[main[main.length - 1]]).toBe(1);
    expect(main.slice(-15).every((i) => i % cols === 10)).toBe(true);
  });

  it('ends every brook on an outlet or on a brook before it', () => {
    const seen = new Set();
    for (const line of traceBrooks(flow, 12, 3)) {
      const end = line[line.length - 1];
      expect(outlet[end] === 1 || seen.has(end)).toBe(true);
      line.forEach((i) => seen.add(i));
    }
  });
});
