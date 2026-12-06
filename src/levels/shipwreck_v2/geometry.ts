import { isPointInPolygon } from '../../logic/geometry.ts';
import type {
  ObstacleSegment,
  Point2D,
  ProceduralGeometry,
  WallPolylineObject
} from '../../types/index.ts';

export const SW2_WORLD_WIDTH = 224;
export const SW2_WORLD_HEIGHT = 450;
export const SW2_SCREENS_X = SW2_WORLD_WIDTH / 100; // 2.24
export const SW2_SCREENS_Y = SW2_WORLD_HEIGHT / 188; // ~2.39

export const SW2_PNG_WIDTH = 400;
export const SW2_PNG_HEIGHT = 285;
export const SW2_CENTER: Readonly<Point2D> = { x: 110, y: 232 };
export const SW2_TILT_DEG = -68;

const THETA_RAD = (SW2_TILT_DEG * Math.PI) / 180;
const COS_T = Math.cos(THETA_RAD);
const SIN_T = Math.sin(THETA_RAD);

/**
 * Horizontal world-space waterline inside the steeply tilted ship (-68 deg):
 * The bow forecastle emerges naturally above `AIR_POCKET_Y_V2 = 171` to form the dry Air Pocket.
 */
export const AIR_POCKET_Y_V2 = 171;

/**
 * Maps upright PNG percentage coordinates `(uPct, vPct)` in `0..100 x 0..100`
 * into steeply tilted isotropic world coordinates (`224 x 450`).
 */
export function shipPctToWorld(uPct: number, vPct: number): Point2D {
  const lu = (uPct / 100 - 0.5) * SW2_PNG_WIDTH;
  const lv = (vPct / 100 - 0.5) * SW2_PNG_HEIGHT;
  return {
    x: Number((SW2_CENTER.x + lu * COS_T - lv * SIN_T).toFixed(2)),
    y: Number((SW2_CENTER.y + lu * SIN_T + lv * COS_T).toFixed(2))
  };
}

const bowBulkheadTop = shipPctToWorld(59.5, 43.5);
const bowRoofPeak = shipPctToWorld(72.8, 42.6);
const tLeftWater = Math.max(
  0,
  Math.min(1, (AIR_POCKET_Y_V2 - bowBulkheadTop.y) / (bowRoofPeak.y - bowBulkheadTop.y))
);

export const AIR_POCKET_LEFT_WORLD: Readonly<Point2D> = {
  x: Number((bowBulkheadTop.x + tLeftWater * (bowRoofPeak.x - bowBulkheadTop.x)).toFixed(2)),
  y: AIR_POCKET_Y_V2
};

const bowRightUpper = shipPctToWorld(74.8, 65.0);
const bowRightLower = shipPctToWorld(72.5, 73.5);
const tRightWater = Math.max(
  0,
  Math.min(1, (AIR_POCKET_Y_V2 - bowRightUpper.y) / (bowRightLower.y - bowRightUpper.y))
);

export const AIR_POCKET_RIGHT_WORLD: Readonly<Point2D> = {
  x: Number((bowRightUpper.x + tRightWater * (bowRightLower.x - bowRightUpper.x)).toFixed(2)),
  y: AIR_POCKET_Y_V2
};

export const SHIPWRECK_V2_AIR_POCKET_RETURN_POS: Readonly<Point2D & { zone: number }> = {
  ...shipPctToWorld(69.5, 50.0),
  zone: 5
};

export const SHIPWRECK_V2_AIR_BOUNCE_POS: Readonly<Point2D & { zone: number }> = {
  ...shipPctToWorld(65.0, 62.5),
  zone: 4
};

/**
 * Open U-shaped outer hull polyline (in upright PNG-%): starts at top of stern breach,
 * wraps around upper deck, bow, and lower keel, and ends at bottom of stern breach,
 * leaving the shattered stern breach (`v = 56..70`) wide open for swimming in/out.
 */
export const UPRIGHT_HULL_OPEN_PCT: readonly Point2D[] = [
  { x: 20.5, y: 56.0 }, // Top lip of shattered stern breach
  { x: 24.5, y: 52.0 },
  { x: 24.5, y: 44.5 }, // Upper gun deck stern corner
  { x: 42.0, y: 44.0 }, // Midship upper rail
  { x: 59.5, y: 43.5 }, // Bow bulkhead top
  { x: 72.8, y: 42.6 }, // Forecastle roof peak
  { x: 75.0, y: 49.0 }, // Curved bow upper wall
  { x: 74.8, y: 65.0 }, // Bow waterline wall
  { x: 72.5, y: 73.5 }, // Bow bilge curve
  { x: 66.0, y: 76.8 }, // Forward keel floor
  { x: 48.0, y: 76.8 }, // Midship keel floor
  { x: 25.5, y: 76.5 }, // Stern bilge corner
  { x: 21.5, y: 71.0 }  // Bottom lip of shattered stern breach
];

export const SHIPWRECK_V2_HULL_POLYGON: readonly Point2D[] = UPRIGHT_HULL_OPEN_PCT.map((p) =>
  shipPctToWorld(p.x, p.y)
);

export const AIR_POCKET_POLYGON_V2: readonly Point2D[] = [
  AIR_POCKET_LEFT_WORLD,
  bowRoofPeak,
  shipPctToWorld(75.0, 49.0),
  bowRightUpper,
  AIR_POCKET_RIGHT_WORLD
];

export const SHIPWRECK_V2_STERN_LIGHT_POLYGON: readonly Point2D[] = [
  shipPctToWorld(18.0, 46.0),
  shipPctToWorld(35.0, 50.0),
  shipPctToWorld(35.0, 73.0),
  shipPctToWorld(18.0, 73.0)
];

// Starting anchor sits right at the shattered stern breach threshold outside the hull
export const SHIPWRECK_V2_CAMP_POS: Readonly<Point2D> = shipPctToWorld(17.5, 64.0);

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
    kind: 'barrel' | 'crate' | 'cannon' | 'chain' | 'porthole' | 'kelp' | 'ladder' | 'doorframe';
    uPct: number;
    vPct: number;
    rot?: number;
  }>;
  roomConnections: Array<{ from: string; to: string; kind: 'door' | 'hatch' }>;
}

/**
 * Converts the steeply tilted Ship Wreck v2 open-stern outer hull, procedural interior
 * bulkheads/decks, and (while Merman) the horizontal bow Air Pocket waterline barrier into
 * ObstacleSegments in `230 x 285` isotropic space.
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

  // Open U-shaped outer hull (leaves shattered stern breach open!)
  const hull = SHIPWRECK_V2_HULL_POLYGON;
  for (let i = 0; i < hull.length - 1; i++) {
    const a = hull[i];
    const b = hull[i + 1];
    segments.push({
      a: { x: a.x, y: a.y },
      b: { x: b.x, y: b.y },
      isOuterWall: true,
      blocksSight: true
    });
  }

  // Procedural interior walls (bulkheads & decks)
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

  // While Merman (`isTransformed = true`), the trapped bow waterline blocks entry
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
