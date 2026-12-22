import { recordRepair } from './generationDiagnostics.ts';
import { isSegmentedRock } from './rules.ts';
import { shuffle } from './rng.ts';
import type { RNG } from './rng.ts';
import type { LevelDefinition, Point2D, PuzzleEntity } from '../types/index.ts';

/** The settings a puzzle was asked for (the arguments of `generateLevelPuzzle`). */
export interface GenerationRequest {
  targetSteps?: unknown;
  numDiggers?: unknown;
  settings?: Record<string, any> | null;
}

/** A case where a design constraint does not apply, and why. */
export interface ConstraintExemption {
  reason: string;
  applies: (level: LevelDefinition, request: GenerationRequest) => boolean;
}

export interface SillyFreeItemPair {
  pickupId: string;
  consumerId: string;
  itemId: string;
  distance: number;
}

const TUTORIAL_LEVEL_IDS: ReadonlySet<string> = new Set(['home_village']);
const NON_COLLECTIBLE_PRESETS = new Set(['cave_exit', 'treasure', 'empty_crate', 'bubble_vent']);
const NON_EASY_PRESET_IDS = new Set(['normal', 'hard', 'expert', 'custom']);

const lowerCaseSetting = (settings: GenerationRequest['settings'], key: string): string =>
  typeof settings?.[key] === 'string' ? settings[key].toLowerCase() : '';

/** Where a free item may lie next to its consumer. The generators and the Level Checker both read this list. */
export const FREE_ITEM_SEPARATION_EXEMPTIONS: readonly ConstraintExemption[] = [
  {
    reason: 'tutorial level',
    applies: level => TUTORIAL_LEVEL_IDS.has(level.id)
  },
  {
    reason: 'the whole map fits on one screen',
    applies: ({ mechanics }) =>
      (mechanics?.screens ?? 1) <= 1 && (mechanics?.screensX ?? 1) <= 1 && !mechanics?.useIsotropicCoords
  },
  {
    reason: 'Easy difficulty',
    applies: (_level, { targetSteps, settings }) => {
      // Levels name the preset differently: `presetId` (ninja), `preset` / `id` (caves).
      const presetId = ['presetId', 'preset', 'id'].map(key => lowerCaseSetting(settings, key)).find(Boolean) ?? '';
      if (presetId === 'easy' || lowerCaseSetting(settings, 'difficulty') === 'easy') return true;
      return (
        !NON_EASY_PRESET_IDS.has(presetId) &&
        typeof targetSteps === 'number' &&
        Number.isFinite(targetSteps) &&
        targetSteps <= 4
      );
    }
  }
];

/** Whether the free-item separation constraint applies to a level generation run. */
export function shouldEnforceAntiSilliness(
  level: LevelDefinition,
  targetSteps?: unknown,
  explicitSettings?: Record<string, any> | null
): boolean {
  if (!level) return false;
  const request = { targetSteps, settings: explicitSettings };
  return !FREE_ITEM_SEPARATION_EXEMPTIONS.some(e => e.applies(level, request));
}

/**
 * Computes scaled world-space distance between two entity coordinates for a level.
 */
export function computeScaledEntityDistance(
  a: Point2D,
  b: Point2D,
  level: Pick<LevelDefinition, 'mechanics'>
): number {
  if (level.mechanics?.useIsotropicCoords) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  const scaleX = level.mechanics?.screensX ?? 1;
  const scaleY = level.mechanics?.screens ?? 1;
  return Math.hypot((a.x - b.x) * scaleX, (a.y - b.y) * scaleY);
}

/**
 * Minimum scaled distance between a free collectible item and any entity that consumes it.
 */
export function getMinFreeItemSeparation(level: Pick<LevelDefinition, 'mechanics'>): number {
  return level.mechanics?.useIsotropicCoords ? 36 : 34;
}

/**
 * Returns true if an entity provides a free/preset collectible without requiring an input item.
 */
export function isFreeCollectibleEntity(ent: PuzzleEntity): boolean {
  if (!ent.reward) return false;
  if (ent.requires && ent.requires.length > 0) return false;
  if (ent.isGatekeeper || ent.isGoal || ent.isExit) return false;
  if (typeof ent.isPreset === 'string' && NON_COLLECTIBLE_PRESETS.has(ent.isPreset)) return false;
  return true;
}

/**
 * Returns true if an entity (trader, shrine, or sectioned Moon-Gate portal) requires `itemId`.
 */
export function entityConsumesItem(ent: PuzzleEntity, itemId: string): boolean {
  if (Array.isArray(ent.requires) && ent.requires.includes(itemId)) return true;
  if (Array.isArray(ent.portalSections) && ent.portalSections.some(s => s.requiredItem === itemId)) {
    return true;
  }
  return false;
}

/** A rock or ore vein: it needs a pickaxe, but it will not get up and take the one lying next to it. */
const isInanimateConsumer = (ent: PuzzleEntity): boolean =>
  ent.gateType === 'rock' || ent.containerType === 'ore_vein' || isSegmentedRock(ent);

/**
 * Whether `consumer` could simply help itself to `pickup` if it lay close enough. Rocks cannot, and in the
 * caves neither can a creature in another zone, because a closed gate stands in between.
 */
export function couldTakeFreeItem(
  pickup: PuzzleEntity,
  consumer: PuzzleEntity,
  level: Pick<LevelDefinition, 'mechanics'>
): boolean {
  if (!pickup.reward || consumer.id === pickup.id || !entityConsumesItem(consumer, pickup.reward)) return false;
  if (isInanimateConsumer(consumer)) return false;
  return !level.mechanics?.isCaveType || consumer.zone === pickup.zone;
}

/**
 * Detects any free collectible entity placed too close to a consumer that needs its reward.
 */
export function findSillyFreeItemPairs(
  entities: readonly PuzzleEntity[],
  level: Pick<LevelDefinition, 'mechanics'>,
  options?: {
    minDistance?: number;
    extraPositionsByEntityId?: ReadonlyMap<string, readonly Point2D[]>;
  }
): SillyFreeItemPair[] {
  const minDistance = options?.minDistance ?? getMinFreeItemSeparation(level);
  const extraMap = options?.extraPositionsByEntityId;
  const pairs: SillyFreeItemPair[] = [];

  for (const pickup of entities) {
    if (!isFreeCollectibleEntity(pickup) || !pickup.reward) continue;
    const itemId = pickup.reward;

    for (const consumer of entities) {
      if (!couldTakeFreeItem(pickup, consumer, level)) continue;

      let dist = computeScaledEntityDistance(pickup, consumer, level);
      const extras = extraMap?.get(consumer.id);
      if (extras) {
        for (const extraPt of extras) {
          dist = Math.min(dist, computeScaledEntityDistance(pickup, extraPt, level));
        }
      }

      if (dist < minDistance) {
        pairs.push({
          pickupId: pickup.id,
          consumerId: consumer.id,
          itemId,
          distance: Number(dist.toFixed(2))
        });
      }
    }
  }

  return pairs;
}

/**
 * Scores candidate spots against known consumers of `itemId`, preferring spots in another
 * zone/terrace and separated by at least `minDistance`, falling back to max separation.
 */
export function pickNonSillySpot<T extends Point2D & { zone?: number }>(
  candidates: readonly T[],
  consumerPoints: readonly (Point2D & { zone?: number })[],
  level: Pick<LevelDefinition, 'mechanics'>,
  rng: RNG,
  options?: { minDistance?: number; preferredZone?: number }
): T | undefined {
  if (candidates.length === 0) return undefined;
  const shuffled = shuffle([...candidates], rng);
  if (consumerPoints.length === 0) {
    if (options?.preferredZone !== undefined) {
      const preferred = shuffled.find(c => c.zone === options.preferredZone);
      if (preferred) return preferred;
    }
    return shuffled[0];
  }

  const minDistance = options?.minDistance ?? getMinFreeItemSeparation(level);
  const scored = shuffled.map((candidate) => {
    const minDist = Math.min(
      ...consumerPoints.map(cp => computeScaledEntityDistance(candidate, cp, level))
    );
    const sharesZone = consumerPoints.some(
      cp => cp.zone !== undefined && candidate.zone !== undefined && cp.zone === candidate.zone
    );
    return { candidate, minDist, sharesZone };
  });

  const tier1 = scored.filter(s => s.minDist >= minDistance && !s.sharesZone);
  if (tier1.length > 0) {
    const pref = options?.preferredZone !== undefined
      ? tier1.find(s => s.candidate.zone === options.preferredZone)
      : undefined;
    return (pref || tier1[0]).candidate;
  }

  const tier2 = scored.filter(s => s.minDist >= minDistance);
  if (tier2.length > 0) {
    const pref = options?.preferredZone !== undefined
      ? tier2.find(s => s.candidate.zone === options.preferredZone)
      : undefined;
    return (pref || tier2[0]).candidate;
  }

  scored.sort((a, b) => b.minDist - a.minDist);
  return scored[0].candidate;
}

function getPickupCompatibilityKey(ent: PuzzleEntity): string {
  const presetClass = ent.isPreset === 'floor_pickup'
    ? 'floor_pickup'
    : typeof ent.isPreset === 'string'
      ? ent.isPreset
      : String(Boolean(ent.isPreset));
  const shinyFlag = Boolean((ent as Record<string, unknown>).isShiny);
  const container = String(ent.containerType ?? '');
  return `${ent.zone}|${shinyFlag}|${container}|${presetClass}`;
}

const TRADE_ROLE_KEYS = ['requires', 'reqType', 'reward', 'rewardCount', 'isFalseProfit'] as const;

/** Exchanges who-wants-what between two traders; they stay where they are. */
export function swapTradeRoles(a: PuzzleEntity, b: PuzzleEntity): void {
  for (const key of TRADE_ROLE_KEYS) {
    if (!(key in a) && !(key in b)) continue;
    const tmp = a[key];
    // Index access over a fixed key list keeps the two entities' role fields in lockstep.
    (a as Record<string, unknown>)[key] = b[key];
    (b as Record<string, unknown>)[key] = tmp;
  }
}

/**
 * Constructive fix for levels whose free items sit on fixed map nodes (so pickups cannot be
 * moved): swaps trade roles (`requires`, `reqType`, `reward`, `rewardCount`) between traders
 * so no trader asks for a free item lying next to it. Positions stay put; only who-wants-what
 * moves. Deterministic (no RNG). Only entities accepted by `canSwap` take part.
 * Prefers a partner in the consumer's own zone; `compatible` can restrict partners further
 * (e.g. clam roles only move between clams). Returns the number of silly pairs left.
 */
export function assignTradeRolesAwayFromFreeItems(
  entities: PuzzleEntity[],
  level: Pick<LevelDefinition, 'mechanics'>,
  canSwap: (ent: PuzzleEntity) => boolean,
  options?: { minDistance?: number; compatible?: (a: PuzzleEntity, b: PuzzleEntity) => boolean }
): number {
  let pairs = findSillyFreeItemPairs(entities, level, options);
  const swappable = entities.filter(canSwap);
  const compatible = options?.compatible ?? (() => true);

  while (pairs.length > 0) {
    let improved = false;
    for (const pair of pairs) {
      const consumer = entities.find(e => e.id === pair.consumerId);
      if (!consumer || !canSwap(consumer)) continue;
      const candidates = swappable.filter(e => e !== consumer && compatible(consumer, e));
      const partners = [
        ...candidates.filter(e => e.zone === consumer.zone),
        ...candidates.filter(e => e.zone !== consumer.zone)
      ];
      for (const partner of partners) {
        swapTradeRoles(consumer, partner);
        const next = findSillyFreeItemPairs(entities, level, options);
        if (next.length < pairs.length) {
          recordRepair('trade_role_swap');
          pairs = next;
          improved = true;
          break;
        }
        swapTradeRoles(consumer, partner);
      }
      if (improved) break;
    }
    if (!improved) break;
  }
  return pairs.length;
}

/**
 * Constructive fix for levels where any trader may stand on any trader slot: a trader standing next to a free item
 * it wants trades places (position and zone) with another trader, until none does. Creatures keep their roles.
 * Deterministic (no RNG). Returns the number of silly pairs left.
 */
export function tradePlacesAwayFromFreeItems(
  entities: PuzzleEntity[],
  level: Pick<LevelDefinition, 'mechanics'>,
  traders: readonly PuzzleEntity[]
): number {
  const tradePlaces = (a: PuzzleEntity, b: PuzzleEntity) => {
    [a.x, a.y, a.zone, b.x, b.y, b.zone] = [b.x, b.y, b.zone, a.x, a.y, a.zone];
  };
  let pairs = findSillyFreeItemPairs(entities, level);
  const improve = (): boolean => {
    for (const { consumerId } of pairs) {
      const consumer = traders.find(t => t.id === consumerId);
      if (!consumer) continue;
      for (const other of traders) {
        if (other === consumer) continue;
        tradePlaces(consumer, other);
        const next = findSillyFreeItemPairs(entities, level);
        if (next.length < pairs.length) {
          recordRepair('trader_place_swap');
          pairs = next;
          return true;
        }
        tradePlaces(consumer, other);
      }
    }
    return false;
  };
  while (pairs.length > 0 && improve());
  return pairs.length;
}

/**
 * Attempts safe coordinate swaps between compatible free-collectible entities
 * (same zone, `isShiny`, `containerType`, and `isPreset` class) to eliminate silly proximity pairs
 * without altering solver reachability or wall clearance. Returns true when pairs decreased.
 */
export function repairSillyFreeItemPlacements(
  entities: PuzzleEntity[],
  level: Pick<LevelDefinition, 'mechanics'>,
  options?: {
    minDistance?: number;
    extraPositionsByEntityId?: ReadonlyMap<string, readonly Point2D[]>;
  }
): boolean {
  let currentPairs = findSillyFreeItemPairs(entities, level, options);
  if (currentPairs.length === 0) return false;

  const initialCount = currentPairs.length;
  const pickups = entities.filter(isFreeCollectibleEntity);
  if (pickups.length < 2) return false;

  let improved = true;
  while (improved && currentPairs.length > 0) {
    improved = false;
    const sillyIds = new Set(currentPairs.map(p => p.pickupId));

    for (let i = 0; i < pickups.length; i++) {
      const a = pickups[i];
      if (!sillyIds.has(a.id)) continue;
      const keyA = getPickupCompatibilityKey(a);

      for (let j = 0; j < pickups.length; j++) {
        if (i === j) continue;
        const b = pickups[j];
        if (getPickupCompatibilityKey(b) !== keyA) continue;

        const ax = a.x;
        const ay = a.y;
        a.x = b.x;
        a.y = b.y;
        b.x = ax;
        b.y = ay;

        const nextPairs = findSillyFreeItemPairs(entities, level, options);
        if (nextPairs.length < currentPairs.length) {
          recordRepair('pickup_swap');
          currentPairs = nextPairs;
          improved = true;
          break;
        }

        // Revert if it did not improve
        b.x = a.x;
        b.y = a.y;
        a.x = ax;
        a.y = ay;
      }
      if (improved) break;
    }
  }

  return currentPairs.length < initialCount;
}
