import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D,
  SceneryNode
} from '../../types/index.ts';

export type GardenPropKind = 'sakura' | 'obelisk' | 'terracotta_warrior';
export type HidingKind = 'behind' | 'shadow';
export type HidingMethod =
  | 'edge_peek'
  | 'top_peek'
  | 'canopy_perch'
  | 'statue_mimic'
  | 'pond_reed'
  | 'ground_shadow'
  | 'buffalo_herd';
export type PeekSide = 'left' | 'right' | 'center';
export type NinjaTerraceId = 1 | 2 | 3;

export const GARDEN_SCREENS = 2.5;
export const MOONLIGHT_ORIGIN: Point2D = { x: 18, y: -38 };
export const MOONLIGHT_RADIUS = 460;

export const SHINY_ITEM_IDS = new Set<string>(['moon_shard', 'gold_koban', 'brass_mirror']);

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
  kind: 'boulder' | 'reeds';
  terrace: NinjaTerraceId;
  x: number;
  y: number;
  blocker?: BlockerBoxCqw;
}

export interface GardenBrazierSpec {
  id: string;
  name: string;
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
  eyeOffsetX: number;
  eyeOffsetY: number;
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
  id: 'shrine_koi_basin' | 'shrine_sakura' | 'shrine_komainu' | 'shrine_lantern_altar';
  name: string;
  emoji: string;
  zone: NinjaTerraceId;
  x: number;
  y: number;
  unlocksZones?: number[];
  isGatekeeper?: boolean;
}

export const items: ItemDefinition[] = [
  { id: 'moon_shard', name: 'Moonstone Shard', emoji: '💎', isShiny: true },
  { id: 'gold_koban', name: 'Gold Koban', emoji: '🪙', isShiny: true },
  { id: 'brass_mirror', name: 'Brass Mirror', emoji: '🪞', isShiny: true },
  { id: 'lotus_flower', name: 'Lotus Blossom', emoji: '🪷', isShiny: false },
  { id: 'bamboo_shoot', name: 'Bamboo Shoot', emoji: '🎍', isShiny: false },
  { id: 'incense_stick', name: 'Pine Incense', emoji: '🕯️', isShiny: false },
  { id: 'stone_token', name: 'Balancing Stone', emoji: '🪨', isShiny: false }
];

export const entities: EntityTemplate[] = [
  {
    id: 'ninja',
    name: 'Shadow Ninja',
    emoji: '🥷',
    spriteId: 'ninja_revealed',
    allowedReqs: ['lotus_flower', 'bamboo_shoot', 'incense_stick', 'moon_shard', 'gold_koban', 'brass_mirror']
  },
  {
    id: 'shrine_sakura',
    name: 'Ancient Sakura Altar',
    emoji: '🌸',
    allowedReqs: ['incense_stick', 'lotus_flower']
  },
  {
    id: 'shrine_koi_basin',
    name: 'Lotus Koi Basin',
    emoji: '🌊',
    allowedReqs: ['bamboo_shoot', 'lotus_flower']
  },
  {
    id: 'shrine_lantern_altar',
    name: 'Eternal Flame Altar',
    emoji: '🏮',
    allowedReqs: ['brass_mirror', 'gold_koban']
  },
  {
    id: 'shrine_komainu',
    name: 'Komainu Guardian Gate',
    emoji: '🦁',
    allowedReqs: ['gold_koban', 'moon_shard', 'brass_mirror']
  },
  {
    id: 'zen_cairn',
    name: 'Zen Balance Cairn',
    emoji: '🪨',
    spriteId: 'zen_cairn',
    allowedReqs: ['stone_token']
  }
];

export const TEA_PAVILION_CAMP: Point2D = { x: 14, y: 92 };
export const ZEN_CAIRN_POS: Point2D = { x: 50, y: 11 };

export const SANCTUARY_SPECS: readonly SanctuarySpec[] = [
  {
    id: 'shrine_sakura',
    name: 'Ancient Sakura Altar',
    emoji: '🌸',
    zone: 1,
    x: 24,
    y: 84
  },
  {
    id: 'shrine_koi_basin',
    name: 'Lotus Koi Basin',
    emoji: '🌊',
    zone: 1,
    x: 50,
    y: 67,
    isGatekeeper: true,
    unlocksZones: [2]
  },
  {
    id: 'shrine_lantern_altar',
    name: 'Eternal Tōrō Altar',
    emoji: '🏮',
    zone: 2,
    x: 84,
    y: 44
  },
  {
    id: 'shrine_komainu',
    name: 'Komainu Guardian Gate',
    emoji: '🦁',
    zone: 2,
    x: 50,
    y: 35,
    isGatekeeper: true,
    unlocksZones: [3]
  }
];

/**
 * Calm ember-lit meditation stones where caught ninjas sit peacefully in view
 * as stationary Give & Take traders after their surrender bow.
 */
export const MEDITATION_CUSHIONS: Readonly<Record<NinjaTerraceId, readonly Point2D[]>> = {
  1: [
    { x: 10.5, y: 80 },
    { x: 38.5, y: 79 },
    { x: 64.5, y: 86 }
  ],
  2: [
    { x: 12.5, y: 47 },
    { x: 58.0, y: 53 },
    { x: 89.5, y: 55 }
  ],
  3: [
    { x: 24.0, y: 29 },
    { x: 76.0, y: 29 },
    { x: 42.0, y: 15 }
  ]
};

export const HONOR_LINE_POSITIONS: readonly Point2D[] = [
  { x: 7.5, y: 74 },
  { x: 7.5, y: 78 },
  { x: 7.5, y: 82 },
  { x: 7.5, y: 86 },
  { x: 7.5, y: 90 },
  { x: 7.5, y: 94 },
  { x: 21.5, y: 95 }
];

export const WATER_BUFFALO_HERD: readonly WaterBuffaloSpec[] = [
  { id: 'buffalo_1', x: 67.5, y: 60.2, scaleX: 1, phaseOffsetMs: 0 },
  { id: 'buffalo_2', x: 72.5, y: 58.8, scaleX: -1, phaseOffsetMs: 750 },
  { id: 'buffalo_3', x: 77.2, y: 61.6, scaleX: -1, phaseOffsetMs: 1450 },
  { id: 'buffalo_4', x: 70.8, y: 63.0, scaleX: 1, phaseOffsetMs: 2100 }
];

export const FLOOR_PICKUP_SPOTS: readonly FloorPickupSpotSpec[] = [
  // Zone 1 — Lower Bamboo Terrace
  { id: 'pick_z1_shiny_sand', zone: 1, x: 56.5, y: 89.0, isShiny: true },
  { id: 'pick_z1_shiny_east', zone: 1, x: 75.5, y: 86.5, isShiny: true },
  { id: 'pick_z1_shiny_west', zone: 1, x: 35.0, y: 74.0, isShiny: true },
  { id: 'pick_z1_matte_pond', zone: 1, x: 18.5, y: 76.0, isShiny: false },
  { id: 'pick_z1_matte_step', zone: 1, x: 46.5, y: 93.0, isShiny: false },
  { id: 'pick_z1_matte_east', zone: 1, x: 89.0, y: 75.0, isShiny: false },

  // Zone 2 — Koi Pond & Buffalo Meadow
  { id: 'pick_z2_shiny_w', zone: 2, x: 24.5, y: 46.5, isShiny: true },
  { id: 'pick_z2_shiny_mid', zone: 2, x: 64.0, y: 47.0, isShiny: true },
  { id: 'pick_z2_shiny_herd', zone: 2, x: 85.0, y: 62.5, isShiny: true },
  { id: 'pick_z2_matte_lily', zone: 2, x: 26.5, y: 58.0, isShiny: false },
  { id: 'pick_z2_matte_reeds', zone: 2, x: 37.5, y: 42.5, isShiny: false },
  { id: 'pick_z2_matte_grass', zone: 2, x: 58.5, y: 63.5, isShiny: false },

  // Zone 3 — Moonlit Summit
  { id: 'pick_z3_shiny_w', zone: 3, x: 39.5, y: 24.8, isShiny: true },
  { id: 'pick_z3_shiny_e', zone: 3, x: 65.5, y: 24.8, isShiny: true },
  { id: 'pick_z3_matte_w', zone: 3, x: 18.5, y: 22.0, isShiny: false },
  { id: 'pick_z3_matte_e', zone: 3, x: 81.5, y: 21.5, isShiny: false }
];

export const GARDEN_BRAZIERS: readonly GardenBrazierSpec[] = [
  { id: 'toro_pavilion', name: 'Tea Gate Tōrō', terrace: 1, x: 31, y: 87, zone: 1, radius: 26 },
  { id: 'toro_gate_east', name: 'East Pine Tōrō', terrace: 1, x: 77, y: 80, zone: 1, radius: 26 },
  { id: 'toro_pond_west', name: 'Koi Bank Tōrō', terrace: 2, x: 20, y: 52, zone: 2, radius: 26 },
  { id: 'toro_gallery_mid', name: 'Terrace Bridge Tōrō', terrace: 2, x: 52, y: 57, zone: 2, radius: 27 },
  { id: 'toro_gallery_east', name: 'Warrior Walk Tōrō', terrace: 2, x: 81, y: 47, zone: 2, radius: 26 },
  { id: 'toro_summit_west', name: 'West Obelisk Tōrō', terrace: 3, x: 26, y: 26, zone: 3, radius: 26 },
  { id: 'toro_summit_east', name: 'East Obelisk Tōrō', terrace: 3, x: 74, y: 26, zone: 3, radius: 26 }
];

export const DEFAULT_LIT_BRAZIERS: readonly string[] = [
  'toro_pavilion',
  'toro_gallery_mid',
  'toro_summit_west'
];

export const GARDEN_PROPS: readonly GardenPropSpec[] = [
  // Terrace 3 — Summit Moonstone Obelisks & Sakura Shrine
  {
    id: 'sakura_t3_west',
    kind: 'sakura',
    terrace: 3,
    x: 18,
    y: 17,
    widthCqw: 22,
    heightCqw: 22,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'sakura_t3_east',
    kind: 'sakura',
    terrace: 3,
    x: 82,
    y: 16,
    widthCqw: 22,
    heightCqw: 22,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'obelisk_t3_nw',
    kind: 'obelisk',
    terrace: 3,
    x: 36,
    y: 21,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'obelisk_t3_ne',
    kind: 'obelisk',
    terrace: 3,
    x: 64,
    y: 21,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'statue_t3_west',
    kind: 'terracotta_warrior',
    terrace: 3,
    x: 31,
    y: 31,
    widthCqw: 12.5,
    heightCqw: 14,
    blocker: { wCqw: 6.2, hCqw: 6.4, offsetYCqw: 0 }
  },
  {
    id: 'statue_t3_east',
    kind: 'terracotta_warrior',
    terrace: 3,
    x: 70,
    y: 31,
    widthCqw: 12.5,
    heightCqw: 14,
    blocker: { wCqw: 6.2, hCqw: 6.4, offsetYCqw: 0 }
  },

  // Terrace 2 — Middle Koi Pond & Buffalo Marsh & Terracotta Gallery
  {
    id: 'obelisk_t2_west',
    kind: 'obelisk',
    terrace: 2,
    x: 23,
    y: 42,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'obelisk_t2_center',
    kind: 'obelisk',
    terrace: 2,
    x: 50,
    y: 48,
    widthCqw: 14.5,
    heightCqw: 18.5,
    blocker: { wCqw: 7.4, hCqw: 7.6, offsetYCqw: -0.8 }
  },
  {
    id: 'sakura_t2_east',
    kind: 'sakura',
    terrace: 2,
    x: 84,
    y: 52,
    widthCqw: 21,
    heightCqw: 21,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'statue_t2_pond',
    kind: 'terracotta_warrior',
    terrace: 2,
    x: 38,
    y: 60,
    widthCqw: 12.5,
    heightCqw: 14,
    blocker: { wCqw: 6.2, hCqw: 6.4, offsetYCqw: 0 }
  },
  {
    id: 'statue_t2_east',
    kind: 'terracotta_warrior',
    terrace: 2,
    x: 88,
    y: 39,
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
    y: 77,
    widthCqw: 22,
    heightCqw: 22,
    blocker: { wCqw: 6.0, hCqw: 6.4, offsetYCqw: 1.5 }
  },
  {
    id: 'obelisk_t1_center',
    kind: 'obelisk',
    terrace: 1,
    x: 53,
    y: 83,
    widthCqw: 14,
    heightCqw: 18,
    blocker: { wCqw: 7.2, hCqw: 7.4, offsetYCqw: -0.8 }
  },
  {
    id: 'statue_t1_east',
    kind: 'terracotta_warrior',
    terrace: 1,
    x: 84,
    y: 86,
    widthCqw: 12.5,
    heightCqw: 14,
    blocker: { wCqw: 6.2, hCqw: 6.4, offsetYCqw: 0 }
  }
];

export const LOW_COVER_PROPS: readonly LowCoverPropSpec[] = [
  { id: 'boulder_t3_center', kind: 'boulder', terrace: 3, x: 50, y: 27, blocker: { wCqw: 8.2, hCqw: 4.4, offsetYCqw: 0.2 } },
  { id: 'boulder_t2_bridge', kind: 'boulder', terrace: 2, x: 64, y: 42, blocker: { wCqw: 8.2, hCqw: 4.4, offsetYCqw: 0.2 } },
  { id: 'reeds_t2_north', kind: 'reeds', terrace: 2, x: 34, y: 46 },
  { id: 'reeds_t2_south', kind: 'reeds', terrace: 2, x: 21, y: 63 },
  { id: 'boulder_t1_mid', kind: 'boulder', terrace: 1, x: 67, y: 74, blocker: { wCqw: 8.2, hCqw: 4.4, offsetYCqw: 0.2 } },
  { id: 'reeds_t1_west', kind: 'reeds', terrace: 1, x: 18, y: 72 },
  { id: 'boulder_t1_south', kind: 'boulder', terrace: 1, x: 42, y: 91, blocker: { wCqw: 8.2, hCqw: 4.4, offsetYCqw: 0.2 } }
];

function appendRectSegments(
  segments: ObstacleSegment[],
  id: string,
  xPct: number,
  yPct: number,
  blocker: BlockerBoxCqw,
  screens: number
): void {
  const cy = yPct * screens + (blocker.offsetYCqw ?? 0);
  const halfW = blocker.wCqw / 2;
  const halfH = blocker.hCqw / 2;
  const x1 = xPct - halfW;
  const x2 = xPct + halfW;
  const y1 = cy - halfH;
  const y2 = cy + halfH;
  const meta = { isRock: true, blocksSight: true, rockId: id, minX: x1, maxX: x2, yTop: y1, yBottom: y2 };
  segments.push(
    { a: { x: x1, y: y1 }, b: { x: x2, y: y1 }, ...meta },
    { a: { x: x2, y: y1 }, b: { x: x2, y: y2 }, ...meta },
    { a: { x: x2, y: y2 }, b: { x: x1, y: y2 }, ...meta },
    { a: { x: x1, y: y2 }, b: { x: x1, y: y1 }, ...meta }
  );
}

export function getNinjaGardenObstacleSegments(screens: number = GARDEN_SCREENS): ObstacleSegment[] {
  const segments: ObstacleSegment[] = [];
  for (const prop of GARDEN_PROPS) {
    appendRectSegments(segments, prop.id, prop.x, prop.y, prop.blocker, screens);
  }
  for (const low of LOW_COVER_PROPS) {
    if (low.blocker) {
      appendRectSegments(segments, low.id, low.x, low.y, low.blocker, screens);
    }
  }
  return segments;
}

export const HIDING_SPOTS: readonly HidingSpotSpec[] = [
  // --- Terrace 3 (Zone 3: Summit, y: 5..35) ---
  { id: 'spot_t3_ob_nw_left', propId: 'obelisk_t3_nw', terrace: 3, x: 31.8, y: 20.6, zone: 3, kind: 'behind', method: 'edge_peek', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_ob_ne_right', propId: 'obelisk_t3_ne', terrace: 3, x: 68.2, y: 20.6, zone: 3, kind: 'behind', method: 'edge_peek', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_top_boulder', propId: 'boulder_t3_center', terrace: 3, x: 50.0, y: 25.8, zone: 3, kind: 'behind', method: 'top_peek', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_canopy_w', propId: 'sakura_t3_west', terrace: 3, x: 19.6, y: 13.5, zone: 3, kind: 'behind', method: 'canopy_perch', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_canopy_e', propId: 'sakura_t3_east', terrace: 3, x: 80.5, y: 12.6, zone: 3, kind: 'behind', method: 'canopy_perch', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_mimic_w', propId: 'statue_t3_west', terrace: 3, x: 25.2, y: 31.0, zone: 3, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_mimic_e', propId: 'statue_t3_east', terrace: 3, x: 75.8, y: 31.0, zone: 3, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_shadow_nw', propId: 'obelisk_t3_nw', terrace: 3, x: 37.0, y: 24.0, zone: 3, kind: 'shadow', method: 'ground_shadow', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t3_shadow_ne', propId: 'obelisk_t3_ne', terrace: 3, x: 66.4, y: 24.0, zone: 3, kind: 'shadow', method: 'ground_shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },

  // --- Terrace 2 (Zone 2: Koi Pond, Buffalo Herd & Terracotta Gallery, y: 36..67) ---
  { id: 'spot_t2_ob_w_right', propId: 'obelisk_t2_west', terrace: 2, x: 27.2, y: 41.6, zone: 2, kind: 'behind', method: 'edge_peek', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_ob_c_left', propId: 'obelisk_t2_center', terrace: 2, x: 45.6, y: 47.6, zone: 2, kind: 'behind', method: 'edge_peek', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_top_boulder', propId: 'boulder_t2_bridge', terrace: 2, x: 64.0, y: 40.8, zone: 2, kind: 'behind', method: 'top_peek', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_canopy_e', propId: 'sakura_t2_east', terrace: 2, x: 82.6, y: 48.5, zone: 2, kind: 'behind', method: 'canopy_perch', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_mimic_pond', propId: 'statue_t2_pond', terrace: 2, x: 43.8, y: 60.0, zone: 2, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_mimic_east', propId: 'statue_t2_east', terrace: 2, x: 93.4, y: 39.0, zone: 2, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_reed_n', propId: 'reeds_t2_north', terrace: 2, x: 34.0, y: 44.8, zone: 2, kind: 'behind', method: 'pond_reed', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_reed_s', propId: 'reeds_t2_south', terrace: 2, x: 21.0, y: 61.8, zone: 2, kind: 'behind', method: 'pond_reed', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_buffalo_a', propId: 'buffalo_herd', terrace: 2, x: 70.2, y: 60.4, zone: 2, kind: 'behind', method: 'buffalo_herd', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_buffalo_b', propId: 'buffalo_herd', terrace: 2, x: 74.6, y: 60.0, zone: 2, kind: 'behind', method: 'buffalo_herd', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_shadow_west', propId: 'obelisk_t2_west', terrace: 2, x: 23.2, y: 45.2, zone: 2, kind: 'shadow', method: 'ground_shadow', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_shadow_center', propId: 'obelisk_t2_center', terrace: 2, x: 51.2, y: 51.2, zone: 2, kind: 'shadow', method: 'ground_shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t2_shadow_bridge', propId: 'boulder_t2_bridge', terrace: 2, x: 65.6, y: 44.6, zone: 2, kind: 'shadow', method: 'ground_shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },

  // --- Terrace 1 (Zone 1: Lower Bamboo Gate & Tea Pavilion, y: 68..96) ---
  { id: 'spot_t1_sakura_left', propId: 'sakura_t1_west', terrace: 1, x: 21.8, y: 76.6, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_ob_right', propId: 'obelisk_t1_center', terrace: 1, x: 57.2, y: 82.6, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_top_boulder_m', propId: 'boulder_t1_mid', terrace: 1, x: 67.0, y: 72.8, zone: 1, kind: 'behind', method: 'top_peek', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_top_boulder_s', propId: 'boulder_t1_south', terrace: 1, x: 42.0, y: 89.8, zone: 1, kind: 'behind', method: 'top_peek', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_canopy_w', propId: 'sakura_t1_west', terrace: 1, x: 27.6, y: 73.6, zone: 1, kind: 'behind', method: 'canopy_perch', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_mimic_e', propId: 'statue_t1_east', terrace: 1, x: 89.8, y: 86.0, zone: 1, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_reed_w', propId: 'reeds_t1_west', terrace: 1, x: 18.0, y: 70.8, zone: 1, kind: 'behind', method: 'pond_reed', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_shadow_center', propId: 'obelisk_t1_center', terrace: 1, x: 54.0, y: 86.2, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_t1_shadow_boulder', propId: 'boulder_t1_mid', terrace: 1, x: 68.2, y: 76.6, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 }
];

export const CRITTER_PERCHES: readonly CritterPerchSpec[] = [
  { id: 'perch_t2_pond_n', kind: 'frog', terrace: 2, x: 27, y: 48 },
  { id: 'perch_t2_pond_s', kind: 'frog', terrace: 2, x: 32, y: 62 },
  { id: 'perch_t1_lily', kind: 'frog', terrace: 1, x: 20, y: 74 },
  { id: 'perch_t3_canopy_w', kind: 'owl', terrace: 3, x: 21, y: 14 },
  { id: 'perch_t3_canopy_e', kind: 'owl', terrace: 3, x: 79, y: 13 },
  { id: 'perch_t2_bamboo_e', kind: 'owl', terrace: 2, x: 91, y: 49 }
];

export const WIND_FOLIAGE: readonly WindFoliageSpec[] = [
  { id: 'fol_t3_pampas_w', kind: 'pampas', terrace: 3, x: 14, y: 27, scale: 1.05, phaseSec: 0.2, gusty: true },
  { id: 'fol_t3_fern_mid', kind: 'fern', terrace: 3, x: 44, y: 17, scale: 0.9, phaseSec: 1.1 },
  { id: 'fol_t3_bush_e', kind: 'bush', terrace: 3, x: 88, y: 28, scale: 1.0, phaseSec: 2.3, gusty: true },
  { id: 'fol_t3_bamboo_e', kind: 'bamboo', terrace: 3, x: 93, y: 12, scale: 1.1, phaseSec: 0.7 },

  { id: 'fol_t2_bush_w', kind: 'bush', terrace: 2, x: 13, y: 47, scale: 1.05, phaseSec: 1.6, gusty: true },
  { id: 'fol_t2_pampas_c', kind: 'pampas', terrace: 2, x: 58, y: 64, scale: 1.0, phaseSec: 2.8, gusty: true },
  { id: 'fol_t2_fern_e', kind: 'fern', terrace: 2, x: 74, y: 39, scale: 0.95, phaseSec: 0.5 },
  { id: 'fol_t2_bamboo_w', kind: 'bamboo', terrace: 2, x: 8, y: 58, scale: 1.15, phaseSec: 1.9 },

  { id: 'fol_t1_pampas_e', kind: 'pampas', terrace: 1, x: 89, y: 74, scale: 1.05, phaseSec: 0.9, gusty: true },
  { id: 'fol_t1_bush_mid', kind: 'bush', terrace: 1, x: 39, y: 74, scale: 0.95, phaseSec: 2.1, gusty: true },
  { id: 'fol_t1_fern_se', kind: 'fern', terrace: 1, x: 64, y: 92, scale: 1.0, phaseSec: 1.4 },
  { id: 'fol_t1_bamboo_e', kind: 'bamboo', terrace: 1, x: 92, y: 90, scale: 1.1, phaseSec: 2.6 }
];

export const mapNodes: MapNode[] = [
  ...HIDING_SPOTS.slice(0, 7).map((spot, idx) => ({
    id: `ninja_slot_${idx + 1}`,
    x: spot.x,
    y: spot.y,
    zone: spot.zone
  })),
  ...SANCTUARY_SPECS.map(s => ({
    id: s.id,
    x: s.x,
    y: s.y,
    zone: s.zone,
    isGatekeeper: Boolean(s.isGatekeeper),
    unlocksZones: s.unlocksZones
  })),
  {
    id: 'zen_cairn',
    x: ZEN_CAIRN_POS.x,
    y: ZEN_CAIRN_POS.y,
    zone: 3,
    isGoal: true,
    isGoalNode: true
  }
];

export const sceneryNodes: SceneryNode[] = [];
