import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D,
  SceneryNode
} from '../../types/index.ts';

export type GardenPropKind = 'sakura' | 'obelisk' | 'terracotta_warrior' | 'stone_jizo';
export type HidingKind = 'behind' | 'shadow';
export type HidingMethod =
  | 'edge_peek'
  | 'top_peek'
  | 'canopy_perch'
  | 'pond_reed'
  | 'ground_shadow'
  | 'buffalo_herd';
export type PeekSide = 'left' | 'right' | 'center';
export type NinjaTerraceId = 1 | 2 | 3;

export const GARDEN_SCREENS = 2.14;
export const MOONLIGHT_ORIGIN: Point2D = { x: 18, y: -38 };
export const MOONLIGHT_RADIUS = 460;

export const SHINY_STONE_IDS = ['pyrite_cluster', 'quartz_cluster', 'geode_half'] as const;
export const MATTE_STONE_IDS = ['banded_basalt', 'ammonite_fossil', 'hagstone', 'hagstone_jade', 'hagstone_rose'] as const;

/**
 * Look-alike stones: identical shape, differing only in color. In the dark (night vision is greyscale)
 * they are indistinguishable, so each also carries a subtle light-only shimmer signature on its portal
 * socket (color tint + motion style) that stays readable for colorblind players.
 */
export const STONE_LOOKALIKE_FAMILY = ['hagstone', 'hagstone_jade', 'hagstone_rose'] as const;

export type StoneShimmerStyle = 'pulse' | 'sparkle' | 'sweep';
export interface StoneLightSignature {
  tint: string;
  shimmer: StoneShimmerStyle;
}
export const STONE_LIGHT_SIGNATURES: Readonly<Record<string, StoneLightSignature>> = {
  hagstone: { tint: 'rgba(214,176,110,0.55)', shimmer: 'pulse' },
  hagstone_jade: { tint: 'rgba(52,211,153,0.55)', shimmer: 'sparkle' },
  hagstone_rose: { tint: 'rgba(244,114,182,0.55)', shimmer: 'sweep' }
};
export const PORTAL_STONE_IDS = [...SHINY_STONE_IDS, ...MATTE_STONE_IDS] as const;
export const THEMATIC_BARTER_IDS = ['gold_koban', 'shinobi_scroll', 'pond_lily'] as const;

export const SHINY_ITEM_IDS = new Set<string>([...SHINY_STONE_IDS, 'gold_koban']);

export interface BlockerBoxCqw {
  wCqw: number;
  hCqw: number;
  offsetYCqw?: number;
}

export interface GardenPropSpec {
  id: string;
  kind: GardenPropKind;
  terrace: NinjaTerraceId;
  x: number;
  y: number;
  widthCqw: number;
  heightCqw: number;
  blocker: BlockerBoxCqw;
}

export interface LowCoverPropSpec {
  id: string;
  kind: 'boulder' | 'reeds' | 'iwakura';
  terrace: NinjaTerraceId;
  x: number;
  y: number;
  blocker?: BlockerBoxCqw;
}

export interface GardenBrazierSpec {
  id: string;
  name: string;
  kind?: 'toro';
  terrace: NinjaTerraceId;
  x: number;
  y: number;
  zone: number;
  radius: number;
}

export interface HidingSpotSpec {
  id: string;
  propId: string;
  terrace: NinjaTerraceId;
  x: number;
  y: number;
  zone: number;
  kind: HidingKind;
  method: HidingMethod;
  peekSide: PeekSide;
}

export interface CritterPerchSpec {
  id: string;
  kind: 'frog' | 'owl';
  terrace: NinjaTerraceId;
  x: number;
  y: number;
}

export interface WindFoliageSpec {
  id: string;
  kind: 'pampas' | 'bamboo' | 'fern' | 'bush';
  terrace: NinjaTerraceId;
  x: number;
  y: number;
  scale?: number;
  phaseSec: number;
  gusty?: boolean;
}

export interface WaterBuffaloSpec {
  id: string;
  x: number;
  y: number;
  scaleX: number;
  phaseOffsetMs: number;
}

export interface FloorPickupSpotSpec {
  id: string;
  zone: NinjaTerraceId;
  x: number;
  y: number;
  isShiny: boolean;
}

export interface SanctuarySpec {
  id: 'shrine_koi_basin' | 'shrine_monolith' | 'shrine_komainu' | 'shrine_lantern_altar';
  name: string;
  emoji: string;
  zone: NinjaTerraceId;
  x: number;
  y: number;
}

export const items: ItemDefinition[] = [
  { id: 'pyrite_cluster', name: 'Pyrite Cubes', emoji: '🟨', isShiny: true, isStone: true },
  { id: 'quartz_cluster', name: 'Quartz Cluster', emoji: '💎', isShiny: true, isStone: true },
  { id: 'geode_half', name: 'Quartz Geode', emoji: '🟣', isShiny: true, isStone: true },
  { id: 'banded_basalt', name: 'Banded Basalt', emoji: '🪨', isShiny: false, isStone: true },
  { id: 'ammonite_fossil', name: 'Ammonite Fossil', emoji: '🐚', isShiny: false, isStone: true },
  { id: 'hagstone', name: 'Hagstone', emoji: '🪨', isShiny: false, isStone: true },
  { id: 'hagstone_jade', name: 'Jade Hagstone', emoji: '🪨', isShiny: false, isStone: true },
  { id: 'hagstone_rose', name: 'Rose Hagstone', emoji: '🪨', isShiny: false, isStone: true },
  { id: 'gold_koban', name: 'Gold Koban', emoji: '🪙', isShiny: true, isStone: false },
  { id: 'shinobi_scroll', name: 'Shinobi Scroll', emoji: '📜', isShiny: false, isStone: false },
  { id: 'pond_lily', name: 'Moonlit Pond Lily', emoji: '🪷', isShiny: false, isStone: false }
];

export const entities: EntityTemplate[] = [
  {
    id: 'ninja',
    name: 'Shadow Ninja',
    emoji: '🥷',
    spriteId: 'ninja_revealed',
    allowedReqs: [...PORTAL_STONE_IDS, ...THEMATIC_BARTER_IDS]
  },
  {
    id: 'shrine_monolith',
    name: 'Stone Kitsune',
    emoji: '🦊',
    allowedReqs: ['banded_basalt', 'ammonite_fossil', 'hagstone', 'shinobi_scroll', 'pond_lily']
  },
  {
    id: 'shrine_koi_basin',
    name: 'Stone Turtle Spirit',
    emoji: '🐢',
    allowedReqs: ['pond_lily', 'banded_basalt', 'pyrite_cluster', 'quartz_cluster']
  },
  {
    id: 'shrine_lantern_altar',
    name: 'Stone Golem Sentinel',
    emoji: '🗿',
    allowedReqs: ['geode_half', 'gold_koban', 'ammonite_fossil', 'shinobi_scroll']
  },
  {
    id: 'shrine_komainu',
    name: 'Stone Komainu',
    emoji: '🦁',
    allowedReqs: ['hagstone', 'quartz_cluster', 'pyrite_cluster', 'geode_half']
  },
  {
    id: 'zen_cairn',
    name: 'Moon-Gate Portal',
    emoji: '⛩️',
    spriteId: 'zen_cairn',
    allowedReqs: [...PORTAL_STONE_IDS]
  }
];

export const TEA_PAVILION_CAMP: Point2D = { x: 14, y: 90.7 };
export const ZEN_CAIRN_POS: Point2D = { x: 50, y: 7.4 };
export const TEMPLE_GONG_POS: Point2D = { x: 60.5, y: 43.0 };

export interface GardenRectBounds {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Retaining wall bands painted in `ninja_garden_bg.png` flanking the two central staircases.
 * Movement blocks across them so heroes and caught ninjas route through the staircases.
 */
export const GARDEN_RETAINING_WALLS: readonly GardenRectBounds[] = [
  { id: 'wall_upper_left', minX: 0, maxX: 14.5, minY: 17.2, maxY: 26.8 },
  { id: 'wall_upper_right', minX: 85.5, maxX: 100, minY: 17.2, maxY: 26.8 },
  { id: 'wall_lower_left', minX: 0, maxX: 14.5, minY: 55.4, maxY: 65.4 },
  { id: 'wall_lower_right', minX: 85.5, maxX: 100, minY: 55.4, maxY: 65.4 }
];

export const GARDEN_STAIR_RECTS: readonly GardenRectBounds[] = [
  { id: 'stairs_upper', minX: 14.5, maxX: 85.5, minY: 17.2, maxY: 29.0 },
  { id: 'stairs_lower', minX: 14.5, maxX: 85.5, minY: 55.4, maxY: 68.4 }
];

export const GARDEN_KOI_POND_ELLIPSE = {
  cx: 28.5,
  cy: 40.5,
  rx: 16.5,
  ry: 3.85
} as const;

export const SANCTUARY_SPECS: readonly SanctuarySpec[] = [
  {
    id: 'shrine_monolith',
    name: 'Stone Kitsune',
    emoji: '🦊',
    zone: 1,
    x: 24,
    y: 81.3
  },
  {
    id: 'shrine_koi_basin',
    name: 'Stone Turtle Spirit',
    emoji: '🐢',
    zone: 1,
    x: 38.5,
    y: 76.5
  },
  {
    id: 'shrine_lantern_altar',
    name: 'Stone Golem Sentinel',
    emoji: '🗿',
    zone: 2,
    x: 84,
    y: 34.6
  },
  {
    id: 'shrine_komainu',
    name: 'Stone Komainu',
    emoji: '🦁',
    zone: 2,
    x: 73.5,
    y: 30.8
  }
];

export const BUFFALO_WALLOW_ELLIPSE = {
  cx: 75.5,
  cy: 50.4,
  rx: 17.5,
  ry: 4.1
} as const;

export const WATER_BUFFALO_HERD: readonly WaterBuffaloSpec[] = [
  { id: 'buffalo_1', x: 66.0, y: 49.6, scaleX: 1, phaseOffsetMs: 0 },
  { id: 'buffalo_2', x: 76.0, y: 48.0, scaleX: -1, phaseOffsetMs: 750 },
  { id: 'buffalo_3', x: 84.8, y: 50.8, scaleX: -1, phaseOffsetMs: 1450 },
  { id: 'buffalo_4', x: 74.5, y: 52.3, scaleX: 1, phaseOffsetMs: 2100 }
];

export const FLOOR_PICKUP_SPOTS: readonly FloorPickupSpotSpec[] = [
  // Zone 1 — Lower Bamboo Terrace
  { id: 'pick_z1_shiny_sand', zone: 1, x: 58.0, y: 86.6, isShiny: true },
  { id: 'pick_z1_shiny_east', zone: 1, x: 75.5, y: 84.2, isShiny: true },
  { id: 'pick_z1_shiny_west', zone: 1, x: 33.5, y: 72.6, isShiny: true },
  { id: 'pick_z1_matte_pond', zone: 1, x: 18.5, y: 74.2, isShiny: false },
  { id: 'pick_z1_matte_step', zone: 1, x: 52.5, y: 89.8, isShiny: false },
  { id: 'pick_z1_matte_east', zone: 1, x: 86.0, y: 75.5, isShiny: false },

  // Zone 2 — Koi Pond Bank & Buffalo Marsh
  { id: 'pick_z2_shiny_w', zone: 2, x: 23.5, y: 51.8, isShiny: true },
  { id: 'pick_z2_shiny_mid', zone: 2, x: 64.0, y: 38.1, isShiny: true },
  { id: 'pick_z2_shiny_herd', zone: 2, x: 57.5, y: 38.8, isShiny: true },
  { id: 'pick_z2_matte_lily', zone: 2, x: 30.5, y: 49.4, isShiny: false },
  { id: 'pick_z2_matte_reeds', zone: 2, x: 43.0, y: 44.8, isShiny: false },
  { id: 'pick_z2_matte_grass', zone: 2, x: 49.5, y: 54.0, isShiny: false },

  // Zone 3 — Moonlit Summit
  { id: 'pick_z3_shiny_w', zone: 3, x: 39.5, y: 12.2, isShiny: true },
  { id: 'pick_z3_shiny_e', zone: 3, x: 65.5, y: 12.2, isShiny: true },
  { id: 'pick_z3_matte_w', zone: 3, x: 18.5, y: 8.9, isShiny: false },
  { id: 'pick_z3_matte_e', zone: 3, x: 83.5, y: 9.8, isShiny: false }
];

export const GARDEN_BRAZIERS: readonly GardenBrazierSpec[] = [
  { id: 'toro_pavilion', name: 'Tea Gate Tōrō', kind: 'toro', terrace: 1, x: 31, y: 84.8, zone: 1, radius: 34 },
  { id: 'toro_gate_east', name: 'East Courtyard Tōrō', kind: 'toro', terrace: 1, x: 77, y: 76.6, zone: 1, radius: 34 },
  { id: 'toro_pond_west', name: 'Koi Bank Tōrō', kind: 'toro', terrace: 2, x: 12.5, y: 49.2, zone: 2, radius: 34 },
  { id: 'toro_gallery_mid', name: 'Terrace Bridge Tōrō', kind: 'toro', terrace: 2, x: 52, y: 49.8, zone: 2, radius: 35 },
  { id: 'toro_gallery_east', name: 'East Terrace Tōrō', kind: 'toro', terrace: 2, x: 80.0, y: 40.2, zone: 2, radius: 35 },
  { id: 'toro_stairs_top', name: 'Upper Landing Tōrō', kind: 'toro', terrace: 2, x: 35, y: 31.2, zone: 2, radius: 34 },
  { id: 'toro_summit_west', name: 'West Obelisk Tōrō', kind: 'toro', terrace: 3, x: 22.5, y: 13.0, zone: 3, radius: 34 },
  { id: 'toro_summit_east', name: 'East Obelisk Tōrō', kind: 'toro', terrace: 3, x: 77.5, y: 13.0, zone: 3, radius: 34 }
];

export const DEFAULT_LIT_BRAZIERS: readonly string[] = [
  'toro_pavilion'
];

export const GARDEN_PROPS: readonly GardenPropSpec[] = [
  // Terrace 3 — Summit Moonstone Obelisks & Sakura Shrine
  {
    id: 'sakura_t3_west',
    kind: 'sakura',
    terrace: 3,
    x: 18,
    y: 5.5,
    widthCqw: 22,
    heightCqw: 22,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'sakura_t3_east',
    kind: 'sakura',
    terrace: 3,
    x: 82,
    y: 5.5,
    widthCqw: 22,
    heightCqw: 22,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'obelisk_t3_nw',
    kind: 'obelisk',
    terrace: 3,
    x: 36,
    y: 7.7,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'obelisk_t3_ne',
    kind: 'obelisk',
    terrace: 3,
    x: 64,
    y: 7.7,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'statue_t3_west',
    kind: 'stone_jizo',
    terrace: 3,
    x: 31,
    y: 16.0,
    widthCqw: 12.2,
    heightCqw: 14,
    blocker: { wCqw: 6.0, hCqw: 6.2, offsetYCqw: 0 }
  },
  {
    id: 'statue_t3_east',
    kind: 'stone_jizo',
    terrace: 3,
    x: 70,
    y: 16.0,
    widthCqw: 12.2,
    heightCqw: 14,
    blocker: { wCqw: 6.0, hCqw: 6.2, offsetYCqw: 0 }
  },

  // Terrace 2 — Middle Koi Pond & Buffalo Marsh & Terracotta Gallery
  {
    id: 'obelisk_t2_west',
    kind: 'obelisk',
    terrace: 2,
    x: 16.5,
    y: 30.8,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'obelisk_t2_center',
    kind: 'obelisk',
    terrace: 2,
    x: 50,
    y: 39.3,
    widthCqw: 14.5,
    heightCqw: 18.5,
    blocker: { wCqw: 7.4, hCqw: 7.6, offsetYCqw: -0.8 }
  },
  {
    id: 'sakura_t2_east',
    kind: 'sakura',
    terrace: 2,
    x: 84,
    y: 43.9,
    widthCqw: 21,
    heightCqw: 21,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'statue_t2_pond',
    kind: 'terracotta_warrior',
    terrace: 2,
    x: 38,
    y: 53.3,
    widthCqw: 12.5,
    heightCqw: 14,
    blocker: { wCqw: 6.2, hCqw: 6.4, offsetYCqw: 0 }
  },
  {
    id: 'statue_t2_east',
    kind: 'terracotta_warrior',
    terrace: 2,
    x: 88,
    y: 28.7,
    widthCqw: 12.5,
    heightCqw: 14,
    blocker: { wCqw: 6.2, hCqw: 6.4, offsetYCqw: 0 }
  },

  // Terrace 1 — Lower Bamboo Gate & Tea Pavilion
  {
    id: 'sakura_t1_west',
    kind: 'sakura',
    terrace: 1,
    x: 26,
    y: 73.1,
    widthCqw: 22,
    heightCqw: 22,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'obelisk_t1_center',
    kind: 'obelisk',
    terrace: 1,
    x: 53,
    y: 80.1,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'statue_t1_east',
    kind: 'terracotta_warrior',
    terrace: 1,
    x: 84,
    y: 83.6,
    widthCqw: 12.5,
    heightCqw: 14,
    blocker: { wCqw: 6.2, hCqw: 6.4, offsetYCqw: 0 }
  },
  {
    id: 'jizo_t1_south',
    kind: 'stone_jizo',
    terrace: 1,
    x: 73,
    y: 90.8,
    widthCqw: 11.8,
    heightCqw: 13.8,
    blocker: { wCqw: 5.8, hCqw: 6.0, offsetYCqw: 0 }
  }
];

export const LOW_COVER_PROPS: readonly LowCoverPropSpec[] = [
  { id: 'boulder_t3_center', kind: 'boulder', terrace: 3, x: 50, y: 15.6, blocker: { wCqw: 8.2, hCqw: 4.4, offsetYCqw: 0.2 } },
  { id: 'boulder_t2_bridge', kind: 'iwakura', terrace: 2, x: 64, y: 32.3, blocker: { wCqw: 8.2, hCqw: 4.8, offsetYCqw: 0.2 } },
  { id: 'iwakura_t2_nw', kind: 'iwakura', terrace: 2, x: 10.5, y: 34.4, blocker: { wCqw: 7.0, hCqw: 4.6, offsetYCqw: 0.2 } },
  { id: 'reeds_t2_north', kind: 'reeds', terrace: 2, x: 42, y: 36.2 },
  { id: 'reeds_t2_south', kind: 'reeds', terrace: 2, x: 21, y: 45.2 },
  { id: 'boulder_t1_mid', kind: 'iwakura', terrace: 1, x: 67, y: 69.6, blocker: { wCqw: 8.2, hCqw: 4.8, offsetYCqw: 0.2 } },
  { id: 'reeds_t1_west', kind: 'reeds', terrace: 1, x: 18, y: 69.2 },
  { id: 'boulder_t1_south', kind: 'boulder', terrace: 1, x: 42, y: 89.5, blocker: { wCqw: 8.2, hCqw: 4.4, offsetYCqw: 0.2 } }
];

function appendRectSegments(
  segments: ObstacleSegment[],
  id: string,
  xPct: number,
  yPct: number,
  blocker: BlockerBoxCqw,
  screens: number,
  blocksSight = true
): void {
  const cy = yPct * screens + (blocker.offsetYCqw ?? 0);
  const halfW = blocker.wCqw / 2;
  const halfH = blocker.hCqw / 2;
  const x1 = xPct - halfW;
  const x2 = xPct + halfW;
  const y1 = cy - halfH;
  const y2 = cy + halfH;
  const meta = { isRock: true, blocksSight, rockId: id, minX: x1, maxX: x2, yTop: y1, yBottom: y2 };
  segments.push(
    { a: { x: x1, y: y1 }, b: { x: x2, y: y1 }, ...meta },
    { a: { x: x2, y: y1 }, b: { x: x2, y: y2 }, ...meta },
    { a: { x: x2, y: y2 }, b: { x: x1, y: y2 }, ...meta },
    { a: { x: x1, y: y2 }, b: { x: x1, y: y1 }, ...meta }
  );
}

/**
 * Sight-raycast obstacles for Tōrō lanterns, sweep cone & overhead moonlight (elevated
 * perspective: low terrace walls block walking only, NOT light rays across drop-offs).
 */
export function getNinjaGardenObstacleSegments(screens: number = GARDEN_SCREENS): ObstacleSegment[] {
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : GARDEN_SCREENS;
  const segments: ObstacleSegment[] = [];
  for (const prop of GARDEN_PROPS) {
    appendRectSegments(segments, prop.id, prop.x, prop.y, prop.blocker, safeScreens, true);
  }
  for (const low of LOW_COVER_PROPS) {
    if (low.blocker) {
      appendRectSegments(segments, low.id, low.x, low.y, low.blocker, safeScreens, true);
    }
  }
  return segments;
}

/**
 * Solid Koi Pond water polygon (scaled Y coordinates for `findGlobalPath`).
 */
export function getNinjaGardenMovementPolygons(screens: number = GARDEN_SCREENS): Point2D[][] {
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : GARDEN_SCREENS;
  const { cx, cy, rx, ry } = GARDEN_KOI_POND_ELLIPSE;
  const ring: Point2D[] = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    ring.push({
      x: Number((cx + Math.cos(a) * rx).toFixed(2)),
      y: Number(((cy + Math.sin(a) * ry) * safeScreens).toFixed(2))
    });
  }
  return [ring];
}

/**
 * Movement-blocking segments for `hasWalls` A* pathfinding: terrace retaining walls,
 * Koi Pond shoreline segments, and solid statues/obelisks/boulders.
 */
export function getNinjaGardenMovementSegments(screens: number = GARDEN_SCREENS): ObstacleSegment[] {
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : GARDEN_SCREENS;
  const segments: ObstacleSegment[] = getNinjaGardenObstacleSegments(safeScreens).map(s => ({
    ...s,
    blocksSight: false
  }));

  for (const wall of GARDEN_RETAINING_WALLS) {
    const y1 = wall.minY * safeScreens;
    const y2 = wall.maxY * safeScreens;
    const meta = {
      isRock: true,
      blocksSight: false,
      rockId: wall.id,
      minX: wall.minX,
      maxX: wall.maxX,
      yTop: y1,
      yBottom: y2
    };
    segments.push(
      { a: { x: wall.minX, y: y1 }, b: { x: wall.maxX, y: y1 }, ...meta },
      { a: { x: wall.maxX, y: y1 }, b: { x: wall.maxX, y: y2 }, ...meta },
      { a: { x: wall.maxX, y: y2 }, b: { x: wall.minX, y: y2 }, ...meta },
      { a: { x: wall.minX, y: y2 }, b: { x: wall.minX, y: y1 }, ...meta }
    );
  }

  const pondPoly = getNinjaGardenMovementPolygons(safeScreens)[0];
  for (let i = 0; i < pondPoly.length; i++) {
    segments.push({
      a: pondPoly[i],
      b: pondPoly[(i + 1) % pondPoly.length],
      isRock: false,
      blocksSight: false
    });
  }

  return segments;
}

export function getGardenTerraceAtPoint(pt: Point2D): NinjaTerraceId {
  if (pt.y < 22.0) return 3;
  if (pt.y < 60.5) return 2;
  return 1;
}

export function isPointInGardenWallOrPond(pt: Point2D): boolean {
  for (const w of GARDEN_RETAINING_WALLS) {
    if (pt.x >= w.minX && pt.x <= w.maxX && pt.y >= w.minY && pt.y <= w.maxY) {
      return true;
    }
  }
  const dx = (pt.x - GARDEN_KOI_POND_ELLIPSE.cx) / GARDEN_KOI_POND_ELLIPSE.rx;
  const dy = (pt.y - GARDEN_KOI_POND_ELLIPSE.cy) / GARDEN_KOI_POND_ELLIPSE.ry;
  return dx * dx + dy * dy <= 1.0;
}

export function isPointInBuffaloWallow(pt: Point2D): boolean {
  const dx = (pt.x - BUFFALO_WALLOW_ELLIPSE.cx) / BUFFALO_WALLOW_ELLIPSE.rx;
  const dy = (pt.y - BUFFALO_WALLOW_ELLIPSE.cy) / BUFFALO_WALLOW_ELLIPSE.ry;
  return dx * dx + dy * dy <= 1.0;
}

export function isWalkableGardenGround(
  pt: Point2D,
  options: { allowStairs?: boolean; checkProps?: boolean; screens?: number } = {}
): boolean {
  const { allowStairs = true, checkProps = false, screens = GARDEN_SCREENS } = options;
  if (pt.x < 6.5 || pt.x > 93.5 || pt.y < 4.5 || pt.y > 96.0) return false;
  if (isPointInGardenWallOrPond(pt)) return false;
  if (!allowStairs) {
    for (const st of GARDEN_STAIR_RECTS) {
      if (pt.x >= st.minX && pt.x <= st.maxX && pt.y >= st.minY && pt.y <= st.maxY) {
        return false;
      }
    }
  }
  if (checkProps) {
    const sy = pt.y * screens;
    for (const prop of GARDEN_PROPS) {
      const cy = prop.y * screens + (prop.blocker.offsetYCqw ?? 0);
      if (
        Math.abs(pt.x - prop.x) <= prop.blocker.wCqw * 0.55 &&
        Math.abs(sy - cy) <= prop.blocker.hCqw * 0.55
      ) {
        return false;
      }
    }
    for (const low of LOW_COVER_PROPS) {
      if (!low.blocker) continue;
      const cy = low.y * screens + (low.blocker.offsetYCqw ?? 0);
      if (
        Math.abs(pt.x - low.x) <= low.blocker.wCqw * 0.55 &&
        Math.abs(sy - cy) <= low.blocker.hCqw * 0.55
      ) {
        return false;
      }
    }
  }
  return true;
}

export const HIDING_SPOTS: readonly HidingSpotSpec[] = [
  // --- Terrace 3 (Zone 3: Summit, y: 5.5..17) ---
  { id: 'spot_t3_ob_nw_left', propId: 'obelisk_t3_nw', terrace: 3, x: 31.8, y: 7.3, zone: 3, kind: 'behind', method: 'edge_peek', peekSide: 'left' },
  { id: 'spot_t3_ob_ne_right', propId: 'obelisk_t3_ne', terrace: 3, x: 68.2, y: 7.3, zone: 3, kind: 'behind', method: 'edge_peek', peekSide: 'right' },
  { id: 'spot_t3_top_boulder', propId: 'boulder_t3_center', terrace: 3, x: 50.0, y: 14.55, zone: 3, kind: 'behind', method: 'top_peek', peekSide: 'center' },
  { id: 'spot_t3_canopy_w', propId: 'sakura_t3_west', terrace: 3, x: 19.6, y: 5.5, zone: 3, kind: 'behind', method: 'canopy_perch', peekSide: 'right' },
  { id: 'spot_t3_canopy_e', propId: 'sakura_t3_east', terrace: 3, x: 80.5, y: 5.5, zone: 3, kind: 'behind', method: 'canopy_perch', peekSide: 'left' },
  { id: 'spot_t3_mimic_w', propId: 'statue_t3_west', terrace: 3, x: 27.3, y: 15.6, zone: 3, kind: 'behind', method: 'edge_peek', peekSide: 'left' },
  { id: 'spot_t3_mimic_e', propId: 'statue_t3_east', terrace: 3, x: 73.7, y: 15.6, zone: 3, kind: 'behind', method: 'edge_peek', peekSide: 'right' },
  { id: 'spot_t3_shadow_nw', propId: 'obelisk_t3_nw', terrace: 3, x: 37.0, y: 11.2, zone: 3, kind: 'shadow', method: 'ground_shadow', peekSide: 'left' },
  { id: 'spot_t3_shadow_ne', propId: 'obelisk_t3_ne', terrace: 3, x: 66.4, y: 11.2, zone: 3, kind: 'shadow', method: 'ground_shadow', peekSide: 'right' },

  // --- Terrace 2 (Zone 2: Koi Pond Bank, Buffalo Herd & Terracotta Gallery, y: 27..55) ---
  { id: 'spot_t2_ob_w_right', propId: 'obelisk_t2_west', terrace: 2, x: 20.8, y: 30.3, zone: 2, kind: 'behind', method: 'edge_peek', peekSide: 'right' },
  { id: 'spot_t2_ob_c_left', propId: 'obelisk_t2_center', terrace: 2, x: 46.2, y: 38.8, zone: 2, kind: 'behind', method: 'edge_peek', peekSide: 'left' },
  { id: 'spot_t2_top_boulder', propId: 'boulder_t2_bridge', terrace: 2, x: 64.0, y: 31.1, zone: 2, kind: 'behind', method: 'top_peek', peekSide: 'center' },
  { id: 'spot_t2_canopy_e', propId: 'sakura_t2_east', terrace: 2, x: 82.6, y: 39.8, zone: 2, kind: 'behind', method: 'canopy_perch', peekSide: 'left' },
  { id: 'spot_t2_mimic_pond', propId: 'statue_t2_pond', terrace: 2, x: 41.8, y: 52.9, zone: 2, kind: 'behind', method: 'edge_peek', peekSide: 'right' },
  { id: 'spot_t2_mimic_east', propId: 'statue_t2_east', terrace: 2, x: 84.2, y: 28.3, zone: 2, kind: 'behind', method: 'edge_peek', peekSide: 'left' },
  { id: 'spot_t2_reed_n', propId: 'reeds_t2_north', terrace: 2, x: 42.0, y: 34.8, zone: 2, kind: 'behind', method: 'pond_reed', peekSide: 'right' },
  { id: 'spot_t2_reed_s', propId: 'reeds_t2_south', terrace: 2, x: 21.0, y: 43.8, zone: 2, kind: 'behind', method: 'pond_reed', peekSide: 'right' },
  { id: 'spot_t2_buffalo_a', propId: 'buffalo_herd', terrace: 2, x: 70.6, y: 49.6, zone: 2, kind: 'behind', method: 'buffalo_herd', peekSide: 'left' },
  { id: 'spot_t2_buffalo_b', propId: 'buffalo_herd', terrace: 2, x: 80.4, y: 50.6, zone: 2, kind: 'behind', method: 'buffalo_herd', peekSide: 'right' },
  { id: 'spot_t2_shadow_west', propId: 'obelisk_t2_west', terrace: 2, x: 16.2, y: 34.0, zone: 2, kind: 'shadow', method: 'ground_shadow', peekSide: 'left' },
  { id: 'spot_t2_shadow_center', propId: 'obelisk_t2_center', terrace: 2, x: 51.2, y: 43.0, zone: 2, kind: 'shadow', method: 'ground_shadow', peekSide: 'right' },
  { id: 'spot_t2_shadow_bridge', propId: 'boulder_t2_bridge', terrace: 2, x: 65.6, y: 35.3, zone: 2, kind: 'shadow', method: 'ground_shadow', peekSide: 'right' },

  // --- Terrace 1 (Zone 1: Lower Bamboo Gate & Tea Pavilion, y: 66..95) ---
  { id: 'spot_t1_sakura_left', propId: 'sakura_t1_west', terrace: 1, x: 22.3, y: 72.7, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'left' },
  { id: 'spot_t1_ob_right', propId: 'obelisk_t1_center', terrace: 1, x: 57.2, y: 79.7, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'right' },
  { id: 'spot_t1_top_boulder_m', propId: 'boulder_t1_mid', terrace: 1, x: 67.0, y: 68.4, zone: 1, kind: 'behind', method: 'top_peek', peekSide: 'center' },
  { id: 'spot_t1_top_boulder_s', propId: 'boulder_t1_south', terrace: 1, x: 42.0, y: 88.45, zone: 1, kind: 'behind', method: 'top_peek', peekSide: 'center' },
  { id: 'spot_t1_canopy_w', propId: 'sakura_t1_west', terrace: 1, x: 27.6, y: 69.2, zone: 1, kind: 'behind', method: 'canopy_perch', peekSide: 'right' },
  { id: 'spot_t1_mimic_e', propId: 'statue_t1_east', terrace: 1, x: 80.2, y: 83.2, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'left' },
  { id: 'spot_t1_jizo_left', propId: 'jizo_t1_south', terrace: 1, x: 69.3, y: 90.4, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'left' },
  { id: 'spot_t1_reed_w', propId: 'reeds_t1_west', terrace: 1, x: 18.0, y: 67.8, zone: 1, kind: 'behind', method: 'pond_reed', peekSide: 'right' },
  { id: 'spot_t1_shadow_center', propId: 'obelisk_t1_center', terrace: 1, x: 54.0, y: 83.9, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'left' },
  { id: 'spot_t1_shadow_boulder', propId: 'boulder_t1_mid', terrace: 1, x: 68.2, y: 72.7, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'right' }
];

export const CRITTER_PERCHES: readonly CritterPerchSpec[] = [
  { id: 'perch_t2_pond_n', kind: 'frog', terrace: 2, x: 40.5, y: 36.6 },
  { id: 'perch_t2_pond_s', kind: 'frog', terrace: 2, x: 31.5, y: 45.6 },
  { id: 'perch_t1_lily', kind: 'frog', terrace: 1, x: 20, y: 69.6 },
  { id: 'perch_t3_canopy_w', kind: 'owl', terrace: 3, x: 21, y: 5.5 },
  { id: 'perch_t3_canopy_e', kind: 'owl', terrace: 3, x: 79, y: 5.5 },
  { id: 'perch_t2_bamboo_e', kind: 'owl', terrace: 2, x: 91, y: 40.4 }
];

export const WIND_FOLIAGE: readonly WindFoliageSpec[] = [
  { id: 'fol_t3_pampas_w', kind: 'pampas', terrace: 3, x: 14, y: 14.7, scale: 1.05, phaseSec: 0.2, gusty: true },
  { id: 'fol_t3_fern_nw', kind: 'fern', terrace: 3, x: 13.0, y: 11.4, scale: 0.92, phaseSec: 1.1 },
  { id: 'fol_t3_bamboo_e', kind: 'bamboo', terrace: 3, x: 91.5, y: 8.6, scale: 1.08, phaseSec: 0.7, gusty: true },
  { id: 'fol_t3_bush_e', kind: 'bush', terrace: 3, x: 89.5, y: 11.8, scale: 0.96, phaseSec: 1.8 },
  { id: 'fol_t3_pampas_e', kind: 'pampas', terrace: 3, x: 87, y: 15.9, scale: 0.95, phaseSec: 2.3, gusty: true },

  { id: 'fol_t2_bamboo_w', kind: 'bamboo', terrace: 2, x: 9.5, y: 43.8, scale: 1.12, phaseSec: 1.5, gusty: true },
  { id: 'fol_t2_fern_pond', kind: 'fern', terrace: 2, x: 49.5, y: 31.8, scale: 0.9, phaseSec: 0.6 },
  { id: 'fol_t2_bush_e', kind: 'bush', terrace: 2, x: 91.5, y: 38.2, scale: 1.02, phaseSec: 2.1 },
  { id: 'fol_t2_fern_se', kind: 'fern', terrace: 2, x: 52.5, y: 43.8, scale: 0.92, phaseSec: 1.2 },
  { id: 'fol_t2_pampas_c', kind: 'pampas', terrace: 2, x: 57.5, y: 53.6, scale: 1.0, phaseSec: 2.8, gusty: true },

  { id: 'fol_t1_pampas_mid', kind: 'pampas', terrace: 1, x: 34.5, y: 67.5, scale: 0.95, phaseSec: 2.1, gusty: true },
  { id: 'fol_t1_pampas_e', kind: 'pampas', terrace: 1, x: 90.5, y: 68.8, scale: 1.05, phaseSec: 0.9, gusty: true },
  { id: 'fol_t1_fern_sw', kind: 'fern', terrace: 1, x: 25.5, y: 88.8, scale: 0.94, phaseSec: 1.4 },
  { id: 'fol_t1_bush_se', kind: 'bush', terrace: 1, x: 91.0, y: 79.4, scale: 0.98, phaseSec: 2.4, gusty: true },
  { id: 'fol_t1_bamboo_e', kind: 'bamboo', terrace: 1, x: 92.0, y: 91.6, scale: 1.1, phaseSec: 0.4, gusty: true }
];

export const mapNodes: MapNode[] = [
  ...HIDING_SPOTS.slice(0, 7).map((spot, idx) => ({
    id: `ninja_slot_${idx + 1}`,
    x: spot.x,
    y: spot.y,
    zone: 1
  })),
  ...SANCTUARY_SPECS.map(s => ({
    id: s.id,
    x: s.x,
    y: s.y,
    zone: 1,
    isGatekeeper: false
  })),
  {
    id: 'zen_cairn',
    x: ZEN_CAIRN_POS.x,
    y: ZEN_CAIRN_POS.y,
    zone: 1,
    isGoal: true,
    isGoalNode: true
  }
];

export const sceneryNodes: SceneryNode[] = [];
