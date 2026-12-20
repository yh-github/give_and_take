import { distToSegment, isPointInPolygon } from '../../logic/geometry.ts';
import type {
  ObstacleSegment,
  Point2D,
  ProceduralGeometry,
  WallPolylineObject
} from '../../types/index.ts';

export const SW2_WORLD_WIDTH = 276;
export const SW2_WORLD_HEIGHT = 450;
export const SW2_SCREENS_X = SW2_WORLD_WIDTH / 100; // 2.76
export const SW2_SCREENS_Y = SW2_WORLD_HEIGHT / 188; // ~2.39

export const SW2_PNG_WIDTH = 400;
export const SW2_PNG_HEIGHT = 285;
export const SW2_CENTER: Readonly<Point2D> = { x: 138, y: 232 };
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
  ...shipPctToWorld(67.8, 46.2),
  zone: 5
};

export const SHIPWRECK_V2_CHEST_POS: Readonly<Point2D> = shipPctToWorld(68.9, 57.3);
export const SHIPWRECK_V2_GHOST_FREED_POS: Readonly<Point2D> = shipPctToWorld(65.2, 45.2);

export const SHIPWRECK_V2_AIR_BOUNCE_POS: Readonly<Point2D & { zone: number }> = {
  ...shipPctToWorld(65.0, 62.5),
  zone: 4
};

/**
 * Closed outer hull silhouette polygon (in upright PNG-%): used for `isInsideShipwreckV2Hull`
 * and `hullDarknessPolygon` inside `CaveVisibility`.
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

/**
 * Upper Gunport Breach (opens Upper Gun Deck `(0, 1)` to the Left Mast & Coral Reef)
 * and Lower Keel Breach (opens Cargo Hold `(1, 1)` to the Right Keel Spill & Cliff Shelf).
 */
export const UPPER_BREACH_LEFT_PCT: Readonly<Point2D> = { x: 39.2, y: 44.1 };
export const UPPER_BREACH_RIGHT_PCT: Readonly<Point2D> = { x: 45.6, y: 43.9 };
export const LOWER_BREACH_LEFT_PCT: Readonly<Point2D> = { x: 39.2, y: 76.6 };
export const LOWER_BREACH_RIGHT_PCT: Readonly<Point2D> = { x: 45.8, y: 76.7 };

export const UPPER_BREACH_WORLD: Readonly<Point2D> = shipPctToWorld(42.4, 44.0);
export const LOWER_BREACH_WORLD: Readonly<Point2D> = shipPctToWorld(42.5, 76.65);

/**
 * Three open-ended outer hull wall polylines (in upright PNG-%) leaving:
 * 1. Shattered Stern Breach (`v = 56..71`)
 * 2. Upper Gunport Breach (`u = 39.2..45.6, v ~ 44.0`)
 * 3. Lower Keel Bilge Breach (`u = 39.2..45.8, v ~ 76.65`)
 * wide open so players weave inside and out across both sides of the wreck.
 */
export const UPRIGHT_HULL_WALL_POLYLINES_PCT: readonly (readonly Point2D[])[] = [
  [
    { x: 20.5, y: 56.0 },
    { x: 24.5, y: 52.0 },
    { x: 24.5, y: 44.5 },
    UPPER_BREACH_LEFT_PCT
  ],
  [
    UPPER_BREACH_RIGHT_PCT,
    { x: 59.5, y: 43.5 },
    { x: 72.8, y: 42.6 },
    { x: 75.0, y: 49.0 },
    { x: 74.8, y: 65.0 },
    { x: 72.5, y: 73.5 },
    { x: 66.0, y: 76.8 },
    { x: 48.0, y: 76.8 },
    LOWER_BREACH_RIGHT_PCT
  ],
  [
    LOWER_BREACH_LEFT_PCT,
    { x: 25.5, y: 76.5 },
    { x: 21.5, y: 71.0 }
  ]
];

// Thick wooden outer hull shell polygons (snug ~12-14 unit timber band keeping breaches & exterior ocean channels wide open)
export const SHIPWRECK_V2_HULL_SHELL_POLYGONS_PCT: readonly (readonly Point2D[])[] = [
  // 1. Aft upper hull plank band
  [
    { x: 20.5, y: 56.0 },
    { x: 24.5, y: 52.0 },
    { x: 24.5, y: 44.5 },
    UPPER_BREACH_LEFT_PCT,
    { x: 37.8, y: 39.2 },
    { x: 23.0, y: 39.5 },
    { x: 18.5, y: 51.0 }
  ],
  // 2. Forward upper hull, bow & forward lower keel plank band
  [
    UPPER_BREACH_RIGHT_PCT,
    { x: 59.5, y: 43.5 },
    { x: 72.8, y: 42.6 },
    { x: 75.0, y: 49.0 },
    { x: 74.8, y: 65.0 },
    { x: 72.5, y: 73.5 },
    { x: 66.0, y: 76.8 },
    { x: 48.0, y: 76.8 },
    LOWER_BREACH_RIGHT_PCT,
    { x: 47.5, y: 81.4 },
    { x: 66.5, y: 80.6 },
    { x: 75.5, y: 76.5 },
    { x: 79.2, y: 65.5 },
    { x: 79.5, y: 48.0 },
    { x: 74.2, y: 38.2 },
    { x: 60.0, y: 39.0 },
    { x: 47.0, y: 39.2 }
  ],
  // 3. Aft lower keel plank band
  [
    LOWER_BREACH_LEFT_PCT,
    { x: 25.5, y: 76.5 },
    { x: 21.5, y: 71.0 },
    { x: 19.5, y: 74.5 },
    { x: 23.2, y: 81.5 },
    { x: 37.5, y: 81.5 }
  ]
];

export const SHIPWRECK_V2_HULL_SHELL_POLYGONS: readonly (readonly Point2D[])[] =
  SHIPWRECK_V2_HULL_SHELL_POLYGONS_PCT.map((poly) => poly.map((p) => shipPctToWorld(p.x, p.y)));

export const SHIPWRECK_V2_HULL_POLYGON: readonly Point2D[] = UPRIGHT_HULL_OPEN_PCT.map((p) =>
  shipPctToWorld(p.x, p.y)
);

/**
 * Pixel-exact cutaway dark-wood interior contour of `shipwreck_v2_hull.png`,
 * used strictly for clipping interior darkness & light so glow never spills onto outer wooden planks.
 */
export const UPRIGHT_HULL_INTERIOR_CLIP_PCT: readonly Point2D[] = [
  { x: 20.5, y: 56.0 }, { x: 22.0, y: 53.5 }, { x: 24.5, y: 51.0 },
  { x: 25.5, y: 48.0 }, { x: 26.8, y: 44.5 }, { x: 36.0, y: 44.3 },
  { x: 39.5, y: 44.6 }, { x: 41.5, y: 48.0 }, { x: 42.8, y: 52.8 },
  { x: 44.0, y: 48.5 }, { x: 46.0, y: 44.6 }, { x: 56.0, y: 44.2 },
  { x: 65.0, y: 43.8 }, { x: 71.4, y: 43.2 }, { x: 71.2, y: 45.2 },
  { x: 72.0, y: 47.0 }, { x: 74.3, y: 49.0 }, { x: 74.9, y: 51.5 },
  { x: 75.5, y: 53.5 }, { x: 77.0, y: 55.5 }, { x: 76.4, y: 58.0 },
  { x: 74.8, y: 60.0 }, { x: 75.0, y: 62.5 }, { x: 74.5, y: 65.5 },
  { x: 73.5, y: 69.5 }, { x: 71.8, y: 74.0 }, { x: 69.5, y: 76.8 },
  { x: 60.0, y: 78.6 }, { x: 46.5, y: 78.6 }, { x: 44.0, y: 75.5 },
  { x: 43.2, y: 72.8 }, { x: 41.8, y: 76.2 }, { x: 39.5, y: 78.4 },
  { x: 26.5, y: 77.4 }, { x: 23.0, y: 74.5 }, { x: 21.5, y: 71.0 }
];

export const SHIPWRECK_V2_INTERIOR_CLIP_POLYGON: readonly Point2D[] =
  UPRIGHT_HULL_INTERIOR_CLIP_PCT.map((p) => shipPctToWorld(p.x, p.y));

/**
 * Whether a light (plus `margin` for its blur) can touch the hull interior, the only area where
 * `CaveVisibility` draws extra lights. Lights that cannot reach it have no visible effect.
 */
export function canLightReachShipwreckV2Hull(
  light: Point2D & { radius: number },
  margin = 0
): boolean {
  const poly = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON;
  if (isPointInPolygon(light, poly)) return true;
  return poly.some(
    (a, i) => distToSegment(light, a, poly[(i + 1) % poly.length]) <= light.radius + margin
  );
}

export const SHIPWRECK_V2_OUTER_POLYLINES: readonly (readonly Point2D[])[] =
  UPRIGHT_HULL_WALL_POLYLINES_PCT.map((poly) => poly.map((p) => shipPctToWorld(p.x, p.y)));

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

// Starting anchor rests squarely on the sandy seabed below the floating Sea Witch
export const SHIPWRECK_V2_CAMP_POS: Readonly<Point2D> = shipPctToWorld(9.5, 68.5);

export function isInShipwreckV2AirPocket(x: number, y: number): boolean {
  if (y > AIR_POCKET_Y_V2 + 0.5) return false;
  return isPointInPolygon({ x, y }, AIR_POCKET_POLYGON_V2);
}

export function isInsideShipwreckV2Hull(x: number, y: number): boolean {
  return isPointInPolygon({ x, y }, SHIPWRECK_V2_HULL_POLYGON);
}

export function isInsideShipwreckV2HullShell(x: number, y: number): boolean {
  return SHIPWRECK_V2_HULL_SHELL_POLYGONS.some((poly) => isPointInPolygon({ x, y }, poly));
}

function distPointToSeg(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function minDistToShipwreckV2HullShell(x: number, y: number): number {
  let minD = Infinity;
  const p = { x, y };
  for (const poly of SHIPWRECK_V2_HULL_SHELL_POLYGONS) {
    for (let i = 0; i < poly.length; i++) {
      const d = distPointToSeg(p, poly[i], poly[(i + 1) % poly.length]);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

export type ShipwreckV2RoomTheme =
  | 'captains_chartroom'
  | 'stern_bilge'
  | 'gun_deck'
  | 'cargo_rum_hold'
  | 'galley_mess'
  | 'coral_armory'
  | 'forepeak_brig';

export type ShipwreckV2DecorKind =
  | 'barrel'
  | 'crate'
  | 'cannon'
  | 'chain'
  | 'porthole'
  | 'kelp'
  | 'barnacles'
  | 'ladder'
  | 'doorframe'
  | 'breach_upper'
  | 'breach_lower'
  | 'brig_bars'
  | 'wood_ribs'
  | 'net_shadow'
  | 'stove_alcove'
  | 'stern_panel';

export interface ShipwreckV2Geometry extends ProceduralGeometry {
  worldWidth: number;
  worldHeight: number;
  campPos: Point2D;
  chestPos?: Point2D;
  wallPolylines: WallPolylineObject[];
  interiorWallsPct: Array<{ a: Point2D; b: Point2D; kind: 'bulkhead' | 'deck' | 'watertight' }>;
  roomThemes: Array<{
    roomKey: string;
    theme: ShipwreckV2RoomTheme;
    uLeft: number;
    uRight: number;
    vTop: number;
    vBot: number;
  }>;
  decorItemsPct: Array<{
    id: string;
    kind: ShipwreckV2DecorKind;
    uPct: number;
    vPct: number;
    rot?: number;
    scale?: number;
  }>;
  roomConnections: Array<{ from: string; to: string; kind: 'door' | 'hatch' }>;
}

/**
 * Natural jagged underwater canyon cliffs framing both the Left Mast Trench and
 * Right Keel Shelf + rocky sandy seabed floor (aligned 1:1 with `ShipwreckV2Background`).
 */
export const SHIPWRECK_V2_LEFT_CLIFF_WALL: readonly Point2D[] = [
  { x: 24, y: 0 },
  { x: 30, y: 78 },
  { x: 22, y: 158 },
  { x: 28, y: 236 },
  { x: 21, y: 312 },
  { x: 29, y: 374 },
  { x: 48, y: 422 },
  { x: 98, y: 428 }
];

export const SHIPWRECK_V2_RIGHT_CLIFF_WALL: readonly Point2D[] = [
  { x: 256, y: 0 },
  { x: 250, y: 86 },
  { x: 258, y: 166 },
  { x: 252, y: 246 },
  { x: 255, y: 316 },
  { x: 244, y: 378 },
  { x: 212, y: 424 },
  { x: 98, y: 428 }
];

/**
 * Converts the steeply tilted Ship Wreck v2 multi-breach outer hull, procedural interior
 * bulkheads/decks, underwater canyon cliff rock walls, and (while Merman) the horizontal
 * bow Air Pocket waterline barrier into ObstacleSegments in `276 x 450` isotropic space.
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

  // Natural underwater canyon cliff walls & seabed floor
  for (const cliffPoly of [SHIPWRECK_V2_LEFT_CLIFF_WALL, SHIPWRECK_V2_RIGHT_CLIFF_WALL]) {
    for (let i = 0; i < cliffPoly.length - 1; i++) {
      const a = cliffPoly[i];
      const b = cliffPoly[i + 1];
      segments.push({
        a: { x: a.x, y: a.y },
        b: { x: b.x, y: b.y },
        isOuterWall: true,
        blocksSight: false
      });
    }
  }

  // Outer hull polylines (leaves shattered stern breach, upper gunport breach, and lower keel breach open!)
  for (const hullPoly of SHIPWRECK_V2_OUTER_POLYLINES) {
    for (let i = 0; i < hullPoly.length - 1; i++) {
      const a = hullPoly[i];
      const b = hullPoly[i + 1];
      segments.push({
        a: { x: a.x, y: a.y },
        b: { x: b.x, y: b.y },
        isOuterWall: true,
        blocksSight: true
      });
    }
  }

  // Exterior rim & breach-jamb walls of thick wooden hull shells (blocks swimming onto wood while keeping sight unobstructed outside)
  for (const shellPoly of SHIPWRECK_V2_HULL_SHELL_POLYGONS) {
    for (let i = 0; i < shellPoly.length; i++) {
      const a = shellPoly[i];
      const b = shellPoly[(i + 1) % shellPoly.length];
      segments.push({
        a: { x: a.x, y: a.y },
        b: { x: b.x, y: b.y },
        isOuterWall: true,
        blocksSight: false
      });
    }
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
