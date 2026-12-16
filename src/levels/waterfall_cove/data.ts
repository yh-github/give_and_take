import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D,
  SceneryNode
} from '../../types/index.ts';

export const WATERFALL_SCREENS = 1.5;
export const WATERFALL_CAMP_POS: Point2D = { x: 71, y: 78 };

export const items: ItemDefinition[] = [
  // Carried from River Crossing
  { id: 'axe', name: 'Axe', emoji: '🪓' },
  // Free Cove Wash-Ups & Pool Catch
  { id: 'driftwood', name: 'Driftwood', emoji: '🪵' },
  { id: 'shell', name: 'Conch Shell', emoji: '🐚' },
  { id: 'berry', name: 'Mist Berries', emoji: '🫐' },
  { id: 'fish', name: 'River Trout', emoji: '🐟' },
  // Cove Goods, Repair Parts & Cave Lantern
  { id: 'glowcap', name: 'Glowcap Shroom', emoji: '🍄' },
  { id: 'resin', name: 'Pine Pitch', emoji: '🫙' },
  { id: 'oar', name: 'Ash Oar', emoji: '🚣' },
  { id: 'rope', name: 'Rope', emoji: '🪢' },
  { id: 'lantern', name: 'Lantern', emoji: '🏮' },
  { id: 'pickaxe', name: 'Pickaxe', emoji: '⛏️' },
  { id: 'gold', name: 'Gold Coin', emoji: '🪙' },
  { id: 'crystal', name: 'Crystal Shard', emoji: '🔮' }
];

export const COVE_FORAGE_NODES: readonly MapNode[] = [
  { x: 60, y: 86, zone: 1, id: 'forage_driftwood' },
  { x: 16, y: 75, zone: 1, id: 'forage_shell' },
  { x: 18, y: 46, zone: 1, id: 'forage_berry' }
];

export const COVE_TRADER_NODES: readonly MapNode[] = [
  { x: 20, y: 61, zone: 1 },
  { x: 20, y: 34, zone: 1 },
  { x: 78, y: 38, zone: 1 },
  { x: 83, y: 58, zone: 1 },
  { x: 45, y: 85, zone: 1 },
  { x: 34, y: 73, zone: 1 }
];

export const WATERFALL_LEDGE_NODE: MapNode = {
  x: 36,
  y: 30,
  zone: 1,
  isGatekeeper: true,
  gkIdx: 0,
  unlocksZones: [2],
  id: 'waterfall_ledge'
};

export const CAVE_DWARF_NODE: MapNode = {
  x: 39,
  y: 20,
  zone: 2,
  id: 'cave_dwarf'
};

export const HIDDEN_CAVERN_NODE: MapNode = {
  x: 59,
  y: 18,
  zone: 2,
  isGoal: true,
  id: 'hidden_cavern'
};

export const RAFT_OUTLET_NODE: MapNode = {
  x: 82,
  y: 85,
  zone: 1,
  id: 'raft_outlet'
};

export const entities: EntityTemplate[] = [
  { id: 'otter', name: 'River Otter', emoji: '🦦', allowedReqs: ['fish', 'shell', 'berry', 'glowcap'] },
  { id: 'turtle', name: 'Mossy Turtle', emoji: '🐢', allowedReqs: ['berry', 'glowcap', 'shell', 'resin'] },
  { id: 'angler', name: 'Cove Angler', emoji: '🎣', allowedReqs: ['fish', 'resin', 'shell', 'gold', 'oar'] },
  { id: 'beaver', name: 'Cliff Beaver', emoji: '🦫', allowedReqs: ['driftwood', 'berry', 'resin', 'shell'] },
  { id: 'miner', name: 'Dwarf Scout', emoji: '👷', allowedReqs: ['gold', 'glowcap', 'resin', 'crystal', 'fish'] },
  { id: 'fairy', name: 'Mist Sprite', emoji: '🧚‍♀️', allowedReqs: ['glowcap', 'shell', 'berry', 'crystal'] },
  { id: 'cave_dwarf', name: 'Cave Dwarf', emoji: '👷', spriteId: 'miner', allowedReqs: ['axe'] },
  { id: 'waterfall_ledge', name: 'Waterfall Curtain', emoji: '🌊', allowedReqs: [] },
  { id: 'hidden_cavern', name: 'Hidden Cavern', emoji: '🕳️', allowedReqs: ['lantern'] },
  { id: 'raft_outlet', name: 'Damaged Raft', emoji: '⛵', allowedReqs: ['driftwood', 'rope'] }
];

export const mapNodes: MapNode[] = [
  ...COVE_TRADER_NODES,
  WATERFALL_LEDGE_NODE,
  CAVE_DWARF_NODE,
  HIDDEN_CAVERN_NODE,
  RAFT_OUTLET_NODE
];

export const sceneryNodes: SceneryNode[] = [
  { x: 10, y: 88, e: '🌿', s: 'text-2xl' },
  { x: 89, y: 45, e: '🌲', s: 'text-3xl' },
  { x: 12, y: 38, e: '🌿', s: 'text-2xl' },
  { x: 90, y: 74, e: '🪨', s: 'text-2xl' }
];

// Cliff sides flanking the hidden waterfall alcove (Zone 2 is x:28..72, y:10..24)
const TOP_CLIFF_LEFT: readonly Point2D[] = [
  { x: 0, y: 0 },
  { x: 28, y: 0 },
  { x: 28, y: 24 },
  { x: 0, y: 24 }
];

const TOP_CLIFF_CROWN: readonly Point2D[] = [
  { x: 28, y: 0 },
  { x: 72, y: 0 },
  { x: 72, y: 10 },
  { x: 28, y: 10 }
];

const TOP_CLIFF_RIGHT: readonly Point2D[] = [
  { x: 72, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 24 },
  { x: 72, y: 24 }
];

// Roaring plunge impact pit directly beneath the falls: funnels Hero smoothly along the side ledge
const PLUNGE_CHURN_POLY: readonly Point2D[] = [
  { x: 43, y: 33 },
  { x: 57, y: 33 },
  { x: 57, y: 41 },
  { x: 43, y: 41 }
];

const RAW_POLYS: ReadonlyArray<readonly Point2D[]> = [
  TOP_CLIFF_LEFT,
  TOP_CLIFF_CROWN,
  TOP_CLIFF_RIGHT,
  PLUNGE_CHURN_POLY
];

export function getWaterfallObstaclePolygons(screens: number = WATERFALL_SCREENS): Point2D[][] {
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : WATERFALL_SCREENS;
  return RAW_POLYS.map((poly) =>
    poly.map((p) => ({ x: p.x, y: Number((p.y * safeScreens).toFixed(2)) }))
  );
}

export function getWaterfallObstacleSegments(
  _puzzleEntities: ReadonlyArray<MapNode | unknown> = [],
  unlockedZones: readonly number[] | null | undefined = [1],
  _defeated: readonly string[] = [],
  screens: number = WATERFALL_SCREENS
): ObstacleSegment[] {
  const safeScreens = typeof screens === 'number' && Number.isFinite(screens) ? screens : WATERFALL_SCREENS;
  const polys = getWaterfallObstaclePolygons(safeScreens);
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

  const h = 100 * safeScreens;
  const bounds: readonly Point2D[] = [
    { x: 2, y: 2 },
    { x: 98, y: 2 },
    { x: 98, y: h - 2 },
    { x: 2, y: h - 2 }
  ];
  for (let i = 0; i < bounds.length; i++) {
    segs.push({
      a: bounds[i],
      b: bounds[(i + 1) % bounds.length],
      isRock: false,
      blocksSight: false
    });
  }

  // Seal Zone 2 behind the falling spray until `waterfall_ledge` is unlocked
  const zone2Unlocked = Array.isArray(unlockedZones) && unlockedZones.includes(2);
  if (!zone2Unlocked) {
    segs.push(
      {
        a: { x: 27.5, y: Number((24 * safeScreens).toFixed(2)) },
        b: { x: 43.5, y: Number((33.5 * safeScreens).toFixed(2)) },
        isRock: false,
        blocksSight: false
      },
      {
        a: { x: 56.5, y: Number((33.5 * safeScreens).toFixed(2)) },
        b: { x: 72.5, y: Number((24 * safeScreens).toFixed(2)) },
        isRock: false,
        blocksSight: false
      }
    );
  }

  return segs;
}
