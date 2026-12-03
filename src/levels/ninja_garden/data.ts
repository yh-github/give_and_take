import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  Point2D,
  SceneryNode
} from '../../types/index.ts';

export type GardenPropKind = 'sakura' | 'obelisk' | 'terracotta_warrior';
export type HidingKind = 'behind' | 'shadow';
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
    widthCqw: 15,
    heightCqw: 15,
    shadowOffsetX: -3.5,
    shadowOffsetY: 3.0,
    shadowRx: 7.5,
    shadowRy: 3.4
  },
  {
    id: 'sakura_east',
    kind: 'sakura',
    x: 79,
    y: 24,
    widthCqw: 15,
    heightCqw: 15,
    shadowOffsetX: 3.5,
    shadowOffsetY: 3.0,
    shadowRx: 7.5,
    shadowRy: 3.4
  },
  {
    id: 'sakura_south',
    kind: 'sakura',
    x: 34,
    y: 80,
    widthCqw: 14.5,
    heightCqw: 14.5,
    shadowOffsetX: -3.2,
    shadowOffsetY: 2.8,
    shadowRx: 7.0,
    shadowRy: 3.2
  },
  {
    id: 'obelisk_nw',
    kind: 'obelisk',
    x: 39,
    y: 31,
    widthCqw: 9.2,
    heightCqw: 12.2,
    shadowOffsetX: -3.4,
    shadowOffsetY: 2.6,
    shadowRx: 5.5,
    shadowRy: 2.6
  },
  {
    id: 'obelisk_ne',
    kind: 'obelisk',
    x: 62,
    y: 30,
    widthCqw: 9.2,
    heightCqw: 12.2,
    shadowOffsetX: 3.4,
    shadowOffsetY: 2.6,
    shadowRx: 5.5,
    shadowRy: 2.6
  },
  {
    id: 'obelisk_center',
    kind: 'obelisk',
    x: 52,
    y: 52,
    widthCqw: 9.6,
    heightCqw: 12.8,
    shadowOffsetX: 3.8,
    shadowOffsetY: 2.8,
    shadowRx: 5.8,
    shadowRy: 2.8
  },
  {
    id: 'obelisk_se',
    kind: 'obelisk',
    x: 84,
    y: 63,
    widthCqw: 9.2,
    heightCqw: 12.2,
    shadowOffsetX: 3.4,
    shadowOffsetY: 2.6,
    shadowRx: 5.5,
    shadowRy: 2.6
  },
  {
    id: 'statue_pond',
    kind: 'terracotta_warrior',
    x: 42,
    y: 66,
    widthCqw: 8.6,
    heightCqw: 9.6,
    shadowOffsetX: -2.8,
    shadowOffsetY: 2.4,
    shadowRx: 4.8,
    shadowRy: 2.2
  },
  {
    id: 'statue_east_mid',
    kind: 'terracotta_warrior',
    x: 69,
    y: 51,
    widthCqw: 8.6,
    heightCqw: 9.6,
    shadowOffsetX: 2.8,
    shadowOffsetY: 2.4,
    shadowRx: 4.8,
    shadowRy: 2.2
  },
  {
    id: 'statue_far_east',
    kind: 'terracotta_warrior',
    x: 88,
    y: 44,
    widthCqw: 8.6,
    heightCqw: 9.6,
    shadowOffsetX: 2.6,
    shadowOffsetY: 2.4,
    shadowRx: 4.8,
    shadowRy: 2.2
  },
  {
    id: 'statue_south_east',
    kind: 'terracotta_warrior',
    x: 77,
    y: 82,
    widthCqw: 8.6,
    heightCqw: 9.6,
    shadowOffsetX: 2.8,
    shadowOffsetY: 2.4,
    shadowRx: 4.8,
    shadowRy: 2.2
  }
];

/**
 * 16 candidate hiding spots combining:
 * - `behind`: physically occluded behind 2.5D trunks, obelisks, and statues (peeking left/right)
 * - `shadow`: crouched inside cast shadow pools (exact shadow color, exposed/flushed by light)
 */
export const HIDING_SPOTS: readonly HidingSpotSpec[] = [
  // Behind 2.5D props
  { id: 'spot_sakura_w_left', propId: 'sakura_west', x: 20.6, y: 24.4, zone: 1, kind: 'behind', peekSide: 'left', eyeOffsetX: -0.6, eyeOffsetY: -0.4 },
  { id: 'spot_sakura_e_right', propId: 'sakura_east', x: 82.4, y: 23.4, zone: 1, kind: 'behind', peekSide: 'right', eyeOffsetX: 0.6, eyeOffsetY: -0.4 },
  { id: 'spot_sakura_s_right', propId: 'sakura_south', x: 37.6, y: 79.2, zone: 1, kind: 'behind', peekSide: 'right', eyeOffsetX: 0.6, eyeOffsetY: -0.4 },
  { id: 'spot_obelisk_nw_left', propId: 'obelisk_nw', x: 36.2, y: 30.2, zone: 1, kind: 'behind', peekSide: 'left', eyeOffsetX: -0.5, eyeOffsetY: -0.3 },
  { id: 'spot_obelisk_ne_right', propId: 'obelisk_ne', x: 64.8, y: 29.2, zone: 1, kind: 'behind', peekSide: 'right', eyeOffsetX: 0.5, eyeOffsetY: -0.3 },
  { id: 'spot_obelisk_c_left', propId: 'obelisk_center', x: 49.0, y: 51.2, zone: 1, kind: 'behind', peekSide: 'left', eyeOffsetX: -0.5, eyeOffsetY: -0.3 },
  { id: 'spot_obelisk_se_left', propId: 'obelisk_se', x: 81.2, y: 62.2, zone: 1, kind: 'behind', peekSide: 'left', eyeOffsetX: -0.5, eyeOffsetY: -0.3 },
  { id: 'spot_statue_pond_right', propId: 'statue_pond', x: 44.8, y: 65.2, zone: 1, kind: 'behind', peekSide: 'right', eyeOffsetX: 0.5, eyeOffsetY: -0.3 },
  { id: 'spot_statue_em_left', propId: 'statue_east_mid', x: 66.2, y: 50.2, zone: 1, kind: 'behind', peekSide: 'left', eyeOffsetX: -0.5, eyeOffsetY: -0.3 },
  { id: 'spot_statue_fe_left', propId: 'statue_far_east', x: 85.2, y: 43.2, zone: 1, kind: 'behind', peekSide: 'left', eyeOffsetX: -0.5, eyeOffsetY: -0.3 },

  // Cast shadow pools
  { id: 'spot_shadow_sakura_w', propId: 'sakura_west', x: 18.8, y: 29.0, zone: 1, kind: 'shadow', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: -0.3 },
  { id: 'spot_shadow_obelisk_nw', propId: 'obelisk_nw', x: 34.8, y: 34.8, zone: 1, kind: 'shadow', peekSide: 'left', eyeOffsetX: 0, eyeOffsetY: -0.3 },
  { id: 'spot_shadow_obelisk_ne', propId: 'obelisk_ne', x: 66.8, y: 34.0, zone: 1, kind: 'shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: -0.3 },
  { id: 'spot_shadow_obelisk_c', propId: 'obelisk_center', x: 56.6, y: 56.2, zone: 1, kind: 'shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: -0.3 },
  { id: 'spot_shadow_obelisk_se', propId: 'obelisk_se', x: 88.2, y: 67.2, zone: 1, kind: 'shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: -0.3 },
  { id: 'spot_shadow_statue_se', propId: 'statue_south_east', x: 81.2, y: 86.0, zone: 1, kind: 'shadow', peekSide: 'right', eyeOffsetX: 0, eyeOffsetY: -0.3 }
];

export const CRITTER_PERCHES: readonly CritterPerchSpec[] = [
  { id: 'perch_pond_north', kind: 'frog', x: 24, y: 49 },
  { id: 'perch_pond_south', kind: 'frog', x: 34, y: 64 },
  { id: 'perch_bamboo_sw', kind: 'frog', x: 22, y: 74 },
  { id: 'perch_canopy_w', kind: 'owl', x: 26, y: 18 },
  { id: 'perch_canopy_e', kind: 'owl', x: 77, y: 17 },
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
