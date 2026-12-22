import { MAX_UNIQUE_ITEMS, RESERVED_TOOL_ITEMS } from '../constants.ts';
import { recordRepair } from './generationDiagnostics.ts';
import { minDistToPolyline, normalizeWallPolyline } from './geometry.ts';
import { uniqueCount } from './navigation.ts';
import type {
  AbstractPuzzleEntity,
  FlyingItemState,
  InventoryFitResult,
  ItemDefinition,
  Point2D,
  PuzzleEntity,
  SpacingValidationOptions,
  SpacingValidationResult,
  SpacingViolation,
  TradeEvaluationResult,
  TradeEvaluationState
} from '../types/index.ts';

export { uniqueCount };

/**
 * Checks whether all items in `reqArray` exist in `availableItems` (with multiplicity)
 * and returns the consumed and remaining item lists, or `null` if any item is missing.
 */
export function consumeRequiredItems(
  availableItems: readonly string[],
  reqArray: readonly string[]
): { consumed: string[]; remaining: string[] } | null {
  const remaining = [...availableItems];
  const consumed: string[] = [];
  for (const req of reqArray) {
    const idx = remaining.indexOf(req);
    if (idx > -1) {
      remaining.splice(idx, 1);
      consumed.push(req);
    } else {
      return null;
    }
  }
  return { consumed, remaining };
}

/**
 * Extracts standard tradable item IDs from level items, excluding reserved tools
 * (`pickaxe`, `key`) and any caller-specified `extraExcluded` IDs.
 */
export function getStandardItemIds(
  levelItems: ReadonlyArray<ItemDefinition | string> = [],
  extraExcluded: readonly string[] = []
): string[] {
  const excluded = new Set<string>([...RESERVED_TOOL_ITEMS, ...extraExcluded]);
  return (levelItems || [])
    .map(i => (typeof i === 'string' ? i : i?.id))
    .filter((id): id is string => Boolean(id) && !excluded.has(id));
}

/**
 * Selects a valid requirement item ID that never matches `reward` and is not a reserved tool.
 */
export function pickValidReplacementReq(
  reward: string | null | undefined,
  allowedReqs: readonly string[] = [],
  candidateIds: readonly string[] = [],
  index = 0
): string {
  const reserved = new Set<string>(RESERVED_TOOL_ITEMS);
  const allowed = allowedReqs.filter(r => r !== reward && !reserved.has(r));
  if (allowed.length > 0) {
    return allowed[index % allowed.length];
  }
  const fallbacks = candidateIds.filter(id => id !== reward && !reserved.has(id));
  if (fallbacks.length > 0) {
    return fallbacks[index % fallbacks.length];
  }
  return reward === 'bone' ? 'rope' : 'bone';
}

/**
 * Returns the number of pickaxe/action phases required to fully clear an entity.
 */
export function getEntityMaxPhases(
  entity?: Pick<AbstractPuzzleEntity, 'maxPhases'> | null
): number {
  return Math.max(1, Math.floor(Number(entity?.maxPhases) || 1));
}

/**
 * Returns how many phases of `entity` have already been completed according to `defeated`.
 */
export function getEntityPhaseProgress(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'maxPhases'> | null | undefined,
  defeated: readonly string[]
): number {
  if (!entity) return 0;
  const maxPhases = getEntityMaxPhases(entity);
  if (defeated.includes(entity.id)) return maxPhases;
  let progress = 0;
  for (let k = 1; k < maxPhases; k++) {
    if (defeated.includes(`${entity.id}#p${k}`)) {
      progress = k;
    } else {
      break;
    }
  }
  return progress;
}

/**
 * Returns the next `defeated` token to record when `entity` takes a hit (`id#p1`, ..., or `id` on final break).
 */
export function getNextPhaseDefeatToken(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'maxPhases'>,
  defeated: readonly string[]
): string {
  const maxPhases = getEntityMaxPhases(entity);
  const progress = getEntityPhaseProgress(entity, defeated);
  if (progress + 1 < maxPhases) {
    return `${entity.id}#p${progress + 1}`;
  }
  return entity.id;
}

/**
 * Returns true if `entity` has been partially cracked (`phaseProgress >= 1`) but not yet fully cleared.
 */
export function isEntityCracked(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'maxPhases'> | null | undefined,
  defeated: readonly string[]
): boolean {
  if (!entity) return false;
  const progress = getEntityPhaseProgress(entity, defeated);
  return progress >= 1 && !defeated.includes(entity.id);
}

/**
 * Returns true if `entity` is a sectioned portal composed of individual shape-matched stone sockets.
 */
export function isSectionedPortal(
  entity?: Pick<AbstractPuzzleEntity, 'portalSections'> | null
): boolean {
  return Array.isArray(entity?.portalSections) && entity!.portalSections!.length > 0;
}

/**
 * Returns sorted completed portal section indices (`0..N-1`) recorded in `defeated` via `${id}#sec${k}`.
 */
export function getCompletedPortalSectionIndices(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'portalSections'> | null | undefined,
  defeated: readonly string[]
): number[] {
  if (!entity || !Array.isArray(entity.portalSections) || entity.portalSections.length === 0) {
    return [];
  }
  if (defeated.includes(entity.id)) {
    return entity.portalSections.map(s => s.index).sort((a, b) => a - b);
  }
  const prefix = `${entity.id}#sec`;
  const indices: number[] = [];
  for (const token of defeated) {
    if (token.startsWith(prefix)) {
      const parsed = Number(token.slice(prefix.length));
      if (Number.isInteger(parsed) && entity.portalSections.some(s => s.index === parsed) && !indices.includes(parsed)) {
        indices.push(parsed);
      }
    }
  }
  return indices.sort((a, b) => a - b);
}

/**
 * Returns true when every section in a sectioned portal has been completed.
 */
export function isSectionedPortalComplete(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'portalSections'> | null | undefined,
  defeated: readonly string[]
): boolean {
  if (!entity) return false;
  if (defeated.includes(entity.id)) return true;
  if (!isSectionedPortal(entity)) return false;
  const done = new Set(getCompletedPortalSectionIndices(entity, defeated));
  return entity.portalSections!.every(s => done.has(s.index));
}

/**
 * Returns true if `entity` is a barricade composed of multiple individual rock segments.
 */
export function isSegmentedRock(
  entity?: Pick<AbstractPuzzleEntity, 'rockSegments'> | null
): boolean {
  return Array.isArray(entity?.rockSegments) && entity!.rockSegments!.length > 0;
}

/**
 * Returns sorted broken segment indices (`0..N-1`) recorded in `defeated` via `${id}#s${k}`.
 * If `id` is in `defeated` with no `#s*` tokens (legacy saves/tests), returns all indices.
 */
export function getBrokenRockSegmentIndices(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'rockSegments'> | null | undefined,
  defeated: readonly string[]
): number[] {
  if (!entity || !Array.isArray(entity.rockSegments) || entity.rockSegments.length === 0) {
    return [];
  }
  const prefix = `${entity.id}#s`;
  const indices: number[] = [];
  for (const token of defeated) {
    if (token.startsWith(prefix)) {
      const parsed = Number(token.slice(prefix.length));
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < entity.rockSegments.length && !indices.includes(parsed)) {
        indices.push(parsed);
      }
    }
  }
  if (indices.length === 0 && defeated.includes(entity.id)) {
    return entity.rockSegments.map((_, idx) => idx);
  }
  return indices.sort((a, b) => a - b);
}

/**
 * Returns true when `brokenIndices` contains at least `requiredAdjacent` consecutive indices.
 */
export function hasAdjacentBrokenGap(
  brokenIndices: readonly number[],
  requiredAdjacent = 2
): boolean {
  const req = Math.max(1, Math.floor(requiredAdjacent || 2));
  if (brokenIndices.length < req) return false;
  const sorted = Array.from(new Set(brokenIndices)).sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) {
      run++;
      if (run >= req) return true;
    } else {
      run = 1;
    }
  }
  return run >= req;
}

/**
 * Returns true when a segmented rock barricade has a passable gap (or legacy full defeat).
 */
export function isSegmentedRockPassable(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'rockSegments' | 'requiredAdjacent'> | null | undefined,
  defeated: readonly string[]
): boolean {
  if (!entity) return false;
  if (defeated.includes(entity.id)) return true;
  if (!isSegmentedRock(entity)) return false;
  const broken = getBrokenRockSegmentIndices(entity, defeated);
  return hasAdjacentBrokenGap(broken, entity.requiredAdjacent || 2);
}

/**
 * Picks a sensible intact rock segment when a segmented barricade is interacted with
 * without a specific segment index (e.g., automated click or parent fallback).
 */
export function pickDefaultRockSegmentIndex(
  entity: Pick<AbstractPuzzleEntity, 'id' | 'rockSegments' | 'requiredAdjacent'> | null | undefined,
  defeated: readonly string[]
): number | null {
  if (!entity || !Array.isArray(entity.rockSegments) || entity.rockSegments.length === 0) {
    return null;
  }
  const n = entity.rockSegments.length;
  const broken = new Set(getBrokenRockSegmentIndices(entity, defeated));
  const intact = entity.rockSegments.filter((_, idx) => !broken.has(idx));
  if (intact.length === 0) return null;

  // Prefer intact segment adjacent to an existing broken one (prioritizing gem-bearing)
  const adjacent = intact.filter(s => broken.has(s.index - 1) || broken.has(s.index + 1));
  if (adjacent.length > 0) {
    const withReward = adjacent.find(s => Boolean(s.reward));
    return (withReward || adjacent[0]).index;
  }

  // Next prefer any gem-bearing segment
  const rewardSeg = intact.find(s => Boolean(s.reward));
  if (rewardSeg) return rewardSeg.index;

  // Otherwise center-ish intact segment
  const centerIdx = Math.floor(n / 2);
  if (!broken.has(centerIdx)) return centerIdx;
  return intact[0].index;
}

/**
 * Computes resulting inventory after consuming `consumedItems` and adding `rewardItem`
 * (`rewardCount` copies), and checks whether it respects the maximum unique item slot constraint.
 */
export function canFitInInventory(
  inventory: readonly string[],
  consumedItems: readonly string[] = [],
  rewardItem: string | null = null,
  maxUnique = MAX_UNIQUE_ITEMS,
  rewardCount = 1
): InventoryFitResult {
  const nextInventory = [...inventory];
  for (const item of consumedItems) {
    const idx = nextInventory.indexOf(item);
    if (idx > -1) nextInventory.splice(idx, 1);
  }
  if (rewardItem) {
    const count = Math.max(1, Math.floor(Number(rewardCount) || 1));
    for (let i = 0; i < count; i++) {
      nextInventory.push(rewardItem);
    }
  }
  return {
    fits: uniqueCount(nextInventory) <= maxUnique,
    nextInventory
  };
}

/**
 * Evaluates whether the player's inventory and selected items satisfy an entity's trade requirements.
 */
export function evaluateEntityTrade(
  inventory: readonly string[],
  entity: Pick<PuzzleEntity, 'id' | 'requires' | 'keepRequires' | 'reqType' | 'reward' | 'rewardCount' | 'returnRequires'>,
  selectedItemTypes: readonly string[] | null = null,
  state: TradeEvaluationState = {}
): TradeEvaluationResult {
  const rewardCount = entity.rewardCount ?? 1;
  const isSeaWitchUnderwater = Boolean(
    state.levelId === 'underwater' &&
    entity.id === 'sea_witch'
  );

  if (isSeaWitchUnderwater) {
    if (state.isTransformed) {
      // Already Merman: persists across surfacing unless a custom returnRequires path exists
      if (!Array.isArray(entity.returnRequires) || entity.returnRequires.length === 0) {
        return {
          canDefeat: false,
          itemsToConsume: [],
          nextInventory: [...inventory],
          exceedsCapacity: false,
          isFreeUnTransform: false
        };
      }
      // Legacy returnRequires path (if explicitly defined by a custom test/puzzle)
      if (!state.hasDeepTreasure) {
        return {
          canDefeat: false,
          itemsToConsume: [],
          nextInventory: [...inventory],
          exceedsCapacity: false,
          isFreeUnTransform: false
        };
      }
    } else if (state.hasUnlockedMerman) {
      // Once unlocked with 3x Mermaid Song, re-transforming at the Sea Witch is free
      return {
        canDefeat: true,
        itemsToConsume: [],
        nextInventory: [...inventory],
        exceedsCapacity: false,
        isFreeUnTransform: true
      };
    }
  }

  const isSeaWitchTransformed = Boolean(
    state.levelId === 'underwater' &&
    entity.id === 'sea_witch' &&
    state.isTransformed &&
    Array.isArray(entity.returnRequires) &&
    entity.returnRequires.length > 0
  );

  if (isSeaWitchTransformed) {
    if (!state.hasDeepTreasure) {
      return {
        canDefeat: false,
        itemsToConsume: [],
        nextInventory: [...inventory],
        exceedsCapacity: false,
        isFreeUnTransform: false
      };
    }

    const retReqs = entity.returnRequires;
    if (!Array.isArray(retReqs) || retReqs.length === 0) {
      const { fits, nextInventory } = canFitInInventory(inventory, [], entity.reward ?? null, state.maxUnique, rewardCount);
      return {
        canDefeat: fits,
        itemsToConsume: [],
        nextInventory,
        exceedsCapacity: !fits,
        isFreeUnTransform: true
      };
    }

    const selectionMatches =
      selectedItemTypes === null ||
      Array.from(new Set(retReqs)).every(t => selectedItemTypes.includes(t));

    if (!selectionMatches) {
      return {
        canDefeat: false,
        itemsToConsume: [],
        nextInventory: [...inventory],
        exceedsCapacity: false,
        isFreeUnTransform: false
      };
    }

    const retConsumed = consumeRequiredItems(inventory, retReqs);
    if (!retConsumed) {
      return {
        canDefeat: false,
        itemsToConsume: [],
        nextInventory: [...inventory],
        exceedsCapacity: false,
        isFreeUnTransform: false
      };
    }

    const { fits, nextInventory } = canFitInInventory(inventory, retConsumed.consumed, entity.reward ?? null, state.maxUnique, rewardCount);
    return {
      canDefeat: Boolean(fits),
      itemsToConsume: retConsumed.consumed,
      nextInventory,
      exceedsCapacity: !fits,
      isFreeUnTransform: false
    };
  }

  const requires = entity.requires || [];
  const keepSet = new Set(entity.keepRequires || []);
  let matched = false;
  let itemsToConsume: string[] = [];

  if (entity.reqType === 'AND') {
    const selectionMatches =
      selectedItemTypes === null ||
      requires.length === 0 ||
      Array.from(new Set(requires)).every(t => selectedItemTypes.includes(t));

    if (selectionMatches) {
      const result = consumeRequiredItems(inventory, requires);
      if (result) {
        matched = true;
        itemsToConsume = result.consumed.filter(id => !keepSet.has(id));
      }
    }
  } else {
    // OR requirement: prefer an item explicitly selected by the user
    for (const req of requires) {
      const isSelected = selectedItemTypes === null || selectedItemTypes.includes(req);
      if (isSelected && inventory.includes(req)) {
        matched = true;
        itemsToConsume = keepSet.has(req) ? [] : [req];
        break;
      }
    }
  }

  if (!matched) {
    return {
      canDefeat: false,
      itemsToConsume: [],
      nextInventory: [...inventory],
      exceedsCapacity: false,
      isFreeUnTransform: false
    };
  }

  const { fits, nextInventory } = canFitInInventory(inventory, itemsToConsume, entity.reward ?? null, state.maxUnique, rewardCount);
  return {
    canDefeat: Boolean(fits),
    itemsToConsume,
    nextInventory,
    exceedsCapacity: !fits,
    isFreeUnTransform: false
  };
}

/**
 * Checks whether an entity adheres to universal domain trading rules:
 * An entity must NEVER ask for the item it is guarding / offering as a reward, unless it is a declared
 * false-profit trap (`isFalseProfit`) that also costs something else and pays back no more than it charged.
 */
export function isValidEntityTrade(
  entity: Pick<PuzzleEntity, 'reward' | 'requires' | 'reqType' | 'rewardCount' | 'isFalseProfit'> | null | undefined
): boolean {
  if (!entity) return true;
  if (!entity.reward) return true;
  if (!Array.isArray(entity.requires) || entity.requires.length === 0) return true;
  const charged = entity.requires.filter(req => req === entity.reward).length;
  if (charged === 0) return true;
  return (
    Boolean(entity.isFalseProfit) &&
    entity.reqType === 'AND' &&
    entity.requires.length > charged &&
    (entity.rewardCount ?? 1) <= charged
  );
}

/**
 * Universal Level Builder Sanitizer:
 * Enforces across all current and future levels that no entity asks for the item it guards / rewards.
 * If a violation is found, it replaces the conflicting requirement with a valid alternative
 * from the entity's allowed requirements or available items in the level.
 */
export function sanitizePuzzleEntities<T extends AbstractPuzzleEntity>(
  entities: T[],
  levelItems: ReadonlyArray<ItemDefinition | string> = []
): T[] {
  if (!Array.isArray(entities)) return entities;

  const standardItemIds = getStandardItemIds(levelItems);

  return entities.map(entity => {
    if (!entity) return entity;

    let patchedEntity: T = entity;
    if (!entity.isGoal && (!entity.emoji || !entity.name)) {
      const itemKey = typeof entity.isPreset === 'string' ? entity.isPreset : entity.reward;
      const matchedItem = itemKey
        ? (levelItems || []).find((i): i is ItemDefinition => typeof i === 'object' && i !== null && i.id === itemKey)
        : null;
      if (matchedItem) {
        patchedEntity = {
          ...entity,
          emoji: entity.emoji || matchedItem.emoji,
          name: entity.name || matchedItem.name
        };
      }
    }

    if (!patchedEntity.reward || !Array.isArray(patchedEntity.requires) || patchedEntity.requires.length === 0) {
      return patchedEntity;
    }

    if (isValidEntityTrade(patchedEntity)) {
      return patchedEntity;
    }

    // Violation found: entity asks for the item it guards / rewards!
    recordRepair('trade_requirement_replaced');
    const filteredReqs = patchedEntity.requires.filter(req => req !== patchedEntity.reward);
    if (filteredReqs.length > 0) {
      return {
        ...patchedEntity,
        requires: filteredReqs
      };
    }

    const replacement = pickValidReplacementReq(
      patchedEntity.reward,
      patchedEntity.allowedReqs || [],
      standardItemIds
    );

    return {
      ...patchedEntity,
      requires: [replacement]
    };
  });
}

/**
 * Returns updated list of unlocked zones after defeating `entity`.
 */
export function computeUnlockedZones(
  unlockedZones: readonly number[],
  entity: Pick<PuzzleEntity, 'unlocksZones' | 'unlocksZone' | 'isGatekeeper' | 'zone'> | null | undefined
): number[] {
  if (!entity) return [...unlockedZones];
  const newZones = Array.isArray(entity.unlocksZones)
    ? entity.unlocksZones
    : (entity.unlocksZone !== undefined ? [entity.unlocksZone] : []);
  if (!entity.isGatekeeper && newZones.length === 0) return [...unlockedZones];
  const combined = [...unlockedZones, ...newZones];
  if (entity.zone !== undefined) combined.push(entity.zone);
  return Array.from(new Set(combined));
}

/**
 * Validates that entities in the level maintain sufficient clearance:
 * 1. Minimum distance between distinct entities in the same zone.
 * 2. Minimum clearance from cave walls (if caveWallVertices or wallPolylines provided).
 */
export function validateEntitySpacing(
  entities: ReadonlyArray<Partial<PuzzleEntity> & Point2D> | null | undefined,
  options: SpacingValidationOptions = {}
): SpacingValidationResult {
  const {
    minEntityDistance = 8,
    caveWallVertices = null,
    wallPolylines = null,
    minWallMargin = 4.5,
    checkAllPairs = false
  } = options;
  const violations: SpacingViolation[] = [];

  if (!Array.isArray(entities)) return { isValid: true, violations: [] };

  // 1. Check pairwise entity distance within the same zone (or all pairs when checkAllPairs=true)
  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      const a = entities[i];
      const b = entities[j];
      if (!checkAllPairs && a.zone !== b.zone) continue;
      if (a.isGatekeeper || b.isGatekeeper) continue;
      if (a.isTreasure && b.isTreasure) continue;

      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist < minEntityDistance) {
        violations.push({
          type: 'ENTITY_DISTANCE',
          entityA: a.id || `${a.x}_${a.y}`,
          entityB: b.id || `${b.x}_${b.y}`,
          zone: a.zone ?? 0,
          distance: dist,
          required: minEntityDistance
        });
      }
    }
  }

  // 2. Check wall clearance if cave vertices or extracted wallPolylines are provided
  if (caveWallVertices || (Array.isArray(wallPolylines) && wallPolylines.length > 0)) {
    const polyEntries: Array<{ pts: readonly Point2D[]; closed: boolean }> = [];
    if (caveWallVertices) {
      if (caveWallVertices.leftWall) polyEntries.push({ pts: caveWallVertices.leftWall, closed: false });
      if (caveWallVertices.rightWall) polyEntries.push({ pts: caveWallVertices.rightWall, closed: false });
      if (caveWallVertices.centralPillar) polyEntries.push({ pts: caveWallVertices.centralPillar, closed: true });
    }
    if (Array.isArray(wallPolylines)) {
      for (const wp of wallPolylines) {
        const normalized = normalizeWallPolyline(wp);
        if (normalized) {
          polyEntries.push({ pts: normalized.points, closed: normalized.closed });
        }
      }
    }

    entities.forEach(ent => {
      if (ent.isGatekeeper) return;
      for (const entry of polyEntries) {
        const d = minDistToPolyline(ent, entry.pts, entry.closed);
        if (d < minWallMargin) {
          violations.push({
            type: 'WALL_CLEARANCE',
            entityId: ent.id || `${ent.x}_${ent.y}`,
            zone: ent.zone ?? 0,
            distance: d,
            required: minWallMargin
          });
          break;
        }
      }
    });
  }

  return {
    isValid: violations.length === 0,
    violations
  };
}

export const MAX_VISUAL_FLYING_ITEMS = 7;

export interface FlyingRewardBurstInput {
  itemId?: string;
  spriteSrc?: string;
  emoji: string;
  x: number;
  y: number;
  count?: number;
  zIndex?: number;
  burstId?: number;
}

/**
 * Builds staggered flying-loot entries for multi-item rewards so players immediately
 * perceive receiving multiple copies (capped visually to avoid clutter).
 */
export function buildFlyingRewardBurst(input: FlyingRewardBurstInput): {
  items: FlyingItemState[];
  maxDelayMs: number;
} {
  const safeCount = Math.max(1, Math.floor(Number(input.count) || 1));
  const visualCount = Math.min(safeCount, MAX_VISUAL_FLYING_ITEMS);
  if (visualCount === 1) {
    return {
      items: [
        {
          itemId: input.itemId,
          spriteSrc: input.spriteSrc,
          emoji: input.emoji,
          x: input.x,
          y: input.y,
          zIndex: input.zIndex
        }
      ],
      maxDelayMs: 0
    };
  }

  const stepMs = Math.min(135, Math.floor(380 / (visualCount - 1)));
  const fanOffsetsX = [0, -16, 16, -9, 9, -20, 20];
  const fanOffsetsY = [0, -5, -3, -8, 2, -6, 4];

  const items: FlyingItemState[] = Array.from({ length: visualCount }, (_, idx) => ({
    itemId: input.itemId,
    spriteSrc: input.spriteSrc,
    emoji: input.emoji,
    x: input.x,
    y: input.y,
    zIndex: (input.zIndex || 90) + idx,
    delay: idx * stepMs,
    offsetX: fanOffsetsX[idx % fanOffsetsX.length],
    offsetY: fanOffsetsY[idx % fanOffsetsY.length],
    burstId: input.burstId
  }));

  return {
    items,
    maxDelayMs: (visualCount - 1) * stepMs
  };
}
