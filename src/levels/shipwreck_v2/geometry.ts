import { isPointInPolygon } from '../../logic/geometry.ts';
import type {
  ObstacleSegment,
  Point2D,
  ProceduralGeometry,
  WallPolylineObject
} from '../../types/index.ts';

export const SW2_WORLD_WIDTH = 320;
export const SW2_WORLD_HEIGHT = 250;
export const SW2_SCREENS_X = SW2_WORLD_WIDTH / 100; // 3.2
export const SW2_SCREENS_Y = SW2_WORLD_HEIGHT / 188; // ~1.33

export const SW2_PNG_WIDTH = 310;
export const SW2_PNG_HEIGHT = 195;
export const SW2_CENTER: Readonly<Point2D> = { x: 162, y: 128 };
export const SW2_TILT_DEG = -22;

const THETA_RAD = (SW2_TILT_DEG * Math.PI) / 180;
const COS_T = Math.cos(THETA_RAD);
const SIN_T = Math.sin(THETA_RAD);

/**
 * Horizontal world-space waterline inside the tilted ship:
 * Because the ship is tilted -22 deg (bow-up-right), the upper bow cabin
 * emerges naturally above `AIR_POCKET_Y_V2 = 117` to form the dry Air Pocket.
 */
export const AIR_POCKET_Y_V2 = 117;

/**
 * Maps upright PNG percentage coordinates `(uPct, vPct)` in `0..100 x 0..100`
 * into tilted isotropic world coordinates (`320 x 250`).
 */
export function shipPctToWorld(uPct: number, vPct: number): Point2D {
  const lu = (uPct / 100 - 0.5) * SW2_PNG_WIDTH;
  const lv = (vPct / 100 - 0.5) * SW2_PNG_HEIGHT;
  return {
    x: Number((SW2_CENTER.x + lu * COS_T - lv * SIN_T).toFixed(2)),
    y: Number((SW2_CENTER.y + lu * SIN_T + lv * COS_T).toFixed(2))
  };
}

// Compute exact world-space waterline crossing points along the watertight bow bulkhead (u = 59.5)
// and the curved right bow wall (u = 74.5 -> 75 -> 73).
const bowBulkheadTop = shipPctToWorld(59.5, 43.5);
const bowBulkheadMid = shipPctToWorld(59.5, 60.0);
const tLeftWater = Math.max(
  0,
  Math.min(1, (AIR_POCKET_Y_V2 - bowBulkheadTop.y) / (bowBulkheadMid.y - bowBulkheadTop.y))
);

export const AIR_POCKET_LEFT_WORLD: Readonly<Point2D> = {
  x: Number((bowBulkheadTop.x + tLeftWater * (bowBulkheadMid.x - bowBulkheadTop.x)).toFixed(2)),
  y: AIR_POCKET_Y_V2
};

const bowRightUpper = shipPctToWorld(74.8, 55.0);
const bowRightLower = shipPctToWorld(74.8, 62.0);
const tRightWater = Math.max(
  0,
  Math.min(1, (AIR_POCKET_Y_V2 - bowRightUpper.y) / (bowRightLower.y - bowRightUpper.y))
);

export const AIR_POCKET_RIGHT_WORLD: Readonly<Point2D> = {
  x: Number((bowRightUpper.x + tRightWater * (bowRightLower.x - bowRightUpper.x)).toFixed(2)),
  y: AIR_POCKET_Y_V2
};

export const SHIPWRECK_V2_AIR_POCKET_RETURN_POS: Readonly<Point2D & { zone: number }> = {
  ...shipPctToWorld(67.2, 51.0),
  zone: 5
};

/**
 * Upright PNG-% points outlining the inner cutaway hull perimeter.
 * Left stern breach (`u = 18..24, v = 54..71`) forms a tucked entry bay inside the torn hull.
 */
export const UPRIGHT_HULL_OUTLINE_PCT: readonly Point2D[] = [
  { x: 18.5, y: 69.5 }, // Stern breach bottom lip
  { x: 18.0, y: 58.0 }, // Stern breach top lip
  { x: 24.0, y: 53.0 }, // Upper stern step
  { x: 24.5, y: 44.5 }, // Upper gun deck stern corner
  { x: 42.0, y: 44.0 }, // Midship upper rail
  { x: 59.5, y: 43.5 }, // Bow bulkhead top
  { x: 72.8, y: 42.6 }, // Forecastle roof peak
  { x: 75.0, y: 49.0 }, // Curved bow upper wall
  { x: 74.8, y: 61.0 }, // Bow waterline wall
  { x: 72.5, y: 73.5 }, // Bow bilge curve
  { x: 66.0, y: 76.8 }, // Forward keel floor
  { x: 48.0, y: 76.8 }, // Midship keel floor
  { x: 25.5, y: 76.5 }, // Stern bilge corner
  { x: 23.0, y: 71.0 }  // Broken stern keel step
];

export const SHIPWRECK_V2_HULL_POLYGON: readonly Point2D[] = UPRIGHT_HULL_OUTLINE_PCT.map((p) =>
  shipPctToWorld(p.x, p.y)
);

export const AIR_POCKET_POLYGON_V2: readonly Point2D[] = [
  AIR_POCKET_LEFT_WORLD,
  bowBulkheadTop,
  shipPctToWorld(72.8, 42.6),
  shipPctToWorld(75.0, 49.0),
  bowRightUpper,
  AIR_POCKET_RIGHT_WORLD
];

export const SHIPWRECK_V2_CAMP_POS: Readonly<Point2D> = shipPctToWorld(22.0, 64.5);

export function isInShipwreckV2AirPocket(x: number, y: number): boolean {
  if (y > AIR_POCKET_Y_V2 + 0.5) return false;
  return isPointInPolygon({ x, y }, AIR_POCKET_POLYGON_V2);
}

export function isInsideShipwreckV2Hull(x: number, y: number): boolean {
  return isPointInPolygon({ x, y }, SHIPWRECK_V2_HULL_POLYGON);
}

export interface ShipwreckV2Geometry extends ProceduralGeometry {
  worldWidth: number;
  worldHeight: number;
  campPos: Point2D;
  wallPolylines: WallPolylineObject[];
  interiorWallsPct: Array<{ a: Point2D; b: Point2D; kind: 'bulkhead' | 'deck' | 'watertight' }>;
  decorItemsPct: Array<{
    id: string;
    kind: 'barrel' | 'crate' | 'cannon' | 'chain' | 'porthole' | 'kelp' | 'ladder';
    uPct: number;
    vPct: number;
    rot?: number;
  }>;
  roomConnections: Array<{ from: string; to: string; kind: 'door' | 'hatch' }>;
}

/**
 * Converts the tilted Ship Wreck v2 outer hull polygon, procedural interior bulkheads/decks,
 * and (while Merman) the horizontal bow Air Pocket waterline barrier into ObstacleSegments.
 */
export function getShipwreckV2ObstacleSegments(
  _puzzleEntities: unknown = [],
  _unlockedZones: readonly number[] | null | undefined = undefined,
  _defeated: readonly string[] = [],
  _screens = SW2_SCREENS_Y,
  geometry: ProceduralGeometry | null = null,
  isTransformed = true
): ObstacleSegment[] {
  const segments: ObstacleSegment[] = [
    { a: { x: 0, y: 0 }, b: { x: SW2_WORLD_WIDTH, y: 0 }, blocksSight: false },
    { a: { x: SW2_WORLD_WIDTH, y: 0 }, b: { x: SW2_WORLD_WIDTH, y: SW2_WORLD_HEIGHT }, blocksSight: false },
    { a: { x: SW2_WORLD_WIDTH, y: SW2_WORLD_HEIGHT }, b: { x: 0, y: SW2_WORLD_HEIGHT }, blocksSight: false },
    { a: { x: 0, y: SW2_WORLD_HEIGHT }, b: { x: 0, y: 0 }, blocksSight: false }
  ];

  // Outer hull perimeter segments (all block movement and sight)
  const hull = SHIPWRECK_V2_HULL_POLYGON;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    segments.push({
      a: { x: a.x, y: a.y },
      b: { x: b.x, y: b.y },
      isOuterWall: true,
      blocksSight: true
    });
  }

  // Procedural interior walls (bulkheads & decks) stored in geometry.wallPolylines
  const polylines = geometry?.wallPolylines || [];
  for (const poly of polylines) {
    const pts = Array.isArray(poly) ? poly : poly?.points;
    if (!pts || pts.length < 2) continue;
    const closed = !Array.isArray(poly) && Boolean(poly?.closed);
    const limit = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < limit; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      segments.push({
        a: { x: a.x, y: a.y },
        b: { x: b.x, y: b.y },
        isOuterWall: false,
        blocksSight: true
      });
    }
  }

  // While Merman (`isTransformed = true`), the trapped bow waterline acts as a physical barrier
  // while leaving line-of-sight into the dry bow cabin open (`blocksSight: false`).
  if (isTransformed) {
    segments.push({
      a: { x: AIR_POCKET_LEFT_WORLD.x, y: AIR_POCKET_Y_V2 },
      b: { x: AIR_POCKET_RIGHT_WORLD.x, y: AIR_POCKET_Y_V2 },
      isAirBarrier: true,
      blocksSight: false
    });
  }

  return segments;
}
