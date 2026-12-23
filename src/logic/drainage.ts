/**
 * Where water runs on a height grid. Rain falls evenly on the slopes, every cell drains to its lowest neighbour,
 * and where enough of it comes together there is a brook. Hollows without a way out are filled to their rim first.
 */
import type { HeightGrid } from './terrain.ts';

export interface Drainage {
  /** The cell each cell drains into; -1 at an outlet and on dry ground that was left out. */
  down: Int32Array;
  /** Number of cells that drain through each cell, itself included. */
  area: Float32Array;
}

/** `outlet` cells take in water and pass none on. Only cells that can reach one, over `inside` cells, are drained. */
export function drain({ cols, rows, heights }: HeightGrid, outlet: Uint8Array, inside: Uint8Array): Drainage {
  const size = cols * rows;
  const down = new Int32Array(size).fill(-1);
  const area = new Float32Array(size);
  const full = new Float64Array(size).fill(NaN);
  const heap: number[] = [];
  const push = (i: number) => {
    let at = heap.length;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (full[heap[up]] <= full[i]) break;
      heap[at] = heap[up];
      at = up;
    }
    heap[at] = i;
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    let at = 0;
    while (heap.length > 0) {
      let next = at * 2 + 1;
      if (next + 1 < heap.length && full[heap[next + 1]] < full[heap[next]]) next++;
      if (next >= heap.length || full[heap[next]] >= full[last]) {
        heap[at] = last;
        break;
      }
      heap[at] = heap[next];
      at = next;
    }
    return top;
  };
  const near = (i: number, visit: (n: number, far: number) => void) => {
    const c = i % cols;
    const r = (i - c) / cols;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && c + dc >= 0 && c + dc < cols && r + dr >= 0 && r + dr < rows) visit(i + dr * cols + dc, dr && dc ? Math.SQRT2 : 1);
      }
    }
  };

  // Flood upwards from the outlets, lowest first
  for (let i = 0; i < size; i++) {
    if (!outlet[i]) continue;
    full[i] = heights[i];
    push(i);
  }
  const order: number[] = [];
  while (heap.length > 0) {
    const i = pop();
    order.push(i);
    near(i, (n) => {
      if (!Number.isNaN(full[n]) || !inside[n]) return;
      full[n] = Math.max(heights[n], full[i] + 1e-3);
      push(n);
    });
  }
  for (const i of order) {
    area[i] = 1;
    if (outlet[i]) continue;
    let steepest = 0;
    near(i, (n, far) => {
      const fall = (full[i] - full[n]) / far;
      if (fall > steepest) [steepest, down[i]] = [fall, n];
    });
  }
  for (let k = order.length - 1; k >= 0; k--) if (down[order[k]] >= 0) area[down[order[k]]] += area[order[k]];
  return { down, area };
}

/**
 * Brooks as lines of cells running downhill, the longest first. Each ends on the cell it feeds: an outlet, or a
 * cell of a brook listed before it. A brook begins where `least` cells drain together.
 */
export function traceBrooks({ down, area }: Drainage, least: number, shortest: number): number[][] {
  const fed = new Uint8Array(down.length);
  for (let i = 0; i < down.length; i++) if (area[i] >= least && down[i] >= 0) fed[down[i]] = 1;
  const lines: number[][] = [];
  for (let i = 0; i < down.length; i++) {
    if (area[i] < least || fed[i] || down[i] < 0) continue;
    const line = [i];
    while (down[line[line.length - 1]] >= 0) line.push(down[line[line.length - 1]]);
    lines.push(line);
  }
  lines.sort((a, b) => b.length - a.length);
  const taken = new Uint8Array(down.length);
  const brooks: number[][] = [];
  for (const line of lines) {
    const meets = line.findIndex((i) => taken[i]);
    const own = meets < 0 ? line : line.slice(0, meets + 1);
    if (own.length < shortest) continue;
    for (const i of own) taken[i] = 1;
    brooks.push(own);
  }
  return brooks;
}

/**
 * Lets running water wear ravines into the land. The more water, the deeper the cut; the sides slump a little after
 * each round, and the next round follows the ravines of the last, so they branch like real ones.
 * `softness` (0..1 per cell) is how much of the cut a cell takes; cells at 0 are left alone.
 */
export function erode(grid: HeightGrid, softness: Float32Array, { rounds, depth, deepest }: { rounds: number; depth: number; deepest: number }): void {
  const { cols, rows, heights } = grid;
  const size = cols * rows;
  const inside = Uint8Array.from(softness, (v) => (v > 0 ? 1 : 0));
  const outlet = new Uint8Array(size);
  for (let i = cols; i < size - cols; i++) {
    if (!inside[i] && (inside[i - 1] || inside[i + 1] || inside[i - cols] || inside[i + cols])) outlet[i] = 1;
  }
  for (let round = 0; round < rounds; round++) {
    const { area } = drain(grid, outlet, inside);
    let cut = area.map((a, i) => (inside[i] && a > 6 ? Math.min(deepest, depth * Math.sqrt(a - 6)) * softness[i] : 0));
    for (let pass = 0; pass < 2; pass++) {
      const spread = cut.slice();
      for (let i = cols; i < size - cols; i++) {
        if (!inside[i]) continue;
        spread[i] = Math.max(cut[i] * 0.9, (cut[i] * 2 + cut[i - 1] + cut[i + 1] + cut[i - cols] + cut[i + cols]) / 6);
      }
      cut = spread;
    }
    for (let i = 0; i < size; i++) heights[i] -= cut[i];
  }
}
