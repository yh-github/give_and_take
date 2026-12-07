import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  SceneryNode
} from '../../types/index.ts';

// === Home Island: Items ===
export const items: ItemDefinition[] = [
  { id: 'coconut', name: 'Coconut', emoji: '🥥' },
  { id: 'mango', name: 'Mango', emoji: '🥭' },
  { id: 'shell', name: 'Shell', emoji: '🐚' },
  { id: 'fish', name: 'Fish', emoji: '🐟' },
  { id: 'bamboo', name: 'Bamboo', emoji: '🎋' },
  { id: 'flower', name: 'Flower', emoji: '🌺' },
  { id: 'honey', name: 'Wild Honey', emoji: '🍯' },
  { id: 'pearl', name: 'Pearl', emoji: '🦪' },
  { id: 'driftwood', name: 'Driftwood', emoji: '🪵' },
  { id: 'palm_rope', name: 'Palm Rope', emoji: '🪢' },
  { id: 'sail_cloth', name: 'Sail Cloth', emoji: '⛵' }
];

export const ISLAND_GOOD_IDS = [
  'coconut',
  'mango',
  'shell',
  'fish',
  'bamboo',
  'flower',
  'honey',
  'pearl'
] as const;

export const RAFT_PART_IDS = ['driftwood', 'palm_rope', 'sail_cloth'] as const;

// === Home Island: Entity Templates ===
export const entities: EntityTemplate[] = [
  { id: 'carpenter', name: 'Island Carpenter', emoji: '🧑‍🔧', allowedReqs: ['coconut', 'mango', 'bamboo', 'honey', 'shell'] },
  { id: 'weaver', name: 'Sail Weaver', emoji: '🧵', allowedReqs: ['flower', 'shell', 'honey', 'pearl', 'mango'] },
  { id: 'fisherman', name: 'Pier Fisherman', emoji: '🎣', allowedReqs: ['coconut', 'fish', 'shell', 'bamboo', 'flower'] },
  { id: 'elder', name: 'Village Elder', emoji: '👵', allowedReqs: ['honey', 'flower', 'pearl', 'mango', 'coconut'] },
  { id: 'bard', name: 'Beach Bard', emoji: '🪕', allowedReqs: ['shell', 'fish', 'flower', 'coconut', 'honey'] },
  { id: 'monkey', name: 'Coconut Monkey', emoji: '🐒', allowedReqs: ['mango', 'coconut', 'bamboo', 'flower', 'honey'] },
  { id: 'parrot', name: 'Island Parrot', emoji: '🦜', allowedReqs: ['mango', 'flower', 'coconut', 'shell', 'fish'] },
  { id: 'crab', name: 'Hermit Crab', emoji: '🦀', allowedReqs: ['shell', 'fish', 'coconut', 'pearl', 'mango'] }
];

// === Home Island: Map Layout ===
export const mapNodes: MapNode[] = [
  { x: 50, y: 21, zone: 1, isGoal: true },
  { x: 18, y: 40, zone: 1 },
  { x: 82, y: 40, zone: 1 },
  { x: 15, y: 63, zone: 1 },
  { x: 85, y: 63, zone: 1 },
  { x: 32, y: 50, zone: 1 },
  { x: 68, y: 50, zone: 1 }
];

// === Home Island: Scenery ===
export const sceneryNodes: SceneryNode[] = [
  { x: 9, y: 28, e: '🌴', s: 'text-4xl' },
  { x: 91, y: 28, e: '🌴', s: 'text-4xl' },
  { x: 8, y: 79, e: '🌴', s: 'text-3xl' },
  { x: 92, y: 78, e: '🌺', s: 'text-2xl' },
  { x: 24, y: 25, e: '🪨', s: 'text-2xl' },
  { x: 76, y: 24, e: '🐚', s: 'text-2xl' }
];
