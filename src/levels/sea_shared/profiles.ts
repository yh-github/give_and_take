/**
 * Pure, cycle-free sea level profiles used by `src/logic/underwater.ts` so it never branches on `level.id`.
 * Imports only constants and pure wreck geometry — never `underwater.ts`, `logicRegistry.ts`, or `rulesRegistry.ts`.
 */
import { UNDERWATER_SURFACE_Y } from '../../constants.ts';
import type { Point2D } from '../../types/index.ts';
import {
  AIR_POCKET_Y,
  SHIPWRECK_AIR_POCKET_RETURN_POS,
  isInShipwreckAirPocket,
  isInsideShipwreckHull
} from '../shipwreck/geometry.ts';
import {
  AIR_POCKET_LEFT_WORLD,
  AIR_POCKET_RIGHT_WORLD,
  AIR_POCKET_Y_V2,
  SHIPWRECK_V2_AIR_POCKET_RETURN_POS,
  isInShipwreckV2AirPocket
} from '../shipwreck_v2/geometry.ts';

export interface SeaDrowningTarget {
  mode: 'air_pocket' | 'lost_at_sea';
  targetPos?: Point2D & { zone: number };
}

export interface SeaProfile {
  isInAirPocket?: (x: number, y: number) => boolean;
  outOfAirDropBounds: { min: number; max: number };
  resolveDrowningTarget?: (dropPos: Point2D) => SeaDrowningTarget;
  getWaterlineSplashPoint: (fromPos: Point2D, toPos: Point2D, campPos?: Point2D) => Point2D | null;
  isCampItemFloating: (item: Point2D, campPos: Point2D) => boolean;
  getLanternfishGlowOpacity: (pos: Point2D) => number;
  abyssInspectDepthY?: number;
  /** Old saves did not mark chest items: whatever neither floats nor sank is in the chest. */
  unmarkedItemsAreInChest?: boolean;
}

const SEA_PROFILES: Record<'underwater' | 'shipwreck' | 'shipwreck_v2', SeaProfile> = {
  underwater: {
    outOfAirDropBounds: { min: 24, max: 88 },
    abyssInspectDepthY: 61,
    unmarkedItemsAreInChest: true,
    getWaterlineSplashPoint: (fromPos, toPos, campPos) => {
      const surfaceThreshold = (campPos?.y ?? 14) + 2;
      const fromSubmerged = fromPos.y > surfaceThreshold;
      const toSubmerged = toPos.y > surfaceThreshold;
      if (fromSubmerged !== toSubmerged) {
        return {
          x: Math.max(12, Math.min(88, (fromPos.x + toPos.x) / 2)),
          y: UNDERWATER_SURFACE_Y
        };
      }
      return null;
    },
    isCampItemFloating: (item, campPos) => item.y > campPos.y + 4,
    getLanternfishGlowOpacity: (pos) => {
      if (pos.y <= 16) return 0;
      if (pos.y <= 38) {
        return Number((((pos.y - 16) / 22) * 0.15).toFixed(3));
      }
      if (pos.y < 64) {
        return Number((0.15 + ((pos.y - 38) / 26) * 0.85).toFixed(3));
      }
      return 1;
    }
  },
  shipwreck: {
    isInAirPocket: isInShipwreckAirPocket,
    outOfAirDropBounds: { min: 36, max: 92 },
    resolveDrowningTarget: (dropPos) => {
      if (isInsideShipwreckHull(dropPos.x, dropPos.y)) {
        return {
          mode: 'air_pocket',
          targetPos: { ...SHIPWRECK_AIR_POCKET_RETURN_POS }
        };
      }
      return { mode: 'lost_at_sea' };
    },
    getWaterlineSplashPoint: (fromPos, toPos) => {
      if (isInShipwreckAirPocket(fromPos.x, fromPos.y) !== isInShipwreckAirPocket(toPos.x, toPos.y)) {
        return {
          x: Math.max(68, Math.min(91, (fromPos.x + toPos.x) / 2)),
          y: AIR_POCKET_Y
        };
      }
      return null;
    },
    isCampItemFloating: (item) => !isInShipwreckAirPocket(item.x, item.y),
    getLanternfishGlowOpacity: (pos) => (isInShipwreckAirPocket(pos.x, pos.y) ? 0 : 1)
  },
  shipwreck_v2: {
    isInAirPocket: isInShipwreckV2AirPocket,
    outOfAirDropBounds: { min: 210, max: 350 },
    resolveDrowningTarget: () => ({
      mode: 'air_pocket',
      targetPos: { ...SHIPWRECK_V2_AIR_POCKET_RETURN_POS }
    }),
    getWaterlineSplashPoint: (fromPos, toPos) => {
      if (isInShipwreckV2AirPocket(fromPos.x, fromPos.y) !== isInShipwreckV2AirPocket(toPos.x, toPos.y)) {
        return {
          x: Math.max(
            AIR_POCKET_LEFT_WORLD.x + 6,
            Math.min(AIR_POCKET_RIGHT_WORLD.x - 6, (fromPos.x + toPos.x) / 2)
          ),
          y: AIR_POCKET_Y_V2
        };
      }
      return null;
    },
    isCampItemFloating: (item) => !isInShipwreckV2AirPocket(item.x, item.y),
    getLanternfishGlowOpacity: (pos) => (isInShipwreckV2AirPocket(pos.x, pos.y) ? 0 : 1)
  }
};

export function getSeaProfile(levelId: string | undefined): SeaProfile | null {
  if (!levelId || !Object.prototype.hasOwnProperty.call(SEA_PROFILES, levelId)) {
    return null;
  }
  return SEA_PROFILES[levelId as keyof typeof SEA_PROFILES];
}
