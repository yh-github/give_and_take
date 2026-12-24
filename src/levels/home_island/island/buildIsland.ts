/** Turns the island plan into ground, rivers, trees and a map of where one can walk. No drawing, no clock. */
import { groundAtDrawn, heightAt, labelRegions, sampleGrid, type HeightGrid } from '../../../logic/terrain.ts';
import { buildRiverCourse, riverPointAt, type RiverCourse } from '../../../logic/riverCourse.ts';
import { drain, erode, traceBrooks } from '../../../logic/drainage.ts';
import { buildRiverNetwork, pondShore, type Pond, type RiverNetwork } from '../../../logic/riverNetwork.ts';
import { distToSegment, isPointInPolygon } from '../../../logic/geometry.ts';
import type { Point2D } from '../../../types/index.ts';
import {
  RIVER_ROCKS,
  BEACHES, BRIDGES, CLEARINGS, COAST, FOOTPATHS, HARBOUR, HILLS, PASSAGE, PASTURES, PEAK, PLACES, POOL, PROPS, RIDGES, ROADS, SHELVES,
  SKETCH_BOTTOM, SCALE_X as SX, SCALE_Y as SY, SKETCH_TOP, SKETCH_WIDTH, STREAMS, VALLEYS, WOODS,
  type BridgePlan, type PlaceId, type PropKind, type SketchPoint, type StreamPlan, type StreamPoint
} from './plan.ts';

export const CELL = 25;
/** Steeper than this (rise over run) cannot be climbed off a trail. */
export const MAX_CLIMB = 1.05;
const ROAD_HALF = 26;
const PATH_HALF = 21;
const FAR = 1e6;

export type BlockReason = 'sea' | 'river' | 'steep' | 'thicket' | 'thing';
export type GateId = 'troll';

export type TreeKind = 'pine' | 'oak' | 'snow_pine' | 'bramble';

export interface Standing<K extends string = string> {
  kind: K;
  x: number;
  y: number;
  h: number;
  size: number;
  flip: boolean;
}

export interface Stream {
  plan: StreamPlan;
  course: RiverCourse;
  /** Height of the water at each sample of the course. */
  levels: Float32Array;
  rocks: { x: number; y: number; r: number }[];
}

export interface Deck {
  plan: BridgePlan;
  /** Ground position and height along the deck. */
  points: { x: number; y: number; h: number }[];
}

export interface Island {
  grid: HeightGrid;
  maxHeight: number;
  /** Distance to the waterline, positive on land. */
  coast: Float32Array;
  /** Distance to the middle of the nearest road. */
  road: Float32Array;
  /** Distance to the edge of the nearest running water, negative in it. */
  water: Float32Array;
  /** 0..1 each: how sandy, how wooded, how much pasture, how trodden. */
  sand: Float32Array;
  wood: Float32Array;
  pasture: Float32Array;
  bare: Float32Array;
  /** Height of a bridge deck over the cell, or NaN. */
  deck: Float32Array;
  gateCells: Record<GateId, number[]>;
  /** Cost of walking on each cell, 0 where nobody can. All gates open. */
  cost: Float32Array;
  blocked: (BlockReason | null)[];
  streams: Stream[];
  /** All the streams as one water. */
  network: RiverNetwork;
  /** Pools the main stream runs through, as drawn. */
  ponds: Pond[];
  /** Brooks at the head of the streams, for the eye only. */
  threads: RiverCourse[];
  decks: Deck[];
  trees: Standing<TreeKind>[];
  props: Standing<PropKind>[];
  places: Record<PlaceId, Point2D>;
  /** The falling sheet of the great falls, as drawn. Whoever is behind it is seen through water. */
  falls: { left: number; right: number; top: number; bottom: number };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (lo: number, hi: number, v: number) => {
  const t = clamp01((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Several times faster than `Math.hypot`, which counts here: these run for every cell. */
const span = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** Fixed pseudo-random value of a lattice point: the island is the same island every time. */
export function lattice(x: number, y: number, seed = 0): number {
  let n = Math.imul(x, 1597334673) ^ Math.imul(y, 381201582) ^ Math.imul(seed + 1, 97532111);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  n = Math.imul(n ^ (n >>> 13), 326648991);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, seed = 0): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [u, v] = [x - i, y - j];
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return mix(mix(lattice(i, j, seed), lattice(i + 1, j, seed), u), mix(lattice(i, j + 1, seed), lattice(i + 1, j + 1, seed), u), v);
}

/** Drawn world position of a sketch point. */
export const toWorld = ([x, y]: SketchPoint): Point2D => ({ x: x * SX, y: (y - SKETCH_TOP) * SY });

// --- The land before anyone built or dug anything, in sketch units ---

const PEAK_GROUND = PEAK.y + PEAK.h;
const PLAIN: readonly SketchPoint[] = [[0, 64], [1480, 64], [1600, 53], [1680, 40], [1800, 32], [2200, 28], [9999, 28]];

function plainAt(y: number): number {
  const i = PLAIN.findIndex(([at]) => at > y);
  const [a, b] = [PLAIN[i - 1], PLAIN[i]];
  return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
}
function broadHeight(x: number, y: number): number {
  const dy = y - PEAK_GROUND;
  const far = span(x - PEAK.x, dy < 0 ? dy * PEAK.back : dy);
  const cone = PEAK.h - PEAK.slope * far + PEAK.spire * Math.exp(-far / PEAK.spireWidth);
  const plain = plainAt(y);
  const k = 22;
  const blend = clamp01(0.5 + (0.5 * (cone - plain)) / k);
  return mix(plain, cone, blend) + k * blend * (1 - blend);
}
/** Ground row of something seen at (x, y) on the broad shape of the land. */
function broadGround([x, y]: SketchPoint): Point2D {
  let ground = y + PEAK.h + PEAK.spire;
  while (ground > y && ground - broadHeight(x, ground) > y) ground -= 1;
  return { x, y: ground };
}

function coastField(cols: number, rows: number): Float32Array {
  // Measured on a coarse grid and interpolated; the raggedness comes from the noise
  const step = 3;
  const [cc, rr] = [Math.ceil(cols / step) + 2, Math.ceil(rows / step) + 2];
  const polygon = COAST.map(toWorld);
  const coarse: HeightGrid = { cell: CELL * step, cols: cc, rows: rr, heights: new Float32Array(cc * rr) };
  for (let r = 0; r < rr; r++) {
    for (let c = 0; c < cc; c++) {
      const p = { x: c * CELL * step, y: r * CELL * step };
      let d = Infinity;
      for (let i = 0; i < polygon.length; i++) d = Math.min(d, distToSegment(p, polygon[i], polygon[(i + 1) % polygon.length]));
      coarse.heights[r * cc + c] = d * (isPointInPolygon(p, polygon) ? 1 : -1);
    }
  }
  const out = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [x, y] = [c * CELL, r * CELL];
      const d = heightAt(coarse, x, y);
      const ragged = (noise(x / 150, y / 150, 3) - 0.5) * 70 + (noise(x / 52, y / 52, 4) - 0.5) * 30;
      const calm = smooth(HARBOUR.low, HARBOUR.high, span(x / SX - HARBOUR.at[0], y / SY + SKETCH_TOP - HARBOUR.at[1]));
      out[r * cols + c] = d + ragged * calm;
    }
  }
  return out;
}

interface Box { left: number; right: number; top: number; bottom: number }
const boxOf = (points: readonly Point2D[]): Box => ({
  left: Math.min(...points.map((p) => p.x)), right: Math.max(...points.map((p) => p.x)),
  top: Math.min(...points.map((p) => p.y)), bottom: Math.max(...points.map((p) => p.y))
});

/** `valley` widens the slopes beside it. */
interface Stroke { x: number; y: number; h: number; half: number; valley?: number }

export function buildIsland(): Island {
  const cols = Math.floor((SKETCH_WIDTH * SX) / CELL) + 2;
  const rows = Math.floor(((SKETCH_BOTTOM - SKETCH_TOP) * SY) / CELL) + 2;
  const size = cols * rows;
  const grid: HeightGrid = { cell: CELL, cols, rows, heights: new Float32Array(size) };
  const { heights } = grid;
  const coast = coastField(cols, rows);
  const sand = new Float32Array(size);
  const maxHeight = (PEAK.h + PEAK.spire + 60) * SY;

  // 1. Mountain, spurs, hills, shore
  const ridges = RIDGES.map((ridge) => ({ ...ridge, ground: ridge.line.map(broadGround) }));
  const valleys = VALLEYS.map((valley) => ({ ...valley, ground: valley.line.map(broadGround) }));
  /** How near p is to a line, from 1 on it to 0 at `width` away. */
  const nearness = (p: Point2D, { ground, width }: { ground: Point2D[]; width: number }, box: Box) => {
    if (p.x < box.left - width || p.x > box.right + width || p.y < box.top - width || p.y > box.bottom + width) return 0;
    let near = Infinity;
    for (let k = 0; k < ground.length - 1; k++) near = Math.min(near, distToSegment(p, ground[k], ground[k + 1]));
    return Math.max(0, 1 - near / width);
  };
  const [ridgeBoxes, valleyBoxes] = [ridges, valleys].map((lines) => lines.map(({ ground }) => boxOf(ground)));
  const hills = HILLS.map((hill) => ({ ...hill, ground: broadGround(hill.at) }));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const d = coast[i];
      const p = { x: (c * CELL) / SX, y: (r * CELL) / SY + SKETCH_TOP };
      if (d < -40) {
        heights[i] = -40;
        continue;
      }
      const plain = plainAt(p.y);
      let h = broadHeight(p.x, p.y);
      const wild = smooth(8, 90, h - plain);
      if (wild > 0) {
        const [wx, wy] = [p.x + (noise(p.x / 24, p.y / 24, 7) - 0.5) * 26, p.y + (noise(p.x / 24, p.y / 24, 8) - 0.5) * 26];
        const bent = { x: wx, y: wy };
        let [spur, hollow] = [0, 0];
        ridges.forEach((ridge, k) => { spur = Math.max(spur, ridge.rise * nearness(bent, ridge, ridgeBoxes[k])); });
        valleys.forEach((valley, k) => {
          const near = nearness(bent, valley, valleyBoxes[k]);
          hollow = Math.max(hollow, valley.depth * near * (2 - near));
        });
        const crag = 1 - Math.abs(2 * noise(wx / 30, wy / 46, 5) - 1);
        const fine = 1 - Math.abs(2 * noise(wx / 12, wy / 19, 6) - 1);
        h += wild * (spur - hollow + (crag - 0.5) * 24 + (fine - 0.5) * 9);
      }
      for (const hill of hills) {
        const q = 1 - ((p.x - hill.ground.x) ** 2 + (p.y - hill.ground.y) ** 2) / hill.r ** 2;
        if (q > 0) h += hill.h * q * q;
      }
      h += (noise(p.x / 40, p.y / 40, 9) - 0.5) * 6;
      const port = 1 - smooth(HARBOUR.low, HARBOUR.high, span(p.x - HARBOUR.at[0], p.y - HARBOUR.at[1]));
      h = mix(h, 7 + clamp01(d / 500) * 16, port);
      let beach = 0;
      for (const b of BEACHES) beach = Math.max(beach, 1 - smooth(b.r * 0.6, b.r, span(p.x - b.at[0], p.y - b.at[1])));
      sand[i] = beach * (1 - smooth(90, 190, d));
      const cliff = d < 0 ? d : smooth(0, 40, d) * h * SY + d * 0.1;
      heights[i] = Math.min(h * SY, mix(cliff, d * 0.34, beach), d < 0 ? 0 : d * 1.9 + 130);
    }
  }

  // Draws a line of circles on the map: level inside `half`, then easing back to the land over `blend`
  const stamp = (strokes: readonly Stroke[], blendOf: (rise: number) => number, distance: Float32Array | null, sink = 0) => {
    const near = new Float32Array(size).fill(FAR);
    const level = new Float32Array(size);
    const wide = new Float32Array(size);
    const reach = 420;
    let [top, bottom] = [rows, -1];
    for (const { x, y, h, half, valley = 0 } of strokes) {
      const R = half + reach;
      const [c0, c1] = [Math.max(0, Math.ceil((x - R) / CELL)), Math.min(cols - 1, Math.floor((x + R) / CELL))];
      const [r0, r1] = [Math.max(0, Math.ceil((y - R) / CELL)), Math.min(rows - 1, Math.floor((y + R) / CELL))];
      [top, bottom] = [Math.min(top, r0), Math.max(bottom, r1)];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const d = span(c * CELL - x, r * CELL - y) - half;
          const i = r * cols + c;
          if (d >= near[i]) continue;
          near[i] = d;
          level[i] = h;
          wide[i] = valley;
        }
      }
    }
    for (let i = top * cols; i < (bottom + 1) * cols; i++) {
      if (near[i] === FAR) continue;
      if (distance) distance[i] = Math.min(distance[i], near[i]);
      if (coast[i] <= 0) continue;
      const t = smooth(0, Math.min(reach, blendOf(Math.abs(heights[i] - level[i])) * (1 + wide[i])), near[i]);
      heights[i] = mix(level[i] - (near[i] < 0 ? sink : 0), heights[i], t);
    }
  };

  // Snowmelt has cut ravines all over the mountain
  const softness = heights.map((h, i) => (coast[i] > 200 ? smooth(150, 215, h / SY) : 0));
  erode(grid, softness, { rounds: 4, depth: 2.6, deepest: 34 });

  // 2. Shelves and roads
  for (const { at, h, r, blend } of SHELVES) {
    const p = toWorld([at[0], at[1] + h]);
    stamp([{ ...p, h: h * SY, half: r * SX }], () => blend * SX, null);
  }
  const roadEdge = new Float32Array(size).fill(FAR);
  const pick = (at: SketchPoint) => {
    const p = toWorld(at);
    return groundAtDrawn(grid, p.x, p.y, maxHeight);
  };
  const roadLines = ROADS.map((line) => line.map(pick));
  /** A way that follows the ground but irons out its bumps. */
  const onGround = (line: readonly Point2D[], half: number): Stroke[] => {
    const course = buildRiverCourse(line.map((p) => ({ ...p, width: 1 })), { spacing: CELL });
    const raw = course.samples.map((p) => heightAt(grid, p.x, p.y));
    const window = 9;
    return course.samples.map((p, i) => {
      const part = raw.slice(Math.max(0, i - window), i + window + 1);
      return { x: p.x, y: p.y, h: part.reduce((a, b) => a + b, 0) / part.length, half };
    });
  };
  for (const line of roadLines) stamp(onGround(line, ROAD_HALF), (rise) => 40 + rise * 0.6, roadEdge);
  for (const { line, h } of FOOTPATHS) {
    if (h === undefined) {
      stamp(onGround(line.map(pick), PATH_HALF), (rise) => 24 + rise * 0.5, roadEdge);
      continue;
    }
    const course = buildRiverCourse(line.map(([x, y]) => ({ ...toWorld([x, y + h]), width: 1 })), { spacing: CELL });
    stamp(course.samples.map((p) => ({ x: p.x, y: p.y, h: h * SY, half: PATH_HALF })), (rise) => 14 + rise * 0.3, roadEdge);
  }

  // 3. Running water
  const water = new Float32Array(size).fill(FAR);
  const streams = STREAMS.map((plan): Stream => {
    const course = courseOf(plan);
    // Where the plan gives no height the water lies a little below the ground, and never below what comes after
    const lying: LevelPoint[] = [];
    for (let i = plan.points.length - 1; i >= 0; i--) {
      const { at, h, drop } = plan.points[i];
      const ground = pick(at);
      lying.unshift({ at, drop, h: h ?? Math.max((lying[0]?.h ?? 0) + 1, heightAt(grid, ground.x, ground.y) / SY - 5) });
    }
    return { plan, course, levels: waterLevels(lying, course), rocks: rocksOf(plan, course) };
  });
  const pool: Pond = { ...toWorld(POOL.at), rx: POOL.rx, ry: POOL.ry };
  const poolStrokes: Stroke[] = [];
  for (let y = -pool.ry; y <= pool.ry; y += CELL * 1.5) {
    for (let x = -pool.rx; x <= pool.rx; x += CELL * 1.5) {
      const inside = pondShore(pool, pool.x + x, pool.y + y);
      if (inside > 0) poolStrokes.push({ x: pool.x + x, y: pool.y + y + POOL.h * SY, h: POOL.h * SY, half: inside + 16 });
    }
  }
  const streamStrokes = streams.flatMap(({ course, levels }) => course.samples.flatMap((p, i): Stroke[] => (
    i % 2 && !p.onFall ? [] : [{ x: p.x, y: p.y + levels[i], h: levels[i], half: p.halfWidth + 16, valley: 1.8 * smooth(170, 220, levels[i] / SY) }]
  )));
  stamp([...streamStrokes, ...poolStrokes], (rise) => 34 + rise * 0.5, water, 8);
  const network = buildRiverNetwork(streams.map((s) => s.course), {
    sea: (x, y) => -sampleGrid(grid, coast, x, y), ponds: [pool]
  });
  const brookEdge = new Float32Array(size).fill(FAR);
  const threads = carveBrooks(grid, streams, water, brookEdge, maxHeight);
  for (let i = 0; i < size; i++) water[i] += 16;

  // 4. What grows where
  const [wood, pasture, bare] = [new Float32Array(size), new Float32Array(size), new Float32Array(size)];
  const thicket = new Uint8Array(size);
  const road = roadEdge.map((d) => d + ROAD_HALF);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (coast[i] < 24) continue;
      const h = heights[i] / SY;
      const seen: SketchPoint = [(c * CELL) / SX, (r * CELL) / SY + SKETCH_TOP - h];
      const rough = (noise(seen[0] / 22, seen[1] / 22, 11) - 0.5) * 36;
      const inside = (at: SketchPoint, radius: number) => {
        const [dx, dy, far] = [seen[0] - at[0], seen[1] - at[1], radius + 26];
        return dx > far || dx < -far || dy > far || dy < -far ? 0 : smooth(-8, 8, radius - Math.sqrt(dx * dx + dy * dy) + rough);
      };
      for (const p of PASTURES) pasture[i] = Math.max(pasture[i], inside(p.at, p.r));
      for (const p of CLEARINGS) bare[i] = Math.max(bare[i], inside(p.at, p.r));
      let w = 0;
      for (const p of WOODS) {
        const v = inside(p.at, p.r);
        w = Math.max(w, v);
        if (p.thicket && v > 0.5) thicket[i] = 1;
      }
      const flank = smooth(10, 30, h - plainAt((r * CELL) / SY + SKETCH_TOP)) * (1 - smooth(150, 225, h));
      w = Math.max(w * (1 - pasture[i] * 0.9), flank * (1 - pasture[i]) * smooth(0.3, 0.52, noise(seen[0] / 34, seen[1] / 34, 12) + 0.12));
      wood[i] = w * (1 - bare[i]) * (1 - sand[i]) * smooth(14, 44, roadEdge[i]) * smooth(26, 50, water[i]) * smooth(24, 60, brookEdge[i]) * smooth(24, 60, coast[i]);
      if (wood[i] < 0.3) thicket[i] = 0;
    }
  }

  // 5. Bridges
  const deck = new Float32Array(size).fill(NaN);
  const gateCells: Record<GateId, number[]> = { troll: [] };
  const layDeck = (points: Deck['points'], half: number, each?: (cell: number) => void) => {
    for (const p of points) {
      for (let r = Math.ceil((p.y - half) / CELL); r * CELL <= p.y + half; r++) {
        for (let c = Math.ceil((p.x - half) / CELL); c * CELL <= p.x + half; c++) {
          if (Math.hypot(c * CELL - p.x, r * CELL - p.y) > half) continue;
          deck[r * cols + c] = p.h;
          each?.(r * cols + c);
        }
      }
    }
  };
  const decks = BRIDGES.map((plan): Deck => {
    const ends = [pick(plan.line[0]), pick(plan.line[plan.line.length - 1])].map((p) => ({ ...p, h: heightAt(grid, p.x, p.y) }));
    const seen = buildRiverCourse(plan.line.map((at) => ({ ...toWorld(at), width: 1 })), { spacing: 8 }).samples;
    const points = seen.map((p, i) => {
      const t = i / (seen.length - 1);
      const h = mix(ends[0].h, ends[1].h, t) + Math.sin(Math.PI * t) * plan.arch * SY;
      return { x: p.x, y: p.y + h, h };
    });
    layDeck(points, plan.width / 2, (i) => { if (plan.id === 'troll') gateCells.troll.push(i); });
    return { plan, points };
  });

  layDeck(buildRiverCourse(PASSAGE.line.map((at) => ({ ...toWorld(at), width: 1 })), { spacing: 8 }).samples
    .map((p) => ({ x: p.x, y: p.y + PASSAGE.h * SY, h: PASSAGE.h * SY })), PASSAGE.width / 2);

  // 6. Things and trees
  const props = PROPS.map((p): Standing<PropKind> & { solid: number } => {
    const afloat = p.kind === 'ship' || p.kind === 'boat' || p.kind === 'jetty' || p.kind === 'lilies';
    const at = afloat ? toWorld(p.at) : pick(p.at);
    return { kind: p.kind, ...at, h: afloat ? 0 : heightAt(grid, at.x, at.y), size: p.size, flip: Boolean(p.flip), solid: p.solid ?? 0 };
  });
  const trees = plantTrees(grid, { wood, thicket, pasture, road, water, maxHeight, props });

  // 7. Where one can walk
  const cost = new Float32Array(size);
  const blocked: (BlockReason | null)[] = new Array(size).fill(null);
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const i = r * cols + c;
      const slope = Math.hypot(heights[i + 1] - heights[i - 1], heights[i + cols] - heights[i - cols]) / (2 * CELL);
      const onRoad = roadEdge[i] < 4;
      if (!Number.isNaN(deck[i])) blocked[i] = null;
      else if (coast[i] < 14) blocked[i] = 'sea';
      else if (water[i] < 14) blocked[i] = 'river';
      else if (onRoad) blocked[i] = null;
      else if (thicket[i]) blocked[i] = 'thicket';
      else if (slope > MAX_CLIMB) blocked[i] = 'steep';
      cost[i] = blocked[i] ? 0 : onRoad || !Number.isNaN(deck[i]) ? 1 : 1.35 + slope;
    }
  }
  for (const p of props) {
    if (!p.solid) continue;
    for (let r = Math.ceil((p.y - p.solid) / CELL); r * CELL <= p.y + p.solid * 0.5; r++) {
      for (let c = Math.ceil((p.x - p.solid) / CELL); c * CELL <= p.x + p.solid; c++) {
        if (Math.hypot(c * CELL - p.x, r * CELL - p.y) > p.solid) continue;
        blocked[r * cols + c] = 'thing';
        cost[r * cols + c] = 0;
      }
    }
  }

  const places = Object.fromEntries(Object.entries(PLACES).map(([id, { at }]) => [id, pick(at)])) as Record<PlaceId, Point2D>;
  // Behind the water there is no ground to be seen
  const inner = toWorld(PLACES.hollow.at);
  places.hollow = { x: inner.x, y: inner.y + PASSAGE.h * SY };
  const landing = streams[0].course.samples.reduce((a, b) => (b.fallen > a.fallen ? b : a));
  const falls = { left: landing.x - landing.halfWidth, right: landing.x + landing.halfWidth, top: landing.y - landing.fallHeight, bottom: landing.y };
  return { grid, maxHeight, coast, road, water, sand, wood, pasture, bare, deck, gateCells, cost, blocked, streams, network, ponds: [pool], threads, decks, trees, props, places, falls };
}

type LevelPoint = Pick<StreamPoint, 'at' | 'drop'> & { h: number };

/** The way a stream takes. It does not depend on the land. */
export function courseOf(plan: StreamPlan): RiverCourse {
  const points = plan.points.map(({ at, width, drop }) => ({ ...toWorld(at), width, ...(drop ? { drop: drop * SY } : {}) }));
  return buildRiverCourse(points, { rapids: rapidsOf(plan, buildRiverCourse(points)) });
}

function rapidsOf({ points }: StreamPlan, { samples }: RiverCourse) {
  return points.flatMap(({ at, rapid }) => {
    if (!rapid) return [];
    const p = toWorld(at);
    const away = (q: Point2D) => Math.hypot(q.x - p.x, q.y - p.y);
    return [{ s: samples.reduce((a, b) => (away(b) < away(a) ? b : a)).s, reach: 260, strength: rapid }];
  });
}

/** Finest and widest the snowmelt gets, in world units. */
const [BROOK_FINEST, BROOK_WIDEST] = [2.5, 18];
/** Snowmelt from this many cells makes a brook. */
const BROOK_AREA = 70;
/** Brooks run on ground above this, in sketch units; lower down the woods hide them. */
const BROOK_LINE = 200;

/**
 * Lets the snowmelt find its own way down into the streams, and cuts a gully along each brook so that it lies in the
 * land. Returns the brooks as drawn; what a ridge in front hides is left out.
 */
function carveBrooks(
  grid: HeightGrid, streams: readonly Stream[], water: Float32Array, edge: Float32Array, maxHeight: number
): RiverCourse[] {
  const { cell, cols, rows, heights } = grid;
  const inside = Uint8Array.from(heights, (h) => (h > BROOK_LINE * SY ? 1 : 0));
  const outlet = new Uint8Array(heights.length);
  for (let i = cols; i < heights.length - cols; i++) {
    if (inside[i]) outlet[i] = water[i] < 0 ? 1 : 0;
    // Elsewhere the water runs off the mountain and is not followed
    else outlet[i] = inside[i - 1] || inside[i + 1] || inside[i - cols] || inside[i + cols] ? 1 : 0;
  }
  const flow = drain(grid, outlet, inside);
  const beds = streams.flatMap(({ course, levels }) => course.samples.map((p, i) => ({ x: p.x, y: p.y + levels[i], h: levels[i] })));
  interface Bed extends Point2D { h: number }
  const laid = new Map<number, Bed>();
  const brooks: { bed: Bed[]; widths: number[] }[] = [];
  for (const line of traceBrooks(flow, BROOK_AREA, 9)) {
    const last = line[line.length - 1];
    const from = { x: (last % cols) * cell, y: Math.floor(last / cols) * cell };
    let end = laid.get(last);
    if (!end) {
      if (water[last] >= 0) continue;
      const away = (p: Point2D) => Math.hypot(p.x - from.x, p.y - from.y);
      end = beds.reduce((a, b) => (away(b) < away(a) ? b : a));
    }
    const raw = line.map((i) => ({ x: (i % cols) * cell, y: Math.floor(i / cols) * cell }));
    raw[raw.length - 1] = end;
    // The grid knows only eight directions; a running mean gives the bends back
    const bed = raw.map((p, i): Bed => {
      const reach = Math.min(3, i, raw.length - 1 - i);
      const part = raw.slice(i - reach, i + reach + 1);
      const at = { x: part.reduce((a, q) => a + q.x, 0) / part.length, y: part.reduce((a, q) => a + q.y, 0) / part.length };
      return { ...at, h: heightAt(grid, at.x, at.y) };
    });
    const widths = line.map((i) => Math.min(BROOK_WIDEST, BROOK_FINEST + 0.32 * Math.sqrt(Math.max(0, flow.area[i] - BROOK_AREA))));
    widths[widths.length - 1] = widths[widths.length - 2];
    bed[bed.length - 1] = end;
    for (let i = bed.length - 2; i >= 0; i--) {
      const depth = (14 + widths[i] * 3.2) * smooth(0, 14, i);
      bed[i].h = Math.max(bed[i + 1].h + 0.5, bed[i].h - depth);
    }
    bed.forEach((p, i) => {
      if (!laid.has(line[i])) laid.set(line[i], p);
      if (i === bed.length - 1) return;
      const next = bed[i + 1];
      const reach = 130;
      for (let r = Math.max(0, Math.ceil((p.y - reach) / cell)); r <= Math.min(rows - 1, (p.y + reach) / cell); r++) {
        for (let c = Math.max(0, Math.ceil((p.x - reach) / cell)); c <= Math.min(cols - 1, (p.x + reach) / cell); c++) {
          const at = r * cols + c;
          const away = distToSegment({ x: c * cell, y: r * cell }, p, next) - widths[i] / 2;
          edge[at] = Math.min(edge[at], away);
          if (away > reach - 20 || water[at] < 0) continue;
          // Sides that open out as they rise, so the gully has no rim
          const side = Math.max(0, away - 8);
          heights[at] = Math.min(heights[at], p.h + side * 0.5 + (side * side) / 110);
        }
      }
    });
    brooks.push({ bed, widths });
  }
  return brooks.flatMap(({ bed, widths }) => {
    let first = 0;
    bed.forEach((p, i) => {
      if (i < bed.length - 1 && groundAtDrawn(grid, p.x, p.y - p.h - 6, maxHeight).y > p.y + 60) first = i + 1;
    });
    if (bed.length - first < 7) return [];
    const shown = bed.flatMap((p, i) => (i < first || ((i - first) % 2 && i < bed.length - 1) ? [] : [{ x: p.x, y: p.y - p.h, width: widths[i] * smooth(-4, 10, i - first) + 1 }]));
    return [buildRiverCourse(shown)];
  });
}

function waterLevels(points: readonly LevelPoint[], { samples }: RiverCourse): Float32Array {
  const known: { i: number; h: number }[] = [];
  let from = 0;
  for (const { at, h, drop } of points) {
    const p = toWorld(at);
    let best = from;
    for (let i = from; i < samples.length; i++) {
      if (Math.hypot(samples[i].x - p.x, samples[i].y - p.y) < Math.hypot(samples[best].x - p.x, samples[best].y - p.y)) best = i;
    }
    known.push({ i: best, h: h * SY });
    from = best;
    if (!drop) continue;
    // Lip, the two ends of the falling face, landing
    known.push({ i: best + 1, h: h * SY }, { i: best + 2, h: (h - drop) * SY }, { i: best + 3, h: (h - drop) * SY });
    from = best + 3;
  }
  const levels = new Float32Array(samples.length);
  for (let k = 0; k < known.length - 1; k++) {
    const [a, b] = [known[k], known[k + 1]];
    for (let i = a.i; i <= b.i; i++) levels[i] = b.i === a.i ? b.h : mix(a.h, b.h, (i - a.i) / (b.i - a.i));
  }
  for (let i = known[known.length - 1].i; i < samples.length; i++) levels[i] = known[known.length - 1].h;
  return levels;
}

/** Rocks along the lip of each ledge on the raft's way, all but where the water is smooth. */
function ledgeRocks(plan: StreamPlan, course: RiverCourse) {
  const drops = plan.points.filter((p) => p.drop);
  const lips = course.samples.filter((p) => p.onFall && p.fallen === 0);
  return lips.flatMap((lip, i) => {
    const { gap } = drops[i];
    if (gap === undefined || gap === null) return [];
    const side = -Math.sign(gap);
    return [0.86, 0.5, 0.12, -0.94].map((across, k) => ({ ...riverPointAt(course, lip.s - 10 - (k % 2) * 12, side * across), r: 19 + (k % 2) * 5 }));
  });
}

function rocksOf(plan: StreamPlan, course: RiverCourse) {
  if (plan.id !== 'main') return [];
  return RIVER_ROCKS.map(({ at, across, r }) => ({ ...riverPointAt(course, course.length * at, across), r })).concat(ledgeRocks(plan, course));
}

function plantTrees(
  grid: HeightGrid,
  { wood, thicket, pasture, road, water, maxHeight, props }: {
    road: Float32Array; water: Float32Array; wood: Float32Array; thicket: Uint8Array; pasture: Float32Array; maxHeight: number; props: readonly { x: number; y: number; solid: number }[];
  }
): Standing<TreeKind>[] {
  const { heights, cols, rows } = grid;
  const trees: Standing<TreeKind>[] = [];
  const gap = 56;
  for (let j = 0; j * gap < (rows - 2) * CELL; j++) {
    for (let k = 0; k * gap < (cols - 2) * CELL; k++) {
      const x = (k + 0.15 + lattice(k, j, 21) * 0.7) * gap;
      const y = (j + 0.15 + lattice(k, j, 22) * 0.7) * gap;
      const cell = Math.round(y / CELL) * cols + Math.round(x / CELL);
      const lone = pasture[cell] > 0.9 && lattice(k, j, 25) > 0.985 && road[cell] > 70 && water[cell] > 50;
      if (!lone && sampleGrid(grid, wood, x, y) < 0.35 + lattice(k, j, 23) * 0.4) continue;
      if (props.some((p) => Math.abs(p.x - x) < p.solid + 40 && y > p.y - p.solid - 20 && y < p.y + p.solid + 90)) continue;
      const h = heightAt(grid, x, y);
      if (h <= 0) continue;
      // Hidden behind a rise: the ground in front reaches above its foot
      if (groundAtDrawn(grid, x, y - h - 24, maxHeight).y > y + 32) continue;
      const high = h / SY;
      const pick = lattice(k, j, 24);
      const kind: TreeKind = high + pick * 24 > 185 ? 'snow_pine'
        : thicket[cell] && pick < 0.3 ? 'bramble'
          : high > 80 || noise(x / 420, y / 420, 13) + (pick - 0.5) * 0.5 > 0.5 ? 'pine' : 'oak';
      const base = kind === 'bramble' ? 80 : kind === 'oak' ? 128 : 158;
      trees.push({ kind, x, y, h, size: base * (0.8 + lattice(k, j, 26) * 0.4) * (high > 150 ? 0.82 : 1), flip: pick * 7 % 1 > 0.5 });
    }
  }
  return trees;
}

export const cellOf = ({ grid: { cols, rows } }: Island, p: Point2D): number =>
  Math.max(0, Math.min(rows - 1, Math.round(p.y / CELL))) * cols + Math.max(0, Math.min(cols - 1, Math.round(p.x / CELL)));

/** Height someone stands at: on the ground, or on a bridge deck. */
export function standingHeight(island: Island, p: Point2D): number {
  const onDeck = island.deck[cellOf(island, p)];
  return Number.isNaN(onDeck) ? heightAt(island.grid, p.x, p.y) : onDeck;
}

export interface WalkMap {
  cost: Float32Array;
  regions: Int32Array;
}

/** Walking costs and connected regions with the given gates closed. */
export function walkMap(island: Island, closed: readonly GateId[] = []): WalkMap {
  const cost = island.cost.slice();
  for (const gate of closed) for (const i of island.gateCells[gate]) cost[i] = 0;
  return { cost, regions: labelRegions(Uint8Array.from(cost, (c) => (c > 0 ? 1 : 0)), island.grid.cols) };
}

/** How far below the edge of a deck its arches stand, in world units. */
export const ARCH_FOOT = 74;

/** Stretches of a deck with water below, as pairs of indices into its points. Each gets one arch, and no pier. */
export function channelsUnder({ network: n }: Pick<Island, 'network'>, { plan, points }: Deck): [number, number][] {
  const wet = points.map(({ x, y, h }) => {
    const [c, r] = [Math.round((x - n.x) / n.cell), Math.round((y - h + plan.width / 2 + ARCH_FOOT * 0.7 - n.y) / n.cell)];
    return c >= 0 && c < n.cols && r >= 0 && r < n.rows && n.shore[r * n.cols + c] > -6;
  });
  const spans: [number, number][] = [];
  wet.forEach((w, i) => {
    if (w && !wet[i - 1]) spans.push([i, i]);
    if (w) spans[spans.length - 1][1] = i;
  });
  return spans.filter(([from, to]) => to - from > 4);
}
