import type {
  ContainerType,
  EntityTemplate,
  ItemDefinition,
  RockSegmentSpec
} from '../../types/index.ts';

/**
 * Shared Items and Entity Templates for subterranean cave realms
 * (`underground` and `deep_cave`).
 * Kept JSON-free so Web Workers and Node fuzzers can import safely.
 */

export const ORE_REWARD_CANDIDATES = ['gold_nugget', 'emerald', 'gem'] as const;
export const MOUND_ITEMS = new Set<string>(['bone', 'relic', 'gold_nugget', 'gem', 'emerald']);
export const UNDERGROUND_SURFACE_ITEMS = ['apple', 'cheese', 'meat', 'egg', 'bread', 'flower'] as const;

export function getContainerForFreeItem(itemId: string): ContainerType {
  return MOUND_ITEMS.has(itemId) ? 'mound' : 'crate';
}

export function createRockSegments(count = 4): RockSegmentSpec[] {
  return Array.from({ length: Math.max(1, count) }, (_, index) => ({ index }));
}

export const CAVE_ITEMS: ItemDefinition[] = [
  { id: 'apple', name: 'Apple', emoji: '🍎' },
  { id: 'cheese', name: 'Cheese', emoji: '🧀' },
  { id: 'meat', name: 'Meat', emoji: '🍖' },
  { id: 'egg', name: 'Egg', emoji: '🥚' },
  { id: 'bread', name: 'Bread', emoji: '🥖' },
  { id: 'flower', name: 'Flower', emoji: '🌸' },
  { id: 'crystal', name: 'Crystal Ball', emoji: '🔮' },
  { id: 'gold_nugget', name: 'Gold Nugget', emoji: '🪙' },
  { id: 'mushroom', name: 'Mushroom', emoji: '🍄' },
  { id: 'emerald', name: 'Emerald', emoji: '🟩' },
  { id: 'relic', name: 'Relic', emoji: '🏺' },
  { id: 'rope', name: 'Rope', emoji: '🪢' },
  { id: 'bone', name: 'Bone', emoji: '🦴' },
  { id: 'gem', name: 'Gem', emoji: '💎' },
  { id: 'lantern', name: 'Lantern', emoji: '🏮' },
  { id: 'compass', name: 'Compass', emoji: '🧭' },
  { id: 'scroll', name: 'Scroll', emoji: '📜' },
  { id: 'ring', name: 'Ring', emoji: '💍' },
  { id: 'chalice', name: 'Chalice', emoji: '🏆' },
  { id: 'pickaxe', name: 'Pickaxe', emoji: '⛏️' }
];

// Reserved special creatures (not spawned as standard barter traders):
// - bat (`🦇`): reserved for upcoming special moving creature mechanics.
export const CAVE_ENTITIES: EntityTemplate[] = [
  { id: 'troll', name: 'Cave Troll', emoji: '🧌', allowedReqs: ['crystal', 'gold_nugget', 'mushroom', 'emerald', 'relic', 'bone', 'gem'] },
  { id: 'miner', name: 'Miner', emoji: '👷', allowedReqs: ['rope', 'mushroom', 'gold_nugget', 'crystal', 'gem', 'bone'] },
  { id: 'scorpion', name: 'Scorpion', emoji: '🦂', allowedReqs: ['bone', 'crystal', 'gold_nugget', 'emerald', 'gem', 'rope'] },
  { id: 'spider', name: 'Giant Spider', emoji: '🕷️', allowedReqs: ['rope', 'bone', 'emerald', 'relic', 'mushroom'] },
  { id: 'snail', name: 'Giant Snail', emoji: '🐌', allowedReqs: ['relic', 'mushroom', 'bone', 'crystal', 'rope', 'gold_nugget'] },
  { id: 'slime', name: 'Acid Slime', emoji: '🦠', allowedReqs: ['crystal', 'bone', 'mushroom', 'gem', 'relic'] },
  { id: 'ghost', name: 'Miner Ghost', emoji: '👻', allowedReqs: ['gold_nugget', 'bone', 'emerald', 'rope', 'crystal'] },
  { id: 'mole', name: 'Giant Mole', emoji: '🐭', allowedReqs: ['mushroom', 'relic', 'crystal', 'gold_nugget', 'bone', 'emerald'] },
  { id: 'goblin', name: 'Cave Goblin', emoji: '👺', allowedReqs: ['gold_nugget', 'gem', 'mushroom', 'emerald', 'rope'] }
];
