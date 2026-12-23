/**
 * Ground with height, seen at an angle from the south: a ground point (x, y) at height h is drawn at (x, y - h).
 * Shared by anything that needs to know where the ground is: drawing, clicking and walking.
 */
import type { Point2D } from '../types/index.ts';

export interface HeightGrid {
  /** World units between neighbouring grid points. */
  cell: number;
  cols: number;
  rows: number;
  heights: Float32Array;
}

export function sampleGrid(grid: HeightGrid, values: Float32Array, x: number, y: number): number {
  const { cell, cols, rows } = grid;
  const u = Math.max(0, Math.min(cols - 1.001, x / cell));
  const v = Math.max(0, Math.min(rows - 1.001, y / cell));
  const [c, r] = [Math.floor(u), Math.floor(v)];
  const [fx, fy] = [u - c, v - r];
  const i = r * cols + c;
  return (values[i] * (1 - fx) + values[i + 1] * fx) * (1 - fy)
    + (values[i + cols] * (1 - fx) + values[i + cols + 1] * fx) * fy;
}

export const heightAt = (grid: HeightGrid, x: number, y: number): number => sampleGrid(grid, grid.heights, x, y);

/** The ground point seen at drawn position (x, drawnY): the nearest one to the viewer, as hills hide what is behind. */
export function groundAtDrawn(grid: HeightGrid, x: number, drawnY: number, maxHeight: number): Point2D {
  const step = grid.cell / 2;
  let y = Math.min((grid.rows - 1) * grid.cell, drawnY + maxHeight);
  let gap = y - heightAt(grid, x, y) - drawnY;
  while (y > drawnY && gap > 0) {
    const nextY = y - step;
    const nextGap = nextY - heightAt(grid, x, nextY) - drawnY;
    if (nextGap <= 0) return { x, y: y - (step * gap) / (gap - nextGap) };
    [y, gap] = [nextY, nextGap];
  }
  return { x, y };
}

/** Labels connected walkable cells, 1 and up; 0 is not walkable. Walking is 8-way and never cuts a corner. */
export function labelRegions(open: Uint8Array, cols: number): Int32Array {
  const labels = new Int32Array(open.length);
  const stack: number[] = [];
  let next = 0;
  for (let start = 0; start < open.length; start++) {
    if (!open[start] || labels[start]) continue;
    labels[start] = ++next;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      const c = i % cols;
      for (const n of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]) {
        if (n < 0 || n >= open.length || !open[n] || labels[n]) continue;
        labels[n] = next;
        stack.push(n);
      }
    }
  }
  return labels;
}

/** Nearest cell carrying `label`, searching outward in square rings; -1 if there is none within `maxRings`. */
export function nearestLabelled(labels: Int32Array, cols: number, from: number, label: number, maxRings = 400): number {
  const rows = labels.length / cols;
  const [c0, r0] = [from % cols, Math.floor(from / cols)];
  let best = -1;
  let bestDist = Infinity;
  for (let ring = 0; ring <= maxRings && ring * ring < bestDist; ring++) {
    for (let r = Math.max(0, r0 - ring); r <= Math.min(rows - 1, r0 + ring); r++) {
      const stride = Math.abs(r - r0) === ring ? 1 : Math.max(1, ring * 2);
      for (let c = c0 - ring; c <= c0 + ring; c += stride) {
        if (c < 0 || c >= cols || labels[r * cols + c] !== label) continue;
        const dist = (c - c0) ** 2 + (r - r0) ** 2;
        if (dist < bestDist) [best, bestDist] = [r * cols + c, dist];
      }
    }
  }
  return best;
}

/** A* over a grid. `cost` is the price of a cell per unit walked (at least 1), or 0 where nobody can walk. */
export function findGridPath(cost: Float32Array, cols: number, from: number, to: number): number[] | null {
  if (!cost[from] || !cost[to]) return null;
  const rows = cost.length / cols;
  const [tc, tr] = [to % cols, Math.floor(to / cols)];
  const estimate = (i: number) => {
    const dx = Math.abs((i % cols) - tc);
    const dy = Math.abs(Math.floor(i / cols) - tr);
    return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
  };
  const best = new Float32Array(cost.length).fill(Infinity);
  const parent = new Int32Array(cost.length).fill(-1);
  const done = new Uint8Array(cost.length);
  const heap: number[] = [];
  const keys: number[] = [];
  const push = (i: number, key: number) => {
    let at = heap.length;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (keys[up] <= key) break;
      heap[at] = heap[up];
      keys[at] = keys[up];
      at = up;
    }
    heap[at] = i;
    keys[at] = key;
  };
  const pop = () => {
    const top = heap[0];
    const lastItem = heap.pop()!;
    const lastKey = keys.pop()!;
    if (heap.length > 0) {
      let at = 0;
      for (;;) {
        let down = at * 2 + 1;
        if (down >= heap.length) break;
        if (down + 1 < heap.length && keys[down + 1] < keys[down]) down++;
        if (keys[down] >= lastKey) break;
        heap[at] = heap[down];
        keys[at] = keys[down];
        at = down;
      }
      heap[at] = lastItem;
      keys[at] = lastKey;
    }
    return top;
  };
  best[from] = 0;
  push(from, estimate(from));
  while (heap.length > 0) {
    const i = pop();
    if (done[i]) continue;
    if (i === to) {
      const path = [i];
      while (parent[path[path.length - 1]] >= 0) path.push(parent[path[path.length - 1]]);
      return path.reverse();
    }
    done[i] = 1;
    const c = i % cols;
    const r = (i - c) / cols;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if ((!dr && !dc) || c + dc < 0 || c + dc >= cols || r + dr < 0 || r + dr >= rows) continue;
        const n = i + dr * cols + dc;
        if (!cost[n] || done[n]) continue;
        if (dr && dc && (!cost[i + dc] || !cost[i + dr * cols])) continue;
        const total = best[i] + (dr && dc ? 1.4142 : 1) * (cost[i] + cost[n]) * 0.5;
        if (total >= best[n]) continue;
        best[n] = total;
        parent[n] = i;
        push(n, total + estimate(n));
      }
    }
  }
  return null;
}
