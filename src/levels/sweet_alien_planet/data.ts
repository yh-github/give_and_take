import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D
} from '../../types/index.ts';
import { allCones, INGREDIENTS, TOPPINGS } from './cones.ts';
import type { FlavorId } from './iceCreamLogic.ts';

export const SWEET_ALIEN_SCREENS = 2;
export const SWEET_ALIEN_CAMP_POS: Point2D = { x: 50, y: 95 };

/** Ingredients, toppings, and every cone that can be built from them. */
export const items: ItemDefinition[] = [...INGREDIENTS, ...TOPPINGS, ...allCones()];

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
    widthPx: 70,
    heightPx: 112,
    alt: 'Common Alien',
    description:
      'The common creature on this planet, like humans on Earth.'
  },
  water_alien: {
    id: 'water_alien',
    spriteSrc: './sprites/alien_planet/water_alien.png',
    widthPx: 90,
    heightPx: 98,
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
    widthPx: 54,
    heightPx: 115,
    alt: 'Splitter Alien',
    description:
      'A gelatinous alien that can split off smaller versions of itself to go scout and fetch items.'
  }
};

/** Which alien an entity is drawn as: `water_alien_2` is another Water Alien. */
export const lookOf = (entityId: string): string => entityId.replace(/_\d+$/, '');

const alien = (id: string, name: string, emoji: string): EntityTemplate => ({
  id,
  name,
  emoji,
  spriteSrc: ALIEN_SPRITE_CONFIGS[lookOf(id)].spriteSrc
});

export const entities: EntityTemplate[] = [
  alien('ice_cream_girl', 'Ice Cream Girl', '🍦'),
  alien('common_alien', 'Common Alien', '👽'),
  alien('water_alien', 'Water Alien', '💧'),
  alien('water_alien_2', 'Water Alien', '💧'),
  alien('water_alien_3', 'Water Alien', '💧'),
  alien('water_alien_4', 'Water Alien', '💧'),
  alien('splitter', 'Splitter Alien', '🫠'),
  alien('spirits_alien', 'Spirits Alien', '🐉')
];

/** The Ice Cream Girl works halfway up, so she is never more than a screen away. */
export const GIRL_AT: Point2D = { x: 22, y: 54 };
/** The way out is at the top. */
export const EXIT = { id: 'spirits_alien', at: { x: 50, y: 14 } };

/** Everybody who trades, each at a place of their own, from the start to the exit. */
export const TRADERS: ReadonlyArray<{ id: string; at: Point2D }> = [
  { id: 'water_alien', at: { x: 25, y: 81 } },
  { id: 'common_alien', at: { x: 76, y: 75 } },
  { id: 'splitter', at: { x: 53, y: 65 } },
  { id: 'water_alien_2', at: { x: 76, y: 48 } },
  { id: 'water_alien_3', at: { x: 24, y: 35 } },
  { id: 'water_alien_4', at: { x: 80, y: 30 } }
];

/** Where the things that lie around at the start can be. */
export const FREE_ITEM_SPOTS: readonly Point2D[] = [
  { x: 80, y: 90 },
  { x: 50, y: 82 },
  { x: 14, y: 69 },
  { x: 90, y: 62 },
  { x: 51, y: 50 },
  { x: 52, y: 37 },
  { x: 10, y: 22 },
  { x: 88, y: 17 }
];

/** Easy: patches that never run out. Two aliens guard one each, in the order they are fed; then comes the exit. */
export const EASY_MEADOW: {
  freePatch: { flavor: FlavorId; at: Point2D };
  guardedFlavors: readonly FlavorId[];
  guards: ReadonlyArray<{ id: string; at: Point2D; patchAt: Point2D }>;
} = {
  freePatch: { flavor: 'strawberry', at: { x: 40, y: 84 } },
  guardedFlavors: ['chocolate', 'mint'],
  guards: [
    { id: 'common_alien', at: { x: 76, y: 75 }, patchAt: { x: 84, y: 64 } },
    { id: 'water_alien_2', at: { x: 76, y: 48 }, patchAt: { x: 48, y: 38 } }
  ]
};

export const CUSTOMER_IDS: string[] = [...TRADERS.map(t => t.id), EXIT.id];

export const mapNodes: MapNode[] = [
  { ...GIRL_AT, zone: 1 },
  ...TRADERS.map(({ at }) => ({ ...at, zone: 1 })),
  ...FREE_ITEM_SPOTS.map(at => ({ ...at, zone: 1 })),
  { ...EXIT.at, zone: 1, isGoal: true }
];

export function getSweetAlienObstaclePolygons(): Point2D[][] {
  return [];
}

export function getSweetAlienObstacleSegments(): ObstacleSegment[] {
  return [];
}
