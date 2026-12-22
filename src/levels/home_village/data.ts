import type {
  EntityTemplate,
  HomeVillageLayout,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D,
  ProceduralGeometry,
  SceneryNode
} from '../../types/index.ts';

export const RIVER_SCREENS = 4.0;
export const RIVER_CAMP_POS: Point2D = { x: 22, y: 69 };

// === Home Village: Curated Grounded Items ===
export const items: ItemDefinition[] = [
  // Free Natural Foraging & River Catch
  { id: 'flower', name: 'Wildflower', emoji: '🌸' },
  { id: 'apple', name: 'Apple', emoji: '🍎' },
  { id: 'fish', name: 'Fish', emoji: '🐟' },
  { id: 'mushroom', name: 'Mushroom', emoji: '🍄' },
  // Village Foods & Farm Goods (Guarded / Traded — Egg is never free on ground!)
  { id: 'egg', name: 'Egg', emoji: '🥚' },
  { id: 'bread', name: 'Bread', emoji: '🥖' },
  { id: 'cheese', name: 'Cheese', emoji: '🧀' },
  { id: 'honey', name: 'Wild Honey', emoji: '🍯' },
  { id: 'bone', name: 'Bone', emoji: '🦴' },
  { id: 'meat', name: 'Meat', emoji: '🍖' },
  // Travel Gear, Woods & Curios (Map excluded until usable)
  { id: 'rope', name: 'Rope', emoji: '🪢' },
  { id: 'gold', name: 'Gold Coin', emoji: '🪙' },
  { id: 'flute', name: 'Flute', emoji: '🪈' },
  { id: 'hat', name: 'Hat', emoji: '🎩' },
  { id: 'axe', name: 'Axe', emoji: '🪓' },
  { id: 'wood', name: 'Timber', emoji: '🪵' }
];

export const SOUTH_FORAGE_ITEM_IDS = ['apple', 'flower'] as const;
export const NORTH_FORAGE_ITEM_IDS = ['mushroom'] as const;

export const SOUTH_TRADER_IDS = [
  'baker',
  'farmer',
  'fisherman',
  'carpenter'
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

// === Home Village: Curated Entity Templates ===
export const entities: EntityTemplate[] = [
  // South Bank — Painted Village Folk & Hound
  { id: 'baker', name: 'Baker', emoji: '👨‍🍳', allowedReqs: ['apple', 'honey', 'egg', 'flower', 'gold', 'cheese'] },
  { id: 'farmer', name: 'Farmer', emoji: '👩‍🌾', allowedReqs: ['flower', 'apple', 'bread', 'gold', 'cheese', 'hat'] },
  { id: 'fisherman', name: 'Pier Fisherman', emoji: '🎣', allowedReqs: ['bread', 'cheese', 'gold', 'apple', 'fish', 'meat', 'hat'] },
  { id: 'carpenter', name: 'Village Toolmaker', emoji: '🧑‍🔧', allowedReqs: ['gold', 'wood', 'bread', 'cheese', 'flute', 'egg', 'meat'] },
  { id: 'dog', name: 'Hound', emoji: '🐕', allowedReqs: ['bone', 'fish', 'bread', 'cheese', 'egg', 'meat'] },

  // Central Gorge Crossing
  { id: 'troll', name: 'Bridge Troll', emoji: '🧌', allowedReqs: ['bread', 'fish', 'cheese', 'honey', 'gold', 'bone', 'flute', 'egg', 'meat'] },

  // North Bank — Wild Woods & Travelers
  { id: 'woodcutter', name: 'Woodcutter', emoji: '🧔', allowedReqs: ['bread', 'apple', 'cheese', 'fish', 'honey', 'mushroom', 'meat'] },
  { id: 'nomad', name: 'Nomad', emoji: '👳‍♂️', allowedReqs: ['flute', 'gold', 'cheese', 'honey', 'bread', 'mushroom', 'hat'] },
  { id: 'bear', name: 'Bear', emoji: '🐻', allowedReqs: ['fish', 'honey', 'apple', 'mushroom', 'egg', 'meat'] },
  { id: 'miner', name: 'Dwarf Prospector', emoji: '👷', allowedReqs: ['bread', 'gold', 'cheese', 'honey', 'mushroom'] },
  { id: 'fairy', name: 'Forest Fairy', emoji: '🧚‍♀️', allowedReqs: ['flower', 'honey', 'flute', 'apple', 'mushroom'] },
  { id: 'knight', name: 'Wandering Knight', emoji: '🤺', allowedReqs: ['bread', 'cheese', 'gold', 'apple', 'egg', 'meat'] },
  { id: 'wizard', name: 'Hermit Wizard', emoji: '🧙‍♂️', allowedReqs: ['flute', 'honey', 'flower', 'gold', 'mushroom', 'hat'] },

  // North Bank — Timber Chop & Downstream Raft Goal
  { id: 'timber_tree', name: 'Timber Pine', emoji: '🌲', allowedReqs: ['axe'] },
  { id: 'raft_dock', name: 'Unfinished Raft', emoji: '🪵', allowedReqs: ['wood', 'rope'] }
];

function toNormY(screenY: number, totalScreens: number): number {
  return Number(((screenY / totalScreens) * 100).toFixed(2));
}

/**
 * Computes difficulty-scaled dimensions for Home Village.
 * Harder settings expand Zone 2 into a deeper multi-screen North Forest with far more trees,
 * plus roomier South Market and Wild Fields tiers.
 */
export function buildHomeVillageLayout(targetSteps: number = 10): HomeVillageLayout {
  const tier = targetSteps <= 8 ? 'easy' : targetSteps <= 10 ? 'normal' : targetSteps <= 12 ? 'hard' : 'expert';
  const spec = {
    easy:   { northScreens: 1.00, southScreens: 2.50, treeCount: 8,  northTraderCount: 5,  southTraderCount: 4 },
    normal: { northScreens: 1.35, southScreens: 2.65, treeCount: 10, northTraderCount: 7,  southTraderCount: 5 },
    hard:   { northScreens: 1.75, southScreens: 2.85, treeCount: 13, northTraderCount: 9,  southTraderCount: 5 },
    expert: { northScreens: 2.20, southScreens: 3.00, treeCount: 16, northTraderCount: 10, southTraderCount: 6 }
  }[tier];

  const screens = Number((spec.northScreens + spec.southScreens).toFixed(2));
  const riverCenterS = spec.northScreens;
  const bridgeS = riverCenterS + 0.04;
  const zoneSplitS = riverCenterS - 0.05;
  const dockS = riverCenterS - 0.24;
  const southStartS = riverCenterS + 0.22;
  const southSpan = screens - southStartS;
  const marketStartS = southStartS + southSpan * 0.28;
  const fieldsStartS = southStartS + southSpan * 0.68;
  const campS = marketStartS + (fieldsStartS - marketStartS) * 0.56;

  return {
    screens,
    northScreens: spec.northScreens,
    southScreens: spec.southScreens,
    riverCenterS,
    bridgeS,
    zoneSplitS,
    zoneSplitY: toNormY(zoneSplitS, screens),
    dockS,
    dockX: 80,
    campY: toNormY(campS, screens),
    southStartS,
    marketStartS,
    fieldsStartS,
    treeCount: spec.treeCount,
    northTraderCount: spec.northTraderCount,
    southTraderCount: spec.southTraderCount
  };
}

export const DEFAULT_HOME_VILLAGE_LAYOUT: HomeVillageLayout = buildHomeVillageLayout(10);

export interface HomeVillageNodeSet {
  layout: HomeVillageLayout;
  campPos: Point2D;
  southForageNodes: MapNode[];
  northForageNodes: MapNode[];
  southTraderNodes: MapNode[];
  northTraderNodes: MapNode[];
  bridgeGateNode: MapNode;
  northTreeNodes: MapNode[];
  raftGoalNode: MapNode;
  sceneryNodes: SceneryNode[];
}

export function buildHomeVillageNodes(layout: HomeVillageLayout = DEFAULT_HOME_VILLAGE_LAYOUT): HomeVillageNodeSet {
  const { screens, northScreens, riverCenterS, bridgeS, dockS, dockX, southStartS, marketStartS, fieldsStartS } = layout;
  const southEndS = screens - 0.14;
  const hillSpan = marketStartS - southStartS;
  const marketSpan = fieldsStartS - marketStartS;
  const fieldSpan = southEndS - fieldsStartS;

  const campS = marketStartS + marketSpan * 0.56;
  const campPos: Point2D = { x: 22, y: toNormY(campS, screens) };

  // a) Orchard & Wild Fields (bottom)
  const southForageNodes: MapNode[] = [
    { x: 63, y: toNormY(fieldsStartS + fieldSpan * 0.52, screens), zone: 1, id: 'forage_apple' },
    { x: 24, y: toNormY(fieldsStartS + fieldSpan * 0.62, screens), zone: 1, id: 'forage_flower' }
  ];

  // b) Market Plaza + c) Hill Path trader slots (well separated from Cottage & River)
  const southCandidateSlots: Array<{ x: number; s: number }> = [
    { x: 46, s: marketStartS + marketSpan * 0.25 },
    { x: 69, s: marketStartS + marketSpan * 0.42 },
    { x: 52, s: marketStartS + marketSpan * 0.72 },
    { x: 34, s: southStartS + hillSpan * 0.52 },
    { x: 62, s: southStartS + hillSpan * 0.30 },
    { x: 18, s: marketStartS + marketSpan * 0.22 },
    { x: 48, s: southStartS + hillSpan * 0.85 },
    { x: 24, s: southStartS + hillSpan * 0.16 }
  ];
  const southTraderNodes: MapNode[] = southCandidateSlots
    .slice(0, layout.southTraderCount)
    .map(p => ({ x: p.x, y: toNormY(p.s, screens), zone: 1 }));

  // d) Troll Bridge Gatekeeper
  const bridgeGateNode: MapNode = {
    x: 50,
    y: toNormY(bridgeS, screens),
    zone: 1,
    isGatekeeper: true,
    gkIdx: 0,
    unlocksZones: [2]
  };

  // Zone 2 — North Forest (grows from 1.0 to 2.2 screens tall with difficulty)
  const forestTopS = 0.34;
  const forestBottomS = Math.max(forestTopS + 0.45, riverCenterS - 0.26);
  const forestSpan = forestBottomS - forestTopS;

  const northForageNodes: MapNode[] = [
    {
      x: 24,
      y: toNormY(forestTopS + forestSpan * 0.56, screens),
      zone: 2,
      id: 'forage_mushroom'
    }
  ];

  const northTraderAnchorRatios: Array<{ x: number; r: number }> = [
    { x: 34, r: 0.84 },
    { x: 60, r: 0.80 },
    { x: 47, r: 0.58 },
    { x: 71, r: 0.52 },
    { x: 28, r: 0.28 },
    { x: 54, r: 0.30 },
    { x: 72, r: 0.22 },
    { x: 39, r: 0.10 },
    { x: 64, r: 0.08 },
    { x: 46, r: 0.72 }
  ];
  const northTraderNodes: MapNode[] = northTraderAnchorRatios
    .slice(0, layout.northTraderCount)
    .map(p => ({
      x: p.x,
      y: toNormY(forestTopS + forestSpan * p.r, screens),
      zone: 2
    }));

  // Deep forest of choppable Timber Pines (spaced cleanly across clearings & fringes)
  const treeAnchorRatios: Array<{ x: number; r: number }> = [
    { x: 21, r: 0.88 },
    { x: 22, r: 0.42 },
    { x: 41, r: 0.36 },
    { x: 76, r: 0.36 },
    { x: 62, r: 0.66 },
    { x: 48, r: 0.18 },
    { x: 24, r: 0.06 },
    { x: 74, r: 0.06 },
    { x: 35, r: 0.62 },
    { x: 58, r: 0.42 },
    { x: 22, r: 0.18 },
    { x: 64, r: 0.16 },
    { x: 50, r: 0.03 },
    { x: 33, r: 0.46 },
    { x: 77, r: 0.62 },
    { x: 21, r: 0.70 }
  ];
  // Easy's forest is less than half as tall, which squeezes two of the trees against their neighbors: move them sideways.
  if (layout.northScreens <= 1) {
    treeAnchorRatios[1].x = 17;
    treeAnchorRatios[4].x = 65.5;
  }
  const northTreeNodes: MapNode[] = treeAnchorRatios
    .slice(0, layout.treeCount)
    .map((p, idx) => ({
      x: p.x,
      y: toNormY(forestTopS + forestSpan * p.r, screens),
      zone: 2,
      id: `timber_tree_${idx}`
    }));

  const raftGoalNode: MapNode = {
    x: dockX,
    y: toNormY(dockS, screens),
    zone: 2,
    isGoal: true,
    id: 'raft_dock'
  };

  // Modular painted scenery props + directional signposts + ambient farm critters
  const sceneryNodes: SceneryNode[] = [
    // Market Plaza Stalls & Farm Carts
    {
      x: 38,
      y: toNormY(marketStartS + marketSpan * 0.06, screens),
      z: 22,
      e: '🎪',
      s: 'text-3xl',
      spriteSrc: './sprites/market_stall_red.png',
      sizeClass: 'w-20 h-20 sm:w-24 sm:h-24',
      label: 'Market Stall'
    },
    {
      x: 68,
      y: toNormY(marketStartS + marketSpan * 0.16, screens),
      z: 22,
      e: '🛒',
      s: 'text-3xl',
      spriteSrc: './sprites/market_cart_blue.png',
      sizeClass: 'w-20 h-20 sm:w-24 sm:h-24',
      label: 'Market Cart'
    },
    {
      x: 13,
      y: toNormY(marketStartS + marketSpan * 0.80, screens),
      z: 22,
      e: '🛻',
      s: 'text-3xl',
      spriteSrc: './sprites/farm_wagon.png',
      sizeClass: 'w-20 h-16 sm:w-24 sm:h-20',
      label: 'Farm Wagon'
    },
    // Wordless Wooden Signposts guiding new players Down (Wild Fields/Orchard) & Up (Bridge Crossing)
    {
      x: 34,
      y: toNormY(marketStartS + marketSpan * 0.78, screens),
      z: 24,
      e: '🪧',
      s: 'text-2xl',
      signKind: 'fields',
      label: 'Orchard & Wild Fields Downhill'
    },
    {
      x: 39,
      y: toNormY(marketStartS - hillSpan * 0.05, screens),
      z: 24,
      e: '🪧',
      s: 'text-2xl',
      signKind: 'bridge',
      label: 'River Bridge Uphill'
    },
    // Passive ambient farm animals (smaller scenery critters near farms/creek)
    {
      x: 47,
      y: toNormY(fieldsStartS + fieldSpan * 0.34, screens),
      z: 24,
      e: '🐓',
      s: 'text-xl opacity-90'
    },
    {
      x: 74,
      y: toNormY(fieldsStartS + fieldSpan * 0.44, screens),
      z: 24,
      e: '🪿',
      s: 'text-xl opacity-90'
    },
    {
      x: 15,
      y: toNormY(fieldsStartS + fieldSpan * 0.84, screens),
      z: 24,
      e: '🌼',
      s: 'text-xl'
    },
    // Mountain ridge & hillside pine ambiance
    {
      x: 18,
      y: toNormY(southStartS + hillSpan * 0.42, screens),
      z: 22,
      e: '🌲',
      s: 'text-2xl'
    },
    {
      x: 75,
      y: toNormY(southStartS + hillSpan * 0.62, screens),
      z: 22,
      e: '🪨',
      s: 'text-2xl'
    },
    {
      x: 17,
      y: toNormY(0.24, screens),
      z: 22,
      e: '🌲',
      s: 'text-3xl'
    },
    {
      x: 49,
      y: toNormY(0.23, screens),
      z: 22,
      e: '🌲',
      s: 'text-3xl'
    },
    {
      x: 79,
      y: toNormY(0.24, screens),
      z: 22,
      e: '🌲',
      s: 'text-3xl'
    }
  ];

  // Add extra woodland canopy silhouettes on taller Normal/Hard/Expert forests
  if (northScreens >= 1.3) {
    sceneryNodes.push(
      { x: 89, y: toNormY(forestTopS + forestSpan * 0.42, screens), z: 22, e: '🌲', s: 'text-3xl' },
      { x: 91, y: toNormY(forestTopS + forestSpan * 0.72, screens), z: 22, e: '🪨', s: 'text-2xl' }
    );
  }
  if (northScreens >= 1.7) {
    sceneryNodes.push(
      { x: 11, y: toNormY(forestTopS + forestSpan * 0.30, screens), z: 22, e: '🌲', s: 'text-3xl' },
      { x: 12, y: toNormY(forestTopS + forestSpan * 0.68, screens), z: 22, e: '🌲', s: 'text-3xl' }
    );
  }

  return {
    layout,
    campPos,
    southForageNodes,
    northForageNodes,
    southTraderNodes,
    northTraderNodes,
    bridgeGateNode,
    northTreeNodes,
    raftGoalNode,
    sceneryNodes
  };
}

const DEFAULT_NODES = buildHomeVillageNodes(DEFAULT_HOME_VILLAGE_LAYOUT);

export const SOUTH_FORAGE_NODES: readonly MapNode[] = DEFAULT_NODES.southForageNodes;
export const SOUTH_TRADER_NODES: readonly MapNode[] = DEFAULT_NODES.southTraderNodes;
export const BRIDGE_GATE_NODE: MapNode = DEFAULT_NODES.bridgeGateNode;
export const NORTH_TREE_NODES: readonly MapNode[] = DEFAULT_NODES.northTreeNodes;
export const NORTH_TRADER_NODES: readonly MapNode[] = DEFAULT_NODES.northTraderNodes;
export const RAFT_GOAL_NODE: MapNode = DEFAULT_NODES.raftGoalNode;

export const mapNodes: MapNode[] = [
  ...SOUTH_TRADER_NODES,
  BRIDGE_GATE_NODE,
  ...NORTH_TRADER_NODES,
  RAFT_GOAL_NODE
];

export const sceneryNodes: SceneryNode[] = DEFAULT_NODES.sceneryNodes;

// === Solid Curved River, Mountain Cliff & Sea Estuary Geometry ===
function resolveLayoutFromArgs(
  screens: number = RIVER_SCREENS,
  geometry?: ProceduralGeometry | null
): HomeVillageLayout {
  if (geometry?.homeVillageLayout) return geometry.homeVillageLayout;
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : RIVER_SCREENS;
  if (Math.abs(safeScreens - 3.5) < 0.15) return buildHomeVillageLayout(8);
  if (Math.abs(safeScreens - 4.6) < 0.15) return buildHomeVillageLayout(12);
  if (Math.abs(safeScreens - 5.2) < 0.15) return buildHomeVillageLayout(14);
  return DEFAULT_HOME_VILLAGE_LAYOUT;
}

export function getRiverObstaclePolygons(
  screens: number = RIVER_SCREENS,
  geometry?: ProceduralGeometry | null
): Point2D[][] {
  const layout = resolveLayoutFromArgs(screens, geometry);
  const s = layout.screens;
  const rTopS = layout.riverCenterS - 0.14;
  const rBotS = layout.riverCenterS + 0.15;
  const curveMidS = layout.riverCenterS - 0.10;
  const nCurveTop = Math.max(0.26, layout.northScreens * 0.42);

  const rawScreenPolys: Point2D[][] = [
    // Upper mountain ridge
    [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 0.25 },
      { x: 0, y: 0.25 }
    ],
    // West waterfall plunge curving southeast into West Gorge under bridge
    [
      { x: 0, y: 0.24 },
      { x: 14, y: 0.24 },
      { x: 15, y: nCurveTop },
      { x: 18, y: rTopS - 0.14 },
      { x: 43, y: rTopS },
      { x: 43, y: rBotS },
      { x: 0, y: rBotS - 0.02 }
    ],
    // East Gorge curving east to Raft Estuary & wide Sea Mouth
    [
      { x: 57, y: curveMidS },
      { x: 100, y: rTopS - 0.03 },
      { x: 100, y: s },
      { x: 76, y: s },
      { x: 76, y: s - 0.26 },
      { x: 85, y: s - 0.44 },
      { x: 85, y: rBotS },
      { x: 57, y: rBotS }
    ]
  ];

  return rawScreenPolys.map(poly =>
    poly.map(p => ({ x: p.x, y: Number((p.y * 100).toFixed(2)) }))
  );
}

export function getRiverObstacleSegments(
  _puzzleEntities: ReadonlyArray<MapNode | unknown> = [],
  unlockedZones: readonly number[] | null | undefined = [1],
  _defeated: readonly string[] = [],
  screens: number = RIVER_SCREENS,
  geometry?: ProceduralGeometry | null
): ObstacleSegment[] {
  const layout = resolveLayoutFromArgs(screens, geometry);
  const polys = getRiverObstaclePolygons(layout.screens, { ...geometry, homeVillageLayout: layout });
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
  const h = Number((100 * layout.screens).toFixed(2));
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
    const barrierY = Number((layout.zoneSplitS * 100).toFixed(2));
    segs.push({
      a: { x: 42, y: barrierY },
      b: { x: 58, y: barrierY },
      isRock: false,
      blocksSight: false
    });
  }

  return segs;
}
