/**
 * The shape of a river, independent of how it is drawn.
 *
 * Input: a centre line from source to sea with a width at each point, plus where the rapids are.
 * Output: evenly spaced samples carrying everything the renderer and prop placement need.
 */

export interface RiverPoint {
  x: number;
  y: number;
  /** Bank-to-bank water width at this point, in world units. */
  width: number;
}

export interface RiverRapid {
  /** Centre of the rough water, as a distance downstream from the source. */
  s: number;
  /** Half-length of the rough stretch, in world units. */
  reach: number;
  /** 0 (glassy) .. 1 (solid whitewater). */
  strength: number;
}

export interface RiverSample {
  x: number;
  y: number;
  /** Unit tangent, pointing downstream. */
  tx: number;
  ty: number;
  /** Unit normal, pointing at the right-hand bank (as seen looking downstream; y grows downward). */
  nx: number;
  ny: number;
  halfWidth: number;
  /** Distance downstream from the source. */
  s: number;
  /**
   * Distance a floating leaf would cover in the same time at the river's average pace. A pattern that is a
   * function of (drift - pace * time) moves at the true local speed everywhere, without ever shearing.
   */
  drift: number;
  /** Signed bend, -1..1. Positive when the river turns toward its right-hand bank. */
  bend: number;
  /** Whitewater strength, 0..1. */
  rapid: number;
}

export interface RiverCourse {
  samples: readonly RiverSample[];
  length: number;
  /** Mean half-width, used as the reference for speed. */
  meanHalfWidth: number;
}

const MIN_SPEED = 0.45;
const MAX_SPEED = 2.4;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Centripetal-ish Catmull-Rom: passes through every point the map gives, with no hand-tuned handles. */
function catmullRom(a: number, b: number, c: number, d: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (3 * b - a - 3 * c + d) * u3);
}

function densePoints(points: readonly RiverPoint[], perSegment: number): RiverPoint[] {
  const at = (i: number): RiverPoint => {
    if (i >= 0 && i < points.length) return points[i];
    // Mirror the end segment so the curve leaves the first and last points straight.
    const [end, inner] = i < 0 ? [points[0], points[1]] : [points[points.length - 1], points[points.length - 2]];
    return { x: 2 * end.x - inner.x, y: 2 * end.y - inner.y, width: end.width };
  };
  const out: RiverPoint[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 1; k <= perSegment; k++) {
      const u = k / perSegment;
      const ease = u * u * (3 - 2 * u);
      out.push({
        x: catmullRom(a.x, b.x, c.x, d.x, u),
        y: catmullRom(a.y, b.y, c.y, d.y, u),
        // Widths are eased, not splined, so they can never overshoot below what the map asked for.
        width: b.width + (c.width - b.width) * ease
      });
    }
  }
  return out;
}

export function rapidStrengthAt(rapids: readonly RiverRapid[], s: number): number {
  let strength = 0;
  for (const r of rapids) {
    const z = (s - r.s) / r.reach;
    strength = Math.max(strength, r.strength * Math.exp(-z * z));
  }
  return strength;
}

export function buildRiverCourse(
  points: readonly RiverPoint[],
  { rapids = [], spacing = 8 }: { rapids?: readonly RiverRapid[]; spacing?: number } = {}
): RiverCourse {
  if (points.length < 2) throw new Error('A river needs at least two points');

  const dense = densePoints(points, 48);
  const cumulative = [0];
  for (let i = 1; i < dense.length; i++) {
    cumulative.push(cumulative[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  }
  const length = cumulative[cumulative.length - 1];
  const count = Math.max(2, Math.round(length / spacing));
  const step = length / count;

  // Resample at even distances
  const even: RiverPoint[] = [];
  let j = 1;
  for (let i = 0; i <= count; i++) {
    const target = Math.min(length, i * step);
    while (j < dense.length - 1 && cumulative[j] < target) j++;
    const span = cumulative[j] - cumulative[j - 1] || 1;
    const u = clamp((target - cumulative[j - 1]) / span, 0, 1);
    const [p, q] = [dense[j - 1], dense[j]];
    even.push({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, width: p.width + (q.width - p.width) * u });
  }

  const meanHalfWidth = even.reduce((sum, p) => sum + p.width / 2, 0) / even.length;
  const tangents = even.map((_, i) => {
    const p = even[Math.max(0, i - 1)];
    const q = even[Math.min(count, i + 1)];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
  });

  // The current answers a bend gradually, so look at the turn over about a river's width either side.
  const reach = Math.max(1, Math.round((meanHalfWidth * 1.5) / step));
  let drift = 0;
  let previousSpeed = 0;
  const samples = even.map((p, i): RiverSample => {
    const s = i * step;
    const rapid = rapidStrengthAt(rapids, s);
    const halfWidth = p.width / 2;
    // The same water has to get through everywhere: half the width, twice the speed.
    const speed = clamp((meanHalfWidth / halfWidth) * (1 + 0.6 * rapid), MIN_SPEED, MAX_SPEED);
    if (i > 0) drift += (2 * step) / (speed + previousSpeed);
    previousSpeed = speed;
    const before = tangents[Math.max(0, i - reach)];
    const after = tangents[Math.min(count, i + reach)];
    const t = tangents[i];
    return {
      x: p.x, y: p.y, tx: t.x, ty: t.y, nx: -t.y, ny: t.x,
      halfWidth, s, drift, rapid,
      bend: clamp(before.x * after.y - before.y * after.x, -1, 1)
    };
  });

  return { samples, length, meanHalfWidth };
}

/** World position at `s` downstream and `across` (-1 left bank .. 1 right bank). For placing rocks and props. */
export function riverPointAt(course: RiverCourse, s: number, across = 0): { x: number; y: number } {
  const { samples, length } = course;
  const f = clamp(s / length, 0, 1) * (samples.length - 1);
  const i = Math.min(samples.length - 2, Math.floor(f));
  const u = f - i;
  const [a, b] = [samples[i], samples[i + 1]];
  const lerp = (p: number, q: number) => p + (q - p) * u;
  const offset = across * lerp(a.halfWidth, b.halfWidth);
  return { x: lerp(a.x, b.x) + lerp(a.nx, b.nx) * offset, y: lerp(a.y, b.y) + lerp(a.ny, b.ny) * offset };
}
