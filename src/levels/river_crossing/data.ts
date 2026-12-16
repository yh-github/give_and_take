import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D,
  SceneryNode
} from '../../types/index.ts';

export const RIVER_SCREENS = 3.5;
export const RIVER_CAMP_POS: Point2D = { x: 28, y: 69 };

// === River Crossing: Curated Grounded Items ===
export const items: ItemDefinition[] = [
  // Free South-Bank Forage & River Catch
  { id: 'flower', name: 'Flower', emoji: '🌸' },
  { id: 'apple', name: 'Apple', emoji: '🍎' },
  { id: 'egg', name: 'Egg', emoji: '🥚' },
  { id: 'fish', name: 'Fish', emoji: '🐟' },
  // Village Foods & Goods
  { id: 'bread', name: 'Bread', emoji: '🥖' },
  { id: 'cheese', name: 'Cheese', emoji: '🧀' },
  { id: 'honey', name: 'Wild Honey', emoji: '🍯' },
  { id: 'bone', name: 'Bone', emoji: '🦴' },
  // Travel Gear, Woods & Rare Curios
  { id: 'rope', name: 'Rope', emoji: '🪢' },
  { id: 'lantern', name: 'Lantern', emoji: '🏮' },
  { id: 'gold', name: 'Gold', emoji: '🪙' },
  { id: 'map', name: 'Map', emoji: '🗺️' },
  { id: 'flute', name: 'Flute', emoji: '🪈' },
  { id: 'axe', name: 'Axe', emoji: '🪓' },
  { id: 'wood', name: 'Timber', emoji: '🪵' }
];

export const SOUTH_FORAGE_ITEM_IDS = ['flower', 'apple', 'egg'] as const;

export const SOUTH_TRADER_IDS = [
  'baker',
  'farmer',
  'fisherman',
  'weaver',
  'carpenter',
  'merchant'
] as const;

export const NORTH_COMMON_TRADER_IDS = [
  'woodcutter',
  'nomad',
  'bear',
  'miner'
] as const;

export const NORTH_RARE_TRADER_IDS = [
  'fairy',
  'knight',
  'wizard'
] as const;

// === River Crossing: Curated Entity Templates ===
export const entities: EntityTemplate[] = [
  // South Bank — Village Folk & Hound
  { id: 'baker', name: 'Baker', emoji: '👨‍🍳', allowedReqs: ['apple', 'honey', 'egg', 'flower', 'gold', 'cheese'] },
  { id: 'farmer', name: 'Farmer', emoji: '👩‍🌾', allowedReqs: ['flower', 'apple', 'bread', 'rope', 'gold', 'egg'] },
  { id: 'fisherman', name: 'Pier Fisherman', emoji: '🎣', allowedReqs: ['bread', 'cheese', 'rope', 'gold', 'apple', 'fish'] },
  { id: 'weaver', name: 'Village Weaver', emoji: '🧵', allowedReqs: ['flower', 'honey', 'egg', 'apple', 'gold', 'flute'] },
  { id: 'carpenter', name: 'Village Carpenter', emoji: '🧑‍🔧', allowedReqs: ['gold', 'wood', 'rope', 'bread', 'cheese', 'lantern'] },
  { id: 'merchant', name: 'Peddler', emoji: '🧳', allowedReqs: ['honey', 'cheese', 'fish', 'flower', 'map', 'gold', 'flute'] },
  { id: 'dog', name: 'Hound', emoji: '🐕', allowedReqs: ['bone', 'fish', 'bread', 'cheese', 'egg'] },

  // Central Gorge Crossing
  { id: 'troll', name: 'Bridge Troll', emoji: '🧌', allowedReqs: ['bread', 'fish', 'cheese', 'honey', 'gold', 'bone', 'flute'] },

  // North Bank — Wild Woods & Rare Folklore
  { id: 'woodcutter', name: 'Woodcutter', emoji: '🧔', allowedReqs: ['bread', 'apple', 'cheese', 'fish', 'honey', 'rope'] },
  { id: 'nomad', name: 'Nomad', emoji: '👳‍♂️', allowedReqs: ['map', 'lantern', 'flute', 'gold', 'cheese', 'honey', 'bread'] },
  { id: 'bear', name: 'Bear', emoji: '🐻', allowedReqs: ['fish', 'honey', 'apple', 'cheese', 'egg'] },
  { id: 'miner', name: 'Dwarf Prospector', emoji: '👷', allowedReqs: ['lantern', 'rope', 'bread', 'map', 'gold', 'cheese'] },
  { id: 'fairy', name: 'Forest Fairy', emoji: '🧚‍♀️', allowedReqs: ['flower', 'honey', 'flute', 'apple'] },
  { id: 'knight', name: 'Wandering Knight', emoji: '🤺', allowedReqs: ['bread', 'cheese', 'gold', 'map', 'apple'] },
  { id: 'wizard', name: 'Hermit Wizard', emoji: '🧙‍♂️', allowedReqs: ['lantern', 'map', 'flute', 'honey', 'flower'] },

  // North Bank — Timber Chop & Downstream Raft Goal
  { id: 'timber_tree', name: 'Timber Pine', emoji: '🌲', allowedReqs: ['axe'] },
  { id: 'raft_dock', name: 'Unfinished Raft', emoji: '🪵', allowedReqs: ['wood', 'rope'] }
];

// === River Crossing: 3.5-Screen Uphill Map Layout ===
// a) Wild Fields (bottom, y ~ 78..96)
export const SOUTH_FORAGE_NODES: readonly MapNode[] = [
  { x: 16, y: 90, zone: 1, id: 'forage_meadow' },
  { x: 60, y: 89, zone: 1, id: 'forage_orchard' },
  { x: 24, y: 81, zone: 1, id: 'forage_coop' }
];

// b) Village Outskirts Market (y ~ 58..76) & c) Hill Path (y ~ 38..54)
export const SOUTH_TRADER_NODES: readonly MapNode[] = [
  { x: 18, y: 62, zone: 1 },
  { x: 47, y: 64, zone: 1 },
  { x: 67, y: 69, zone: 1 },
  { x: 52, y: 74, zone: 1 },
  { x: 35, y: 49, zone: 1 },
  { x: 61, y: 41, zone: 1 }
];

// d) River Crossing Gorge Bridge (y ~ 31)
export const BRIDGE_GATE_NODE: MapNode = {
  x: 50,
  y: 31,
  zone: 1,
  isGatekeeper: true,
  gkIdx: 0,
  unlocksZones: [2]
};

export const NORTH_TREE_NODES: readonly MapNode[] = [
  { x: 22, y: 15, zone: 2, id: 'timber_tree_0' },
  { x: 37, y: 11, zone: 2, id: 'timber_tree_1' },
  { x: 62, y: 11, zone: 2, id: 'timber_tree_2' },
  { x: 85, y: 17, zone: 2, id: 'timber_tree_3' }
];

export const NORTH_TRADER_NODES: readonly MapNode[] = [
  { x: 24, y: 23, zone: 2 },
  { x: 45, y: 22, zone: 2 },
  { x: 63, y: 21, zone: 2 },
  { x: 49, y: 13, zone: 2 },
  { x: 74, y: 14, zone: 2 }
];

export const RAFT_GOAL_NODE: MapNode = {
  x: 81,
  y: 25,
  zone: 2,
  isGoal: true,
  id: 'raft_dock'
};

export const mapNodes: MapNode[] = [
  ...SOUTH_TRADER_NODES,
  BRIDGE_GATE_NODE,
  ...NORTH_TRADER_NODES,
  RAFT_GOAL_NODE
];

// === River Crossing: Scenery ===
export const sceneryNodes: SceneryNode[] = [
  { x: 9, y: 62, e: '🏡', s: 'text-3xl' },
  { x: 74, y: 61, e: '🧺', s: 'text-2xl' },
  { x: 70, y: 92, e: '🌻', s: 'text-2xl' },
  { x: 8, y: 94, e: '🌾', s: 'text-2xl' },
  { x: 42, y: 87, e: '🌼', s: 'text-xl' },
  { x: 21, y: 45, e: '🌲', s: 'text-2xl' },
  { x: 74, y: 47, e: '🪨', s: 'text-2xl' },
  { x: 17, y: 9, e: '🌲', s: 'text-3xl' },
  { x: 48, y: 9, e: '🌲', s: 'text-3xl' },
  { x: 77, y: 9, e: '🌲', s: 'text-3xl' },
  { x: 92, y: 20, e: '🪨', s: 'text-2xl' }
];

// === Solid River, Mountain Cliff & Sea Estuary Geometry ===
const MOUNTAIN_TOP_POLY: readonly Point2D[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 8 },
  { x: 0, y: 8 }
];

const WEST_WATERFALL_AND_RIVER_POLY: readonly Point2D[] = [
  { x: 0, y: 7.5 },
  { x: 14, y: 7.5 },
  { x: 16, y: 27 },
  { x: 44, y: 27.5 },
  { x: 44, y: 34.5 },
  { x: 0, y: 34 }
];

const EAST_RIVER_AND_SEA_POLY: readonly Point2D[] = [
  { x: 56, y: 27.5 },
  { x: 100, y: 27.5 },
  { x: 100, y: 100 },
  { x: 76, y: 100 },
  { x: 76, y: 92 },
  { x: 85, y: 88 },
  { x: 85, y: 34.5 },
  { x: 56, y: 34.5 }
];

const RAW_POLYS: ReadonlyArray<readonly Point2D[]> = [
  MOUNTAIN_TOP_POLY,
  WEST_WATERFALL_AND_RIVER_POLY,
  EAST_RIVER_AND_SEA_POLY
];

export function getRiverObstaclePolygons(screens: number = RIVER_SCREENS): Point2D[][] {
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : RIVER_SCREENS;
  return RAW_POLYS.map(poly => poly.map(p => ({ x: p.x, y: Number((p.y * safeScreens).toFixed(2)) })));
}

export function getRiverObstacleSegments(
  _puzzleEntities: ReadonlyArray<MapNode | unknown> = [],
  unlockedZones: readonly number[] | null | undefined = [1],
  _defeated: readonly string[] = [],
  screens: number = RIVER_SCREENS
): ObstacleSegment[] {
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : RIVER_SCREENS;
  const polys = getRiverObstaclePolygons(safeScreens);
  const segs: ObstacleSegment[] = [];

  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      segs.push({
        a: poly[i],
        b: poly[(i + 1) % poly.length],
        isRock: false,
        blocksSight: false
      });
    }
  }

  // Outer valley boundaries
  const h = 100 * safeScreens;
  const bounds: readonly Point2D[] = [
    { x: 1.5, y: 1.5 },
    { x: 98.5, y: 1.5 },
    { x: 98.5, y: h - 1.5 },
    { x: 1.5, y: h - 1.5 }
  ];
  for (let i = 0; i < bounds.length; i++) {
    segs.push({
      a: bounds[i],
      b: bounds[(i + 1) % bounds.length],
      isRock: false,
      blocksSight: false
    });
  }

  // Bridge Troll barrier: locks Zone 2 until the Bridge Troll is satisfied
  const zone2Unlocked = Array.isArray(unlockedZones) && unlockedZones.includes(2);
  if (!zone2Unlocked) {
    segs.push({
      a: { x: 43, y: Number((29.5 * safeScreens).toFixed(2)) },
      b: { x: 57, y: Number((29.5 * safeScreens).toFixed(2)) },
      isRock: false,
      blocksSight: false
    });
  }

  return segs;
}
