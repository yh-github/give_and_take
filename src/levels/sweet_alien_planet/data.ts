import type {
  EntityTemplate,
  ItemDefinition,
  MapNode,
  ObstacleSegment,
  Point2D
} from '../../types/index.ts';
import { allCones, INGREDIENTS } from './cones.ts';
import type { FlavorId } from './iceCreamLogic.ts';

export const SWEET_ALIEN_SCREENS = 1;
export const SWEET_ALIEN_CAMP_POS: Point2D = { x: 50, y: 88 };

/** Ingredients, and every cone that can be built from them. */
export const items: ItemDefinition[] = [...INGREDIENTS, ...allCones()];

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
      'A gelatinous alien that can split off smaller versions of itself to go scout and fetch items. Eats anything, so it is also the trash can.'
  }
};

const alien = (id: string, name: string, emoji: string): EntityTemplate => ({
  id,
  name,
  emoji,
  spriteSrc: ALIEN_SPRITE_CONFIGS[id].spriteSrc
});

export const entities: EntityTemplate[] = [
  alien('ice_cream_girl', 'Ice Cream Girl', '🍦'),
  alien('common_alien', 'Common Alien', '👽'),
  alien('water_alien', 'Water Alien', '💧'),
  alien('splitter', 'Splitter Alien', '🫠'),
  alien('spirits_alien', 'Spirits Alien', '🐉')
];

export interface MeadowLayout {
  girl: MapNode;
  trash: MapNode;
  freeFlavors: readonly FlavorId[];
  freePatches: readonly Point2D[];
  guardedFlavors: readonly FlavorId[];
  /** The aliens in the order they are fed, each with the patch it guards. The last one is the exit. */
  customers: ReadonlyArray<{ id: string; at: Point2D; patchAt?: Point2D }>;
}

/** Candy Meadow: one screen with room around every alien. */
export const MEADOW: MeadowLayout = {
  girl: { x: 19, y: 33, zone: 1 },
  trash: { x: 63, y: 77, zone: 1 },
  freeFlavors: ['strawberry', 'vanilla'],
  freePatches: [{ x: 36, y: 54 }, { x: 80, y: 84 }],
  guardedFlavors: ['chocolate', 'mint'],
  customers: [
    { id: 'common_alien', at: { x: 46, y: 34 }, patchAt: { x: 62, y: 47 } },
    { id: 'water_alien', at: { x: 23, y: 71 }, patchAt: { x: 26, y: 89 } },
    { id: 'spirits_alien', at: { x: 84, y: 43 } }
  ]
};

export const mapNodes: MapNode[] = [
  MEADOW.girl,
  MEADOW.trash,
  ...MEADOW.freePatches.map(p => ({ ...p, zone: 1 })),
  ...MEADOW.customers.flatMap(({ at, patchAt }, i) => [
    { ...at, zone: 1, ...(i === MEADOW.customers.length - 1 ? { isGoal: true } : {}) },
    ...(patchAt ? [{ ...patchAt, zone: 1 }] : [])
  ])
];

export function getSweetAlienObstaclePolygons(): Point2D[][] {
  return [];
}

export function getSweetAlienObstacleSegments(): ObstacleSegment[] {
  return [];
}
