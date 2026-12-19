import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D
} from '../../types/index.ts';

export const SWEET_ALIEN_SCREENS = 1;
export const SWEET_ALIEN_CAMP_POS: Point2D = { x: 50, y: 88 };

/**
 * Sweet treats traded across Sweet Alien Planet.
 */
export const items: ItemDefinition[] = [
  { id: 'cherries', name: 'Cherries', emoji: '🍒' },
  { id: 'strawberry', name: 'Strawberry', emoji: '🍓' },
  { id: 'candy', name: 'Candy', emoji: '🍬' },
  { id: 'lollipop', name: 'Lollipop', emoji: '🍭' },
  { id: 'chocolate', name: 'Chocolate', emoji: '🍫' },
  { id: 'ice_cream', name: 'Ice Cream', emoji: '🍦' },
  { id: 'cupcake', name: 'Pastry', emoji: '🧁' },
  { id: 'cookie', name: 'Cookie', emoji: '🍪' },
  { id: 'donut', name: 'Donut', emoji: '🍩' }
];

export interface AlienSpriteConfig {
  id: string;
  spriteSrc: string;
  widthPx: number;
  heightPx: number;
  alt: string;
  /** Offset vertical alignment so feet/bottom or water float look natural */
  description: string;
}

/**
 * Display sizing tuned so every alien sprite is large and clearly readable on a single screen,
 * preserving each trimmed PNG's natural aspect ratio. `spirits_alien` is intentionally the tallest.
 */
export const ALIEN_SPRITE_CONFIGS: Record<string, AlienSpriteConfig> = {
  common_alien: {
    id: 'common_alien',
    spriteSrc: './sprites/alien_planet/common.png',
    widthPx: 92,
    heightPx: 147,
    alt: 'Common Alien',
    description:
      'The common creature on this planet, like humans on Earth.'
  },
  water_alien: {
    id: 'water_alien',
    spriteSrc: './sprites/alien_planet/water_alien.png',
    widthPx: 122,
    heightPx: 133,
    alt: 'Water Alien',
    description:
      'Swims in water, or relaxes and floats on water (partially submerged). The weird growth on her head is her alien "hair".'
  },
  spirits_alien: {
    id: 'spirits_alien',
    spriteSrc: './sprites/alien_planet/spirits_alien.png',
    widthPx: 108,
    heightPx: 268,
    alt: 'Spirits Alien',
    description:
      'A composite entity that flies around like a majestic oriental spirit loong (or stands around as a wacky waving inflatable arm-flailing tube man). The longest alien — an interconnected totem pole of alien spirits.'
  },
  ice_cream_girl: {
    id: 'ice_cream_girl',
    spriteSrc: './sprites/alien_planet/icecream_girl.png',
    widthPx: 142,
    heightPx: 182,
    alt: 'Ice Cream Girl',
    description:
      'Funny, high energy, dancing, twitching, super fast ADHD ice-cream-loving alien. Loves to eat and serve ice cream, and can turn herself into ice cream (partially or in whole) to ooze on walls/ceilings and squeeze through any hole the size of an ice cream ball or bigger.'
  },
  splitter: {
    id: 'splitter',
    spriteSrc: './sprites/alien_planet/splitter.png',
    widthPx: 74,
    heightPx: 158,
    alt: 'Splitter Alien',
    description:
      'A gelatinous alien that can split off smaller versions of itself to go scout and fetch items.'
  }
};

export const entities: EntityTemplate[] = [
  {
    id: 'ice_cream_girl',
    name: 'Ice Cream Girl',
    emoji: '🍦',
    spriteSrc: ALIEN_SPRITE_CONFIGS.ice_cream_girl.spriteSrc,
    allowedReqs: ['cherries', 'strawberry', 'chocolate', 'cookie']
  },
  {
    id: 'common_alien',
    name: 'Common Alien',
    emoji: '👽',
    spriteSrc: ALIEN_SPRITE_CONFIGS.common_alien.spriteSrc,
    allowedReqs: ['candy', 'lollipop', 'donut', 'cupcake']
  },
  {
    id: 'water_alien',
    name: 'Water Alien',
    emoji: '💧',
    spriteSrc: ALIEN_SPRITE_CONFIGS.water_alien.spriteSrc,
    allowedReqs: ['strawberry', 'cherries', 'ice_cream', 'candy']
  },
  {
    id: 'splitter',
    name: 'Splitter Alien',
    emoji: '🫠',
    spriteSrc: ALIEN_SPRITE_CONFIGS.splitter.spriteSrc,
    allowedReqs: ['cookie', 'chocolate', 'cupcake', 'lollipop']
  },
  {
    id: 'spirits_alien',
    name: 'Spirits Alien',
    emoji: '🐉',
    spriteSrc: ALIEN_SPRITE_CONFIGS.spirits_alien.spriteSrc,
    allowedReqs: ['ice_cream', 'cupcake', 'donut', 'chocolate']
  }
];

/**
 * Single-screen layout giving each alien plenty of room so the artwork shines.
 * - `ice_cream_girl`: upper-left candy meadow
 * - `common_alien`: center-left hill
 * - `water_alien`: lower-left sweet berry pond
 * - `splitter`: lower-right frosting hill
 * - `spirits_alien`: tall totem-pole guardian on the right
 */
export const mapNodes: MapNode[] = [
  { x: 18, y: 31, zone: 1 },
  { x: 48, y: 33, zone: 1 },
  { x: 22, y: 69, zone: 1 },
  { x: 60, y: 69, zone: 1 },
  { x: 82, y: 41, zone: 1, isGoal: true }
];

export function getSweetAlienObstaclePolygons(): Point2D[][] {
  return [];
}

export function getSweetAlienObstacleSegments(): ObstacleSegment[] {
  return [];
}
