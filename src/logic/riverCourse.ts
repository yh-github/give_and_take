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
  /**
   * The river falls here: this point is the lip, and the water lands `drop` world units straight down the
   * screen. A few units make a ledge, more make a waterfall. The points that follow are drawn as usual, from
   * the landing onward. The falling face is only visible where the river heads down the screen.
   */
  drop?: number;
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
  /** On the falling face itself, between lip and landing. */
  onFall: boolean;
  /** How far below the lip, on a face; 0 elsewhere. */
  fallen: number;
  /** Total height of the face; 0 elsewhere. */
  fallHeight: number;
  /** Total height fallen since the source. (x, y - descent) is the river as if it were flat. */
  descent: number;
  /** Nearness to the lip of the next drop, 0..1. */
  lip: number;
  /** Churn left by the last drop, 0..1. Taller drops churn harder and further. */
  plunge: number;
}

export interface RiverCourse {
  samples: readonly RiverSample[];
  length: number;
  /** Mean half-width, used as the reference for speed. */
  meanHalfWidth: number;
}

const PER_SEGMENT = 48;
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

const plungeStrength = (height: number) => clamp(0.5 + height / 80, 0, 1);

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

  // Lay the river out flat, with every drop closed up, so the curve runs smoothly through each lip
  let closed = 0;
  const flat = points.map((p) => {
    const q = { x: p.x, y: p.y - closed, width: p.width };
    closed += p.drop ?? 0;
    return q;
  });
  const dense = densePoints(flat, PER_SEGMENT);
  const cumulative = [0];
  for (let i = 1; i < dense.length; i++) {
    cumulative.push(cumulative[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  }
  const flatLength = cumulative[cumulative.length - 1];
  const steps = Math.max(2, Math.round(flatLength / spacing));
  const step = flatLength / steps;
  const drops = points.flatMap((p, i) => (p.drop ? [{ at: cumulative[i * PER_SEGMENT], height: p.drop }] : []));

  // Resample at even distances, plus exactly at each lip
  const distances = Array.from({ length: steps + 1 }, (_, i) => Math.min(flatLength, i * step))
    .filter((at) => drops.every((d) => Math.abs(d.at - at) > step * 0.25))
    .concat(drops.map((d) => d.at))
    .sort((a, b) => a - b);
  const last = distances.length - 1;
  const even: RiverPoint[] = [];
  let j = 1;
  for (const target of distances) {
    while (j < dense.length - 1 && cumulative[j] < target) j++;
    const span = cumulative[j] - cumulative[j - 1] || 1;
    const u = clamp((target - cumulative[j - 1]) / span, 0, 1);
    const [p, q] = [dense[j - 1], dense[j]];
    even.push({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, width: p.width + (q.width - p.width) * u });
  }

  const meanHalfWidth = even.reduce((sum, p) => sum + p.width / 2, 0) / even.length;
  const tangents = even.map((_, i) => {
    const p = even[Math.max(0, i - 1)];
    const q = even[Math.min(last, i + 1)];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
  });

  // The current answers a bend gradually, so look at the turn over about a river's width either side.
  const reach = Math.max(1, Math.round((meanHalfWidth * 1.5) / step));
  let drift = 0;
  let previousSpeed = 0;
  let descent = 0;
  const samples: RiverSample[] = [];
  even.forEach((p, i) => {
    const at = distances[i];
    const s = at + descent;
    const rapid = rapidStrengthAt(rapids, s);
    const halfWidth = p.width / 2;
    // The same water has to get through everywhere: half the width, twice the speed.
    const speed = clamp((meanHalfWidth / halfWidth) * (1 + 0.6 * rapid), MIN_SPEED, MAX_SPEED);
    if (i > 0) drift += (2 * (at - distances[i - 1])) / (speed + previousSpeed);
    previousSpeed = speed;
    const before = tangents[Math.max(0, i - reach)];
    const after = tangents[Math.min(last, i + reach)];
    const t = tangents[i];
    let lip = 0;
    let plunge = 0;
    for (const d of drops) {
      if (d.at >= at) lip = Math.max(lip, Math.exp((at - d.at) / 14));
      if (d.at < at) plunge = Math.max(plunge, plungeStrength(d.height) * Math.exp((d.at - at) / (14 + d.height * 0.6)));
    }
    const sample: RiverSample = {
      x: p.x, y: p.y + descent, tx: t.x, ty: t.y, nx: -t.y, ny: t.x,
      halfWidth, s, drift, rapid,
      bend: clamp(before.x * after.y - before.y * after.x, -1, 1),
      onFall: false, fallen: 0, fallHeight: 0, descent, lip, plunge
    };
    samples.push(sample);

    const drop = drops.find((d) => d.at === at);
    if (!drop) return;
    const { height } = drop;
    const landing = { ...sample, y: sample.y + height, s: s + height, descent: descent + height, lip: 0, plunge: plungeStrength(height) };
    samples.push(
      { ...sample, onFall: true, fallHeight: height },
      { ...landing, onFall: true, fallHeight: height, fallen: height },
      landing
    );
    descent += height;
  });

  return { samples, length: flatLength + descent, meanHalfWidth };
}

/** World position at `s` downstream and `across` (-1 left bank .. 1 right bank). For placing rocks and props. */
export function riverPointAt(course: RiverCourse, s: number, across = 0): { x: number; y: number } {
  const { samples } = course;
  let i = 0;
  while (i < samples.length - 2 && samples[i + 1].s < s) i++;
  const [a, b] = [samples[i], samples[i + 1]];
  const u = clamp((s - a.s) / (b.s - a.s || 1), 0, 1);
  const lerp = (p: number, q: number) => p + (q - p) * u;
  const offset = across * lerp(a.halfWidth, b.halfWidth);
  return { x: lerp(a.x, b.x) + lerp(a.nx, b.nx) * offset, y: lerp(a.y, b.y) + lerp(a.ny, b.ny) * offset };
}
