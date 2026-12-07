import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  SceneryNode
} from '../../types/index.ts';

// === Ship Wreck v2: Items ===
export const items: ItemDefinition[] = [
  // Free Flooded-Hold Salvage Pickups
  { id: 'sea_kelp', name: 'Glowing Kelp', emoji: '🌿' },
  { id: 'starfish', name: 'Starfish', emoji: '⭐' },
  { id: 'doubloon', name: 'Gold Doubloon', emoji: '🪙' },
  { id: 'spyglass', name: 'Brass Spyglass', emoji: '🔭' },

  // Living Lanternfish (swim inside broken flooded holds, grant radial light)
  { id: 'blowfish', name: 'Lanternfish', emoji: '🐡' },

  // Shipwreck Barter Relics & Dry-Chest Locks
  { id: 'pearl', name: 'Pearl', emoji: '⚪' },
  { id: 'shell', name: 'Conch Shell', emoji: '🐚' },
  { id: 'anchor_key', name: 'Anchor Key', emoji: '🗝️' },
  { id: 'compass', name: 'Compass', emoji: '🧭' },
  { id: 'chalice', name: 'Chalice', emoji: '🏆' },
  { id: 'gem', name: 'Gem', emoji: '💎' },

  // Magical Sparkling Sea Relics (stolen by pirates into flooded holds; sought by Sea Witch)
  { id: 'sea_crown', name: 'Sea Crown', emoji: '👑', spriteId: 'sea_crown' },
  { id: 'enchanted_trident', name: 'Arcane Trident', emoji: '🔱', spriteId: 'enchanted_trident' },
  { id: 'tide_orb', name: 'Tidecaller Orb', emoji: '🔮', spriteId: 'tide_orb' },

  // Final Victory Treasure
  { id: 'crown', name: 'Sunken Crown', emoji: '👑' }
];

export const SHIPWRECK_V2_TREASURE_POOL = [
  'pearl',
  'chalice',
  'gem',
  'compass',
  'spyglass',
  'doubloon'
] as const;

export const MAGICAL_WITCH_RELIC_IDS = SHIPWRECK_V2_TREASURE_POOL;

// === Ship Wreck v2: Entity Templates ===
export const entities: EntityTemplate[] = [
  {
    id: 'sea_witch',
    name: 'Sea Witch',
    emoji: '😈',
    allowedReqs: [...SHIPWRECK_V2_TREASURE_POOL]
  },
  {
    id: 'clam',
    name: 'Giant Clam',
    emoji: '🐚',
    allowedReqs: ['sea_kelp', 'starfish', 'doubloon', 'spyglass', 'blowfish', 'shell', 'pearl', 'chalice', 'gem', 'compass']
  },
  {
    id: 'crab',
    name: 'Hermit Crab',
    emoji: '🦀',
    allowedReqs: ['sea_kelp', 'starfish', 'doubloon', 'spyglass', 'blowfish', 'shell', 'pearl', 'chalice', 'gem', 'compass']
  },
  {
    id: 'octopus',
    name: 'Octopus',
    emoji: '🐙',
    allowedReqs: ['sea_kelp', 'starfish', 'doubloon', 'spyglass', 'blowfish', 'shell', 'pearl', 'chalice', 'gem', 'compass']
  },
  {
    id: 'marooned_spirit',
    name: 'Marooned Spirit',
    emoji: '👻',
    allowedReqs: [...SHIPWRECK_V2_TREASURE_POOL]
  }
];

export const mapNodes: MapNode[] = [];
export const sceneryNodes: SceneryNode[] = [];
