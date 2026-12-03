import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  Point2D,
  SceneryNode
} from '../../types/index.ts';

export type GardenPropKind = 'sakura' | 'obelisk' | 'terracotta_warrior';
export type HidingKind = 'behind' | 'shadow';
export type HidingMethod =
  | 'edge_peek'
  | 'top_peek'
  | 'ground_shadow'
  | 'canopy_perch'
  | 'statue_mimic'
  | 'pond_reed';
export type PeekSide = 'left' | 'right' | 'center';

export interface GardenPropSpec {
  id: string;
  kind: GardenPropKind;
  x: number;
  y: number;
  widthCqw: number;
  heightCqw: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowRx: number;
  shadowRy: number;
}

export interface GardenBrazierSpec {
  id: string;
  x: number;
  y: number;
  zone: number;
  radius: number;
}

export interface HidingSpotSpec {
  id: string;
  propId: string;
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
  x: number;
  y: number;
}

export const items: ItemDefinition[] = [
  { id: 'stone_token', name: 'Balancing Stone', emoji: '🪨' }
];

export const entities: EntityTemplate[] = [
  {
    id: 'ninja',
    name: 'Shadow Ninja',
    emoji: '🥷',
    spriteId: 'ninja_revealed',
    allowedReqs: []
  },
  {
    id: 'zen_cairn',
    name: 'Zen Balance Cairn',
    emoji: '🪨',
    spriteId: 'zen_cairn',
    allowedReqs: ['stone_token']
  }
];

export const TEA_PAVILION_CAMP: Point2D = { x: 14, y: 84 };
export const ZEN_CAIRN_POS: Point2D = { x: 50, y: 17 };

export const HONOR_LINE_POSITIONS: readonly Point2D[] = [
  { x: 8.5, y: 26 },
  { x: 8.5, y: 34 },
  { x: 8.5, y: 42 },
  { x: 8.5, y: 50 },
  { x: 8.5, y: 58 },
  { x: 8.5, y: 66 },
  { x: 14.5, y: 72 }
];

export const GARDEN_BRAZIERS: readonly GardenBrazierSpec[] = [
  { id: 'brazier_west', x: 26, y: 36, zone: 1, radius: 24 },
  { id: 'brazier_east', x: 75, y: 33, zone: 1, radius: 24 },
  { id: 'brazier_south', x: 61, y: 74, zone: 1, radius: 24 }
];

export const GARDEN_PROPS: readonly GardenPropSpec[] = [
  {
    id: 'sakura_west',
    kind: 'sakura',
    x: 24,
    y: 25,
    widthCqw: 22,
    heightCqw: 22,
    shadowOffsetX: -4.8,
    shadowOffsetY: 3.5,
    shadowRx: 9.2,
    shadowRy: 4.2
  },
  {
    id: 'sakura_east',
    kind: 'sakura',
    x: 79,
    y: 24,
    widthCqw: 22,
    heightCqw: 22,
    shadowOffsetX: 4.8,
    shadowOffsetY: 3.5,
    shadowRx: 9.2,
    shadowRy: 4.2
  },
  {
    id: 'sakura_south',
    kind: 'sakura',
    x: 34,
    y: 80,
    widthCqw: 21,
    heightCqw: 21,
    shadowOffsetX: -4.5,
    shadowOffsetY: 3.2,
    shadowRx: 8.8,
    shadowRy: 4.0
  },
  {
    id: 'obelisk_nw',
    kind: 'obelisk',
    x: 39,
    y: 31,
    widthCqw: 13.5,
    heightCqw: 17.5,
    shadowOffsetX: -4.5,
    shadowOffsetY: 3.0,
    shadowRx: 7.2,
    shadowRy: 3.2
  },
  {
    id: 'obelisk_ne',
    kind: 'obelisk',
    x: 62,
    y: 30,
    widthCqw: 13.5,
    heightCqw: 17.5,
    shadowOffsetX: 4.5,
    shadowOffsetY: 3.0,
    shadowRx: 7.2,
    shadowRy: 3.2
  },
  {
    id: 'obelisk_center',
    kind: 'obelisk',
    x: 52,
    y: 52,
    widthCqw: 14.2,
    heightCqw: 18.2,
    shadowOffsetX: 4.8,
    shadowOffsetY: 3.2,
    shadowRx: 7.6,
    shadowRy: 3.4
  },
  {
    id: 'obelisk_se',
    kind: 'obelisk',
    x: 84,
    y: 63,
    widthCqw: 13.5,
    heightCqw: 17.5,
    shadowOffsetX: 4.5,
    shadowOffsetY: 3.0,
    shadowRx: 7.2,
    shadowRy: 3.2
  },
  {
    id: 'statue_pond',
    kind: 'terracotta_warrior',
    x: 42,
    y: 66,
    widthCqw: 12.5,
    heightCqw: 14.0,
    shadowOffsetX: -3.8,
    shadowOffsetY: 2.8,
    shadowRx: 6.4,
    shadowRy: 2.9
  },
  {
    id: 'statue_east_mid',
    kind: 'terracotta_warrior',
    x: 69,
    y: 51,
    widthCqw: 12.5,
    heightCqw: 14.0,
    shadowOffsetX: 3.8,
    shadowOffsetY: 2.8,
    shadowRx: 6.4,
    shadowRy: 2.9
  },
  {
    id: 'statue_far_east',
    kind: 'terracotta_warrior',
    x: 88,
    y: 44,
    widthCqw: 12.5,
    heightCqw: 14.0,
    shadowOffsetX: 3.6,
    shadowOffsetY: 2.8,
    shadowRx: 6.4,
    shadowRy: 2.9
  },
  {
    id: 'statue_south_east',
    kind: 'terracotta_warrior',
    x: 77,
    y: 82,
    widthCqw: 12.5,
    heightCqw: 14.0,
    shadowOffsetX: 3.8,
    shadowOffsetY: 2.8,
    shadowRx: 6.4,
    shadowRy: 2.9
  }
];

/** Low mossy boulders & pond reed clumps rendered as dedicated 2.5D cover spots for `top_peek` & `pond_reed`. */
export const LOW_COVER_PROPS: ReadonlyArray<{ id: string; kind: 'boulder' | 'reeds'; x: number; y: number }> = [
  { id: 'boulder_north', kind: 'boulder', x: 50, y: 36 },
  { id: 'boulder_east', kind: 'boulder', x: 74, y: 69 },
  { id: 'boulder_sw', kind: 'boulder', x: 24, y: 71 },
  { id: 'reeds_west', kind: 'reeds', x: 21, y: 54 },
  { id: 'reeds_east', kind: 'reeds', x: 35, y: 51 }
];

/**
 * 18 candidate hiding spots spanning 6 genuinely distinct hiding methods:
 * - `edge_peek`: Cropped sideways peek around vertical obelisk/trunk edges
 * - `top_peek`: Rounded hood dome peeking over a mossy Zen boulder ridge
 * - `canopy_perch`: Tucked high inside sakura branches (shared with owls)
 * - `statue_mimic`: Monochrome weathered-stone ninja standing beside Terracotta Warriors
 * - `pond_reed`: Tucked behind swaying koi-pond reed clumps (shared with frogs)
 * - `ground_shadow`: Low stretched silhouette inside cast shadow pools (flushed by light)
 */
export const HIDING_SPOTS: readonly HidingSpotSpec[] = [
  // 1. Edge peeks around obelisks & trunks
  { id: 'spot_obelisk_nw_left', propId: 'obelisk_nw', x: 35.0, y: 29.8, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_obelisk_ne_right', propId: 'obelisk_ne', x: 66.0, y: 29.0, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_obelisk_c_left', propId: 'obelisk_center', x: 47.6, y: 50.6, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_sakura_w_left', propId: 'sakura_west', x: 19.6, y: 24.4, zone: 1, kind: 'behind', method: 'edge_peek', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },

  // 2. Top peeks over low mossy Zen boulders
  { id: 'spot_top_boulder_n', propId: 'boulder_north', x: 50.0, y: 33.4, zone: 1, kind: 'behind', method: 'top_peek', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_top_boulder_e', propId: 'boulder_east', x: 74.0, y: 66.4, zone: 1, kind: 'behind', method: 'top_peek', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_top_boulder_sw', propId: 'boulder_sw', x: 24.0, y: 68.4, zone: 1, kind: 'behind', method: 'top_peek', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },

  // 3. Canopy perches high in sakura branches
  { id: 'spot_canopy_w', propId: 'sakura_west', x: 23.0, y: 15.8, zone: 1, kind: 'behind', method: 'canopy_perch', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_canopy_e', propId: 'sakura_east', x: 80.5, y: 15.2, zone: 1, kind: 'behind', method: 'canopy_perch', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_canopy_s', propId: 'sakura_south', x: 35.5, y: 71.2, zone: 1, kind: 'behind', method: 'canopy_perch', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },

  // 4. Statue mimics standing stiffly beside Terracotta Warriors
  { id: 'spot_mimic_em', propId: 'statue_east_mid', x: 63.2, y: 50.8, zone: 1, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_mimic_se', propId: 'statue_south_east', x: 83.2, y: 81.8, zone: 1, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_mimic_pond', propId: 'statue_pond', x: 47.4, y: 65.8, zone: 1, kind: 'behind', method: 'statue_mimic', peekSide: 'center', eyeOffsetX: 0, eyeOffsetY: 0 },

  // 5. Pond reed cover beside koi pond
  { id: 'spot_reed_w', propId: 'reeds_west', x: 21.0, y: 51.8, zone: 1, kind: 'behind', method: 'pond_reed', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_reed_e', propId: 'reeds_east', x: 35.0, y: 48.8, zone: 1, kind: 'behind', method: 'pond_reed', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },

  // 6. Low stretched ground-shadow stealth inside cast shadow pools (flushed by light)
  { id: 'spot_shadow_obelisk_nw', propId: 'obelisk_nw', x: 34.4, y: 34.2, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_shadow_obelisk_ne', propId: 'obelisk_ne', x: 66.8, y: 33.4, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_shadow_obelisk_c', propId: 'obelisk_center', x: 56.8, y: 55.6, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 },
  { id: 'spot_shadow_obelisk_se', propId: 'obelisk_se', x: 88.6, y: 66.6, zone: 1, kind: 'shadow', method: 'ground_shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: 0 }
];

export const CRITTER_PERCHES: readonly CritterPerchSpec[] = [
  { id: 'perch_pond_north', kind: 'frog', x: 24, y: 50 },
  { id: 'perch_pond_south', kind: 'frog', x: 34, y: 63 },
  { id: 'perch_bamboo_sw', kind: 'frog', x: 21, y: 74 },
  { id: 'perch_canopy_w', kind: 'owl', x: 26, y: 17 },
  { id: 'perch_canopy_e', kind: 'owl', x: 77, y: 16 },
  { id: 'perch_bamboo_ne', kind: 'owl', x: 91, y: 28 }
];

export const mapNodes: MapNode[] = [
  ...HIDING_SPOTS.slice(0, 7).map((spot, idx) => ({
    id: `ninja_slot_${idx + 1}`,
    x: spot.x,
    y: spot.y,
    zone: 1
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
