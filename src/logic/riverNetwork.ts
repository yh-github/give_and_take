/**
 * Several river arms as one body of water.
 *
 * Drawn one by one, arms that split or meet would each bring their own banks and their own current. Here their
 * outlines are melted into one, together with the sea, and the current is worked out for the whole: water comes in
 * along the arms, leaves into the sea, never crosses a bank, and none is lost. That is the potential flow of the
 * textbooks. How much goes down each side of an island, and the slack water at its tip, follow by themselves.
 */
import type { RiverCourse } from './riverCourse.ts';

/** A pool the river runs through: an ellipse with an uneven outline, as drawn. */
export interface Pond {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** Distance from (x, y) to the edge of the pond, positive inside. */
export function pondShore({ x: cx, y: cy, rx, ry }: Pond, x: number, y: number): number {
  const angle = Math.atan2((y - cy) / ry, (x - cx) / rx);
  const uneven = 1 + 0.05 * Math.sin(2 * angle + 0.8) + 0.045 * Math.sin(3 * angle + 2.1) + 0.02 * Math.sin(5 * angle);
  const [u, v] = [(x - cx) / (rx * uneven), (y - cy) / (ry * uneven)];
  const [out, steep] = [Math.hypot(u, v), Math.hypot(u / rx, v / ry)];
  return steep < 1e-6 ? Math.min(rx, ry) : Math.min(Math.min(rx, ry), (out * (1 - out)) / steep);
}

export interface RiverNetwork {
  /** Position of the first grid point, and the distance between points, in drawn world units. */
  x: number;
  y: number;
  cell: number;
  cols: number;
  rows: number;
  /** Distance to the nearest bank, positive in the water. */
  shore: Float32Array;
  /** Current; 1 is the pace of a river that carries what its width suggests. */
  flowX: Float32Array;
  flowY: Float32Array;
  /** Half-width of the water here; 0 far from it. */
  half: Float32Array;
  /** Distance out to sea, negative on land. */
  sea: Float32Array;
  /** Whitewater strength, 0..1. */
  rapid: Float32Array;
  /** Lean of the deep channel: bend times position across, -1..1. */
  lean: Float32Array;
  /** White water under a drop, 0..1. */
  churn: Float32Array;
}

export interface RiverNetworkOptions {
  /** Distance out to sea at a drawn position, negative on land. */
  sea: (x: number, y: number) => number;
  cell?: number;
  /** Pools along the first course. */
  ponds?: readonly Pond[];
}

const DRY = -999;
/** Around the water, for the banks. */
const REACH = 72;
/** Brooks narrower than this do not show on the grid; they are drawn from their own course alone. */
const NARROWEST_HALF = 12;
/** How far apart two outlines start to melt together. It rounds off the points of islands. */
const MELT = 34;
/** The current is followed this far out to sea. */
const OUT_TO_SEA = 170;
/** Banks run into a pond in a wide curve. */
const POND_MELT = 90;
const CYCLES = 8;

/** Smooth maximum of two outlines: the union, with the notch between them filled. `share` is the weight of a. */
function melt(a: number, b: number, k: number): { value: number; share: number } {
  const share = Math.max(0, Math.min(1, 0.5 + (0.5 * (a - b)) / k));
  return { value: b + (a - b) * share + k * share * (1 - share), share };
}

export function buildRiverNetwork(courses: readonly RiverCourse[], { sea: seaAt, cell = 10, ponds = [] }: RiverNetworkOptions): RiverNetwork {
  // A fall is a single step of the course. Cut it up, or the current would be lost on a tall one.
  const wide = courses.map(({ samples }) => samples.filter((p) => p.halfWidth >= NARROWEST_HALF).flatMap((p, i, all) => {
    const next = all[i + 1];
    if (!next || !p.onFall || !next.onFall) return [p];
    const parts = Math.max(1, Math.round(p.fallHeight / cell));
    return Array.from({ length: parts }, (_, k) => ({ ...p, y: p.y + (next.y - p.y) * (k / parts), fallen: (p.fallHeight * k) / parts }));
  }));
  const all = wide.flat();
  const pad = REACH + Math.max(...all.map((p) => p.halfWidth)) + cell * 2;
  const reachX = [...all.map((p) => p.x), ...ponds.flatMap((p) => [p.x - p.rx * 1.2, p.x + p.rx * 1.2])];
  const reachY = [...all.map((p) => p.y), ...ponds.flatMap((p) => [p.y - p.ry * 1.2, p.y + p.ry * 1.2])];
  const x0 = Math.min(...reachX) - pad;
  const y0 = Math.min(...reachY) - pad;
  const cols = Math.ceil((Math.max(...reachX) + pad - x0) / cell) + 1;
  const rows = Math.ceil((Math.max(...reachY) + pad - y0) / cell) + 1;
  const size = cols * rows;
  const field = (fill = 0) => new Float32Array(size).fill(fill);
  const [shore, half, rapid, lean, sea, churn] = [field(DRY), field(), field(), field(), field(), field()];
  const cellAt = (p: { x: number; y: number }) => Math.round((p.y - y0) / cell) * cols + Math.round((p.x - x0) / cell);

  // --- One outline ---
  const nearest = wide.map(() => new Int32Array(size).fill(-1));
  wide.forEach((samples, arm) => {
    const own = field(DRY);
    for (let i = 0; i < samples.length - 1; i++) {
      const [a, b] = [samples[i], samples[i + 1]];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const R = Math.max(a.halfWidth, b.halfWidth) + REACH;
      const [c0, c1] = [Math.max(0, Math.ceil((Math.min(a.x, b.x) - R - x0) / cell)), Math.min(cols - 1, Math.floor((Math.max(a.x, b.x) + R - x0) / cell))];
      const [r0, r1] = [Math.max(0, Math.ceil((Math.min(a.y, b.y) - R - y0) / cell)), Math.min(rows - 1, Math.floor((Math.max(a.y, b.y) + R - y0) / cell))];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const [px, py] = [x0 + c * cell - a.x, y0 + r * cell - a.y];
          const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
          const dist = Math.hypot(px - dx * t, py - dy * t);
          const inside = a.halfWidth + (b.halfWidth - a.halfWidth) * t - dist;
          const k = r * cols + c;
          if (inside <= own[k]) continue;
          own[k] = inside;
          nearest[arm][k] = t < 0.5 ? i : i + 1;
        }
      }
    }
    for (let k = 0; k < size; k++) {
      if (own[k] === DRY) continue;
      const p = samples[nearest[arm][k]];
      const across = ((x0 + (k % cols) * cell - p.x) * p.nx + (y0 + Math.floor(k / cols) * cell - p.y) * p.ny) / p.halfWidth;
      const leaning = p.bend * Math.max(-1, Math.min(1, across));
      const { value, share } = shore[k] === DRY ? { value: own[k], share: 1 } : melt(own[k], shore[k], MELT);
      shore[k] = value;
      half[k] += (p.halfWidth - half[k]) * share;
      rapid[k] += (p.rapid - rapid[k]) * share;
      lean[k] += (leaning - lean[k]) * share;
    }
  });
  const box = (x: number, y: number, rx: number, ry: number, visit: (k: number, x: number, y: number) => void) => {
    for (let r = Math.max(0, Math.ceil((y - ry - y0) / cell)); r <= Math.min(rows - 1, (y + ry - y0) / cell); r++) {
      for (let c = Math.max(0, Math.ceil((x - rx - x0) / cell)); c <= Math.min(cols - 1, (x + rx - x0) / cell); c++) visit(r * cols + c, x0 + c * cell, y0 + r * cell);
    }
  };
  const inPond = new Uint8Array(size);
  for (const pond of ponds) {
    box(pond.x, pond.y, pond.rx * 1.2 + REACH, pond.ry * 1.2 + REACH, (k, x, y) => {
      const own = pondShore(pond, x, y);
      if (own < -REACH) return;
      if (own > -MELT) inPond[k] = 1;
      const { value, share } = shore[k] === DRY ? { value: own, share: 1 } : melt(own, shore[k], POND_MELT);
      shore[k] = value;
      half[k] += (pond.ry - half[k]) * share;
      rapid[k] *= 1 - share;
      lean[k] *= 1 - share;
    });
  }
  for (const samples of wide) {
    for (const p of samples) {
      if (!p.onFall || p.fallen < p.fallHeight) continue;
      const reach = Math.min(130, 14 + p.fallHeight * 0.6);
      box(p.x, p.y, p.halfWidth + reach * 4, reach * 4, (k, x, y) => {
        const [dx, dy] = [Math.max(0, Math.abs(x - p.x) - p.halfWidth * 0.8), y - p.y];
        churn[k] = Math.max(churn[k], p.plunge * Math.exp(-Math.hypot(dx, dy < 0 ? dy * 5 : dy) / reach));
      });
    }
  }
  for (let k = 0; k < size; k++) {
    sea[k] = seaAt(x0 + (k % cols) * cell, y0 + Math.floor(k / cols) * cell);
    if (shore[k] !== DRY && sea[k] > -REACH) shore[k] = melt(shore[k], sea[k], MELT * 1.6).value;
  }

  // --- The current ---
  const water: number[] = [];
  const index = new Int32Array(size).fill(-1);
  for (let k = 0; k < size; k++) {
    if (shore[k] <= 0 || sea[k] > OUT_TO_SEA) continue;
    index[k] = water.length;
    water.push(k);
  }
  const level = new Float64Array(water.length);
  const inflow = new Float64Array(water.length);
  const known = new Uint8Array(water.length);

  // What each arm carries: what fits through the narrowest place still ahead, so a pool does not count as a bigger
  // river, and an arm only ever gains water on its way. An arm that starts inside another has no
  // water of its own and takes what the current gives it.
  const startsInside = wide.map((samples, arm) =>
    wide.some((_, other) => other < arm && nearest[other][cellAt(samples[0])] >= 0 && insideOf(wide[other][nearest[other][cellAt(samples[0])]], samples[0])));
  const carried = wide.map((samples) => {
    let least = Infinity;
    return samples.map((p) => p.halfWidth * 2).reduceRight<number[]>((out, w) => {
      least = Math.min(least, w);
      out.unshift(least);
      return out;
    }, []);
  });
  const joined = carried.map((q) => q.slice());
  wide.forEach((samples, arm) => {
    if (startsInside[arm]) return;
    const end = samples[samples.length - 1];
    wide.forEach((host, other) => {
      const at = nearest[other][cellAt(end)];
      if (other === arm || startsInside[other] || at < 0 || !insideOf(host[at], end)) return;
      for (let i = at; i < host.length; i++) joined[other][i] += carried[arm][samples.length - 1];
    });
  });

  // A first guess from each arm on its own saves most of the work
  wide.forEach((samples, arm) => {
    const guess = new Float64Array(samples.length);
    const levelNear = (p: { x: number; y: number }) => {
      const i = index[cellAt(p)];
      return i >= 0 && known[i] ? level[i] : 0;
    };
    guess[samples.length - 1] = levelNear(samples[samples.length - 1]);
    for (let i = samples.length - 2; i >= 0; i--) {
      const step = Math.hypot(samples[i + 1].x - samples[i].x, samples[i + 1].y - samples[i].y);
      guess[i] = guess[i + 1] + (step * joined[arm][i]) / (samples[i].halfWidth * 2);
    }
    if (startsInside[arm]) {
      const [low, high, top] = [guess[samples.length - 1], guess[0], levelNear(samples[0])];
      for (let i = 0; i < samples.length; i++) guess[i] = low + ((guess[i] - low) * (top - low)) / (high - low || 1);
    } else {
      samples.forEach((p, i) => {
        const at = index[cellAt(p)];
        if (at >= 0) inflow[at] += carried[arm][i] - (i > 0 ? carried[arm][i - 1] : 0);
      });
    }
    water.forEach((k, i) => {
      const at = nearest[arm][k];
      if (at < 0 || known[i] || !insideOf(samples[at], { x: x0 + (k % cols) * cell, y: y0 + Math.floor(k / cols) * cell }, MELT)) return;
      level[i] = guess[at];
      known[i] = 1;
    });
  });

  // A pond is a wide stretch of the first course: each part of it goes with the nearest point along the way
  const pondSample = new Map<number, number>();
  const main = wide[0];
  water.forEach((k, i) => {
    if (!inPond[k] || (nearest[0][k] >= 0 && known[i])) return;
    const [x, y] = [x0 + (k % cols) * cell, y0 + Math.floor(k / cols) * cell];
    let best = 0;
    for (let s = 1; s < main.length; s++) {
      if (!main[s].onFall && Math.hypot(main[s].x - x, main[s].y - y) < Math.hypot(main[best].x - x, main[best].y - y)) best = s;
    }
    pondSample.set(k, best);
    const at = index[cellAt(main[best])];
    if (at >= 0) level[i] = level[at];
  });

  const around = new Int32Array(water.length * 4);
  water.forEach((k, i) => {
    const c = k % cols;
    around[i * 4] = c > 0 ? index[k - 1] : -1;
    around[i * 4 + 1] = c < cols - 1 ? index[k + 1] : -1;
    around[i * 4 + 2] = k >= cols ? index[k - cols] : -1;
    around[i * 4 + 3] = k + cols < size ? index[k + cols] : -1;
  });
  const open = water.map((k) => sea[k] > OUT_TO_SEA - cell * 2);
  const relax = (rounds: number, push: number) => {
    for (let round = 0; round < rounds; round++) {
      for (let i = 0; i < water.length; i++) {
        if (open[i]) {
          level[i] = 0;
          continue;
        }
        let [sum, count] = [inflow[i], 0];
        for (let n = i * 4; n < i * 4 + 4; n++) {
          if (around[n] < 0) continue;
          sum += level[around[n]];
          count++;
        }
        if (count) level[i] += (sum / count - level[i]) * push;
      }
    }
  };
  // Relaxing settles how the water spreads across the river, but passes news along it far too slowly. So in between,
  // whole cross-sections are raised or lowered together until as much runs out of each as runs in.
  const section = new Int32Array(water.length).fill(-1);
  const sections = new Map<number, number>();
  water.forEach((k, i) => {
    if (open[i]) return;
    const arm = nearest.findIndex((near, a) => near[k] >= 0 && insideOf(wide[a][near[k]], { x: x0 + (k % cols) * cell, y: y0 + Math.floor(k / cols) * cell }, MELT));
    if (arm < 0 && !pondSample.has(k)) return;
    const key = arm < 0 ? Math.floor(pondSample.get(k)! / 2) : arm * 100000 + Math.floor(nearest[arm][k] / 2);
    if (!sections.has(key)) sections.set(key, sections.size);
    section[i] = sections.get(key)!;
  });
  for (let cycle = 0; cycle < CYCLES; cycle++) {
    relax(12, 1.5);
    balance(level, inflow, around, section, sections.size);
  }
  relax(10, 1);

  const [flowX, flowY] = [field(), field()];
  const filled = new Uint8Array(size);
  water.forEach((k, i) => {
    const at = (n: number) => (around[i * 4 + n] >= 0 ? level[around[i * 4 + n]] : level[i]);
    flowX[k] = (at(0) - at(1)) / (2 * cell);
    flowY[k] = (at(2) - at(3)) / (2 * cell);
    filled[k] = 1;
  });
  // Carry the current a little into the banks, so that reading between grid points never dilutes it
  let rim = water;
  for (let round = 0; round < 3; round++) {
    const next: number[] = [];
    for (const k of rim) {
      for (const n of [k - 1, k + 1, k - cols, k + cols]) {
        if (n < 0 || n >= size || filled[n]) continue;
        filled[n] = 1;
        flowX[n] = flowX[k];
        flowY[n] = flowY[k];
        next.push(n);
      }
    }
    rim = next;
  }
  return { x: x0, y: y0, cell, cols, rows, shore, flowX, flowY, half, sea, rapid, lean, churn };
}

function insideOf(p: { x: number; y: number; halfWidth: number }, q: { x: number; y: number }, margin = 0): boolean {
  return Math.hypot(p.x - q.x, p.y - q.y) < p.halfWidth + margin;
}

/** Adds one correction per section, so that no section gains or loses water. Conjugate gradients on the sections. */
function balance(level: Float64Array, inflow: Float64Array, around: Int32Array, section: Int32Array, count: number): void {
  const excess = new Float64Array(count);
  const own = new Float64Array(count);
  const links = Array.from({ length: count }, () => new Map<number, number>());
  for (let i = 0; i < level.length; i++) {
    const s = section[i];
    if (s < 0) continue;
    excess[s] += inflow[i];
    for (let n = i * 4; n < i * 4 + 4; n++) {
      const j = around[n];
      if (j < 0) continue;
      excess[s] += level[j] - level[i];
      if (section[j] === s) continue;
      own[s]++;
      if (section[j] >= 0) links[s].set(section[j], (links[s].get(section[j]) ?? 0) + 1);
    }
  }
  const from: number[] = [];
  const to: number[] = [];
  const weight: number[] = [];
  links.forEach((near, s) => near.forEach((w, t) => { from.push(s); to.push(t); weight.push(w); }));
  const raise = new Float64Array(count);
  const left = excess.slice();
  const scaled = left.map((v, s) => v / (own[s] || 1));
  const step = scaled.slice();
  const applied = new Float64Array(count);
  let size = left.reduce((sum, v, s) => sum + v * scaled[s], 0);
  const enough = size * 1e-10;
  for (let round = 0; round < count * 2 && size > enough; round++) {
    for (let s = 0; s < count; s++) applied[s] = own[s] * step[s];
    for (let e = 0; e < from.length; e++) applied[from[e]] -= weight[e] * step[to[e]];
    let along = 0;
    for (let s = 0; s < count; s++) along += step[s] * applied[s];
    if (along <= 0) break;
    const by = size / along;
    let next = 0;
    for (let s = 0; s < count; s++) {
      raise[s] += by * step[s];
      left[s] -= by * applied[s];
      scaled[s] = left[s] / (own[s] || 1);
      next += left[s] * scaled[s];
    }
    for (let s = 0; s < count; s++) step[s] = scaled[s] + (next / size) * step[s];
    size = next;
  }
  for (let i = 0; i < level.length; i++) if (section[i] >= 0) level[i] += raise[section[i]];
}
