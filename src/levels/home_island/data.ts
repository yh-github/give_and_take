import type { EntityTemplate, ItemDefinition, MapNode, Point2D } from '../../types/index.ts';
import { SCALE_X, SCALE_Y, SKETCH_BOTTOM, SKETCH_TOP, SKETCH_WIDTH, type SketchPoint } from './island/plan.ts';

/**
 * The puzzle's coordinates are places on the island as they are SEEN, `PUZZLE_UNIT` world units each. At playing
 * distance a phone is about 100 of them wide, as on the other levels.
 */
export const PUZZLE_UNIT = 8;
export const WORLD_WIDTH = (SKETCH_WIDTH * SCALE_X) / PUZZLE_UNIT;
export const WORLD_HEIGHT = ((SKETCH_BOTTOM - SKETCH_TOP) * SCALE_Y) / PUZZLE_UNIT;

const round = (v: number) => Math.round(v * 10) / 10;
/** Where a point of the painting is in the puzzle. */
export const spot = ([x, y]: SketchPoint): Point2D => ({
  x: round((x * SCALE_X) / PUZZLE_UNIT),
  y: round(((y - SKETCH_TOP) * SCALE_Y) / PUZZLE_UNIT)
});

/** In front of the tent on the south cape. */
export const CAMP_POS = spot([508, 2030]);
/** The tent itself (a picture on the map; the camp chest opens there). */
export const TENT_POS = spot([530, 2022]);

export const items: ItemDefinition[] = [
  { id: 'apple', name: 'Apple', emoji: '🍎' },
  { id: 'flower', name: 'Wildflower', emoji: '🌸' },
  { id: 'fish', name: 'Fish', emoji: '🐟' },
  { id: 'mushroom', name: 'Mushroom', emoji: '🍄' },
  { id: 'egg', name: 'Egg', emoji: '🥚' },
  { id: 'bread', name: 'Bread', emoji: '🥖' },
  { id: 'cheese', name: 'Cheese', emoji: '🧀' },
  { id: 'honey', name: 'Wild Honey', emoji: '🍯' },
  { id: 'gold', name: 'Gold Coin', emoji: '🪙' },
  { id: 'lantern', name: 'Lantern', emoji: '🏮' }
];

export const entities: EntityTemplate[] = [
  { id: 'baker', name: 'Baker', emoji: '👨‍🍳', allowedReqs: ['apple', 'egg', 'honey', 'flower'] },
  { id: 'farmer', name: 'Farmer', emoji: '👩‍🌾', allowedReqs: ['flower', 'apple', 'bread'] },
  { id: 'fisherman', name: 'Fisherman', emoji: '🎣', allowedReqs: ['bread', 'cheese', 'apple'] },
  { id: 'carpenter', name: 'Toolmaker', emoji: '🧑‍🔧', allowedReqs: ['fish', 'apple', 'bread', 'cheese', 'egg'] },
  { id: 'troll', name: 'Bridge Troll', emoji: '🧌', allowedReqs: ['cheese', 'fish', 'bread', 'honey', 'egg'] },
  { id: 'wizard', name: 'Hermit Wizard', emoji: '🧙‍♂️', allowedReqs: ['flower', 'mushroom', 'honey', 'gold'] },
  { id: 'knight', name: 'Wandering Knight', emoji: '🤺', allowedReqs: ['apple', 'bread', 'cheese', 'egg'] },
  { id: 'nomad', name: 'Nomad', emoji: '👳‍♂️', allowedReqs: ['honey', 'cheese', 'bread', 'mushroom'] },
  { id: 'miner', name: 'Dwarf Miner', emoji: '👷', allowedReqs: ['lantern', 'gold', 'bread', 'cheese'] }
];

/** Zone 1 is everything the hero can walk to from the tent, zone 2 the troll's side of the river. */
export const PEOPLE = {
  baker: { zone: 1, at: [668, 1806] },
  farmer: { zone: 1, at: [1130, 1550] },
  fisherman: { zone: 1, at: [952, 1766] },
  carpenter: { zone: 1, at: [520, 1580] },
  troll: { zone: 1, at: [702, 1426] },
  knight: { zone: 2, at: [646, 1392] },
  nomad: { zone: 2, at: [770, 1357] },
  wizard: { zone: 2, at: [800, 1352] },
  miner: { zone: 2, at: [700, 1364] }
} as const satisfies Record<string, { zone: 1 | 2; at: SketchPoint }>;

export type ForageKind = 'apple' | 'flower' | 'fish' | 'mushroom';

/** How many can be picked at a place, and how long one takes to grow back. */
export const FORAGE_STOCK: Record<ForageKind, { stock: number; regrowMs: number }> = {
  apple: { stock: 4, regrowMs: 60_000 },
  flower: { stock: 3, regrowMs: 45_000 },
  fish: { stock: 2, regrowMs: 15_000 },
  mushroom: { stock: 2, regrowMs: 45_000 }
};

/** Free things to gather. The first of a kind is the one nearest the tent. */
export const FORAGE: readonly { kind: ForageKind; zone: 1 | 2; at: SketchPoint }[] = [
  { kind: 'apple', zone: 1, at: [462, 1946] },
  { kind: 'apple', zone: 1, at: [452, 1602] },
  { kind: 'apple', zone: 1, at: [1080, 1545] },
  { kind: 'apple', zone: 1, at: [1070, 1600] },
  { kind: 'apple', zone: 1, at: [1190, 1590] },
  { kind: 'apple', zone: 1, at: [800, 1520] },
  { kind: 'flower', zone: 1, at: [464, 1862] },
  { kind: 'flower', zone: 1, at: [560, 1640] },
  { kind: 'flower', zone: 1, at: [960, 1690] },
  { kind: 'flower', zone: 1, at: [1150, 1420] },
  { kind: 'fish', zone: 1, at: [930, 1770] },
  { kind: 'fish', zone: 1, at: [628, 1600] },
  { kind: 'mushroom', zone: 2, at: [650, 1412] },
  { kind: 'mushroom', zone: 2, at: [748, 1360] }
];

export const mapNodes: MapNode[] = [
  ...Object.entries(PEOPLE).map(([id, { zone, at }]) => ({
    id, zone, ...spot(at), ...(id === 'troll' ? { isGatekeeper: true } : {}), ...(id === 'miner' ? { isGoal: true } : {})
  })),
  ...FORAGE.map(({ kind, zone, at }, i) => ({ id: `forage_${kind}_${i}`, zone, ...spot(at), isPreset: true }))
];
