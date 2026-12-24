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
  // Growing wild
  { id: 'apple', name: 'Apple', emoji: '🍎' },
  { id: 'flower', name: 'Wildflower', emoji: '🌸' },
  { id: 'fish', name: 'Fish', emoji: '🐟' },
  { id: 'mushroom', name: 'Mushroom', emoji: '🍄' },
  // Made and traded
  { id: 'egg', name: 'Egg', emoji: '🥚' },
  { id: 'milk', name: 'Milk', emoji: '🥛' },
  { id: 'bread', name: 'Bread', emoji: '🥖' },
  { id: 'cheese', name: 'Cheese', emoji: '🧀' },
  { id: 'pie', name: 'Pie', emoji: '🥧' },
  { id: 'honey', name: 'Wild Honey', emoji: '🍯' },
  { id: 'meat', name: 'Meat', emoji: '🍖' },
  { id: 'bone', name: 'Bone', emoji: '🦴' },
  { id: 'wool', name: 'Wool', emoji: '🧶' },
  { id: 'hat', name: 'Hat', emoji: '🎩' },
  { id: 'flute', name: 'Flute', emoji: '🪈' },
  { id: 'gold', name: 'Gold Coin', emoji: '🪙' },
  { id: 'lantern', name: 'Lantern', emoji: '🏮' },
  // For the raft
  { id: 'axe', name: 'Axe', emoji: '🪓' },
  { id: 'rope', name: 'Rope', emoji: '🪢' },
  { id: 'wood', name: 'Timber', emoji: '🪵' }
];

export interface Islander {
  name: string;
  emoji: string;
  /** Zone 1 is everything the hero can walk to from the tent, zone 2 the troll's side of the river. */
  zone: 1 | 2;
  at: SketchPoint;
  /** What this person may ask for. */
  wants: readonly string[];
  /** What this person has to offer. Homes and wares never change, so the map can be learnt. */
  gives: readonly string[];
}

/** Those who trade goods for goods. */
export const TRADERS = {
  baker: { name: 'Baker', emoji: '👨‍🍳', zone: 1, at: [668, 1806], wants: ['apple', 'egg', 'milk', 'honey', 'cheese', 'gold'], gives: ['bread', 'pie'] },
  farmer: { name: 'Farmer', emoji: '👩‍🌾', zone: 1, at: [1130, 1550], wants: ['flower', 'apple', 'bread', 'pie', 'hat', 'gold', 'wool'], gives: ['egg', 'milk', 'cheese'] },
  woodcutter: { name: 'Woodcutter', emoji: '🧔', zone: 1, at: [446, 1476], wants: ['bread', 'cheese', 'fish', 'apple', 'meat', 'pie', 'honey', 'milk'], gives: ['honey', 'bone', 'flute'] },
  fairy: { name: 'Tree Fey', emoji: '🧚‍♀️', zone: 1, at: [590, 1920], wants: ['flower', 'honey', 'flute', 'apple', 'milk', 'wool'], gives: ['honey', 'gold', 'flute'] },
  granny: { name: 'Granny', emoji: '👵', zone: 1, at: [738, 1900], wants: ['wool', 'egg', 'apple', 'flower', 'fish', 'milk', 'gold'], gives: ['pie', 'wool', 'hat'] },
  captain: { name: 'Captain', emoji: '👨‍✈️', zone: 1, at: [1062, 1870], wants: ['fish', 'flute', 'bread', 'pie', 'meat', 'hat', 'bone'], gives: ['gold', 'hat', 'meat'] },
  minstrel: { name: 'Minstrel', emoji: '🧑‍🎤', zone: 1, at: [398, 1700], wants: ['hat', 'flower', 'bread', 'egg', 'cheese', 'apple', 'bone'], gives: ['flute', 'gold', 'hat'] },
  goat: { name: 'Goat', emoji: '🐐', zone: 1, at: [1200, 1440], wants: ['apple', 'flower', 'hat', 'bread', 'pie', 'wool'], gives: ['milk', 'wool', 'cheese'] },
  bear: { name: 'Bear', emoji: '🐻', zone: 2, at: [626, 1404], wants: ['fish', 'honey', 'apple', 'meat', 'pie', 'cheese', 'milk', 'egg', 'bread'], gives: ['meat', 'wool', 'honey', 'bone'] },
  knight: { name: 'Wandering Knight', emoji: '🤺', zone: 2, at: [660, 1384], wants: ['apple', 'bread', 'cheese', 'egg', 'meat', 'pie', 'gold', 'bone'], gives: ['gold', 'hat', 'lantern'] },
  nomad: { name: 'Nomad', emoji: '👳‍♂️', zone: 2, at: [770, 1357], wants: ['flute', 'gold', 'cheese', 'honey', 'hat', 'wool', 'milk', 'flower'], gives: ['cheese', 'wool', 'gold', 'lantern'] },
  wizard: { name: 'Hermit Wizard', emoji: '🧙‍♂️', zone: 2, at: [800, 1352], wants: ['flute', 'flower', 'mushroom', 'honey', 'gold', 'hat', 'bone', 'wool', 'meat'], gives: ['lantern', 'flute', 'gold'] }
} as const satisfies Record<string, Islander>;

/** Hounds dig up things, and bury them again when somebody comes near. */
export const HOUND = {
  name: 'Hound', emoji: '🐕', wants: ['bone', 'meat', 'fish', 'cheese', 'bread', 'egg', 'pie'], gives: ['bone', 'wool', 'hat', 'gold'],
  at: [[1104, 1740], [566, 1660], [770, 1535]]
} as const satisfies Pick<Islander, 'name' | 'emoji' | 'wants' | 'gives'> & { at: readonly SketchPoint[] };

/** Those with a part of their own in the level. */
export const TROLL = { name: 'Bridge Troll', emoji: '🧌', zone: 1, at: [702, 1426], wants: ['cheese', 'pie', 'meat', 'bread', 'honey', 'gold', 'milk', 'wool', 'hat'] } as const;
export const MINER = { name: 'Dwarf Miner', emoji: '👷', zone: 2, at: [700, 1364], wants: ['gold', 'meat', 'pie', 'cheese', 'bread', 'hat', 'honey', 'bone', 'wool', 'flute', 'milk'] } as const;
/** The lumberjacks have axes, the fishermen have rope. */
export const TOOLMAKER = { name: 'Toolmaker', emoji: '🧑‍🔧', zone: 1, at: [520, 1580], gives: 'axe' } as const;
export const FISHERMAN = { name: 'Fisherman', emoji: '🎣', zone: 1, at: [952, 1766], gives: 'rope' } as const;

/** Where the raft is built, high above the falls, and the cold trees around it. Four logs and a rope make a raft. */
export const RAFT = { at: [844, 1083] as SketchPoint, needs: ['wood', 'wood', 'wood', 'wood', 'rope'] } as const;
export const TIMBER: readonly SketchPoint[] = [[838, 1060], [870, 1050], [902, 1056], [918, 1078], [905, 1106], [886, 1118]];

/** The way into the deep caves behind the falling water. Nothing marks it; whoever comes with a light can go in. */
export const HOLLOW = { at: [872, 1280] as SketchPoint, needs: ['lantern'] } as const;

export const entities: EntityTemplate[] = [
  ...Object.entries(TRADERS).map(([id, { name, emoji, wants }]) => ({ id, name, emoji, allowedReqs: [...wants] })),
  { id: 'dog', name: HOUND.name, emoji: HOUND.emoji, allowedReqs: [...HOUND.wants] },
  { id: 'troll', name: TROLL.name, emoji: TROLL.emoji, allowedReqs: [...TROLL.wants] },
  { id: 'miner', name: MINER.name, emoji: MINER.emoji, allowedReqs: ['lantern', ...MINER.wants] },
  { id: 'carpenter', name: TOOLMAKER.name, emoji: TOOLMAKER.emoji, allowedReqs: [...TROLL.wants] },
  { id: 'fisherman', name: FISHERMAN.name, emoji: FISHERMAN.emoji, allowedReqs: ['apple', 'flower'] },
  { id: 'timber_tree', name: 'Timber Pine', emoji: '🌲', allowedReqs: ['axe'] },
  { id: 'raft_dock', name: 'Unfinished Raft', emoji: '🪵', allowedReqs: ['wood', 'rope'] },
  { id: 'hollow', name: 'Behind the Falls', emoji: '', allowedReqs: ['lantern'] }
];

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
  { kind: 'flower', zone: 1, at: [1120, 1400] },
  { kind: 'fish', zone: 1, at: [930, 1770] },
  { kind: 'fish', zone: 1, at: [628, 1600] },
  { kind: 'mushroom', zone: 2, at: [650, 1412] },
  { kind: 'mushroom', zone: 2, at: [748, 1360] }
];

/** Every spot somebody or something may stand on. */
export const mapNodes: MapNode[] = [
  ...Object.entries(TRADERS).map(([id, { zone, at }]) => ({ id, zone, ...spot(at) })),
  ...HOUND.at.map((at, i) => ({ id: `dog_${i}`, zone: 1, ...spot(at) })),
  { id: 'troll', zone: 1, ...spot(TROLL.at), isGatekeeper: true },
  { id: 'miner', zone: 2, ...spot(MINER.at), isGoal: true },
  { id: 'carpenter', zone: 1, ...spot(TOOLMAKER.at) },
  { id: 'fisherman', zone: 1, ...spot(FISHERMAN.at) },
  ...TIMBER.map((at, i) => ({ id: `timber_tree_${i}`, zone: 1, ...spot(at) })),
  { id: 'raft_dock', zone: 1, ...spot(RAFT.at) },
  { id: 'hollow', zone: 2, ...spot(HOLLOW.at) },
  ...FORAGE.map(({ kind, zone, at }, i) => ({ id: `forage_${kind}_${i}`, zone, ...spot(at), isPreset: true }))
];
