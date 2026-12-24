/**
 * Core `interact` rules: clicking an entity with the selected backpack items (trades, gatekeepers, zones,
 * free pickups, crates, multi-phase and segmented rocks, inspection). Built on `src/logic/rules.ts`.
 *
 * Level-specific behaviour comes from the level's `LevelRules` hooks; this file has no level ids.
 * Air is the sea module's `afterAction` (`sea_shared/rules.ts`); time-based catchability is Phase 5. Reachability and light
 * are selectors (`selectors.ts`) the View asks before it dispatches. Movement is instant: the hero is placed at
 * the approach point (or the View's `arrivalPos`) and `HeroMoved` tells the View where to walk.
 */
import { UNDERWATER_INSPECT_MOVES_HERO } from '../constants.ts';
import {
  canFitInInventory,
  computeUnlockedZones,
  evaluateEntityTrade,
  getBrokenRockSegmentIndices,
  getNextPhaseDefeatToken,
  isSegmentedRock,
  isSegmentedRockPassable,
  pickDefaultRockSegmentIndex
} from '../logic/rules.ts';
import { computeFloorDropPositions } from '../logic/floorDrops.ts';
import { getUnderwaterInspectRadius, isDivingLevel } from '../logic/underwater.ts';
import type { CampItemState, LevelDefinition, PuzzleEntity } from '../types/index.ts';
import { copyState, declareVictory, nextUid, rejectWith, withZone } from './results.ts';
import type {
  EngineEvent,
  GameState,
  HeroPos,
  InteractAction,
  InteractContext,
  LevelRules,
  StepOptions,
  StepResult
} from './types.ts';

/** `entity` with what it accepts right now (`LevelRules.tradeTerms`). */
export function withTradeTerms(
  state: GameState, entity: PuzzleEntity, rules: LevelRules, selection: readonly string[] = []
): PuzzleEntity {
  const terms = rules.tradeTerms?.(state, entity, selection);
  return terms ? { ...entity, ...terms } : entity;
}

/** A gatekeeper used from the side it already opens. */
export function isReverseAccess(state: GameState, entity: PuzzleEntity): boolean {
  return Boolean(entity.isGatekeeper && entity.unlocksZones && entity.unlocksZones.some(z => state.unlockedZones.includes(z)));
}

/**
 * The gatekeeper standing between the hero and a locked `entity` (nearest in height to the hero), or
 * `entity` itself when there is none. The View points the "locked" alert at it.
 */
export function findBlockingGatekeeper(state: GameState, entity: PuzzleEntity): PuzzleEntity {
  const heroY = state.hero.y;
  const candidates = state.puzzle.puzzleEntities.filter(
    ent =>
      ent.isGatekeeper &&
      !state.defeated.includes(ent.id) &&
      (ent.unlocksZones?.includes(entity.zone) ||
        (ent.zone === entity.zone && ent.unlocksZones?.some(z => state.unlockedZones.includes(z))))
  );
  candidates.sort((a, b) => Math.abs(a.y - heroY) - Math.abs(b.y - heroY));
  return candidates[0] || entity;
}

/** The rock segment a click hits: the clicked one if intact, else a sensible default (-1 = none left). */
export function resolveRockSegment(entity: PuzzleEntity, defeated: readonly string[], segment?: number): number {
  if (!isSegmentedRock(entity)) return -1;
  const broken = getBrokenRockSegmentIndices(entity, defeated);
  if (typeof segment === 'number' && !broken.includes(segment)) return segment;
  return pickDefaultRockSegmentIndex(entity, defeated) ?? -1;
}

/** What hitting `entity` once records, and whether that hit finishes it (phases, segments). */
export function planEntityHit(
  entity: PuzzleEntity,
  defeated: readonly string[],
  segment?: number
): { segmentIndex: number; token: string; isFinal: boolean; reward: string | null; rewardCount: number } {
  if (isSegmentedRock(entity)) {
    const segmentIndex = resolveRockSegment(entity, defeated, segment);
    const token = `${entity.id}#s${segmentIndex}`;
    const spec = entity.rockSegments?.find(s => s.index === segmentIndex) || null;
    return {
      segmentIndex,
      token,
      isFinal: !defeated.includes(entity.id) && isSegmentedRockPassable(entity, [...defeated, token]),
      reward: spec?.reward || null,
      rewardCount: spec?.reward ? 1 : 0
    };
  }
  const token = getNextPhaseDefeatToken(entity, defeated);
  const isFinal = token === entity.id;
  return {
    segmentIndex: -1,
    token,
    isFinal,
    reward: isFinal ? (entity.reward ?? null) : null,
    rewardCount: isFinal ? (entity.rewardCount ?? 1) : 1
  };
}

function unlockZonesFor(ctx: InteractContext): void {
  const { state, entity, events } = ctx;
  if (!(entity.isGatekeeper && entity.unlocksZones)) return;
  const next = computeUnlockedZones(state.unlockedZones, entity);
  for (const zone of next) {
    if (!state.unlockedZones.includes(zone)) {
      state.unlockedZones = withZone(state.unlockedZones, zone);
      events.push({ type: 'ZoneUnlocked', zone, entityId: entity.id });
    }
  }
}

function defeat(ctx: InteractContext, token: string, final: boolean): void {
  if (!ctx.state.defeated.includes(token)) ctx.state.defeated.push(token);
  ctx.events.push({ type: 'EntityDefeated', entityId: ctx.entity.id, token, final });
}

/** Drops `count` × `item` on the floor around the hero, nudged toward `toward` (the loot's source). */
export function dropOnFloor(
  state: GameState,
  level: LevelDefinition,
  rules: LevelRules,
  item: string,
  count: number,
  toward?: { x: number; y: number }
): { at: HeroPos; items: CampItemState[] } {
  const at: HeroPos = { x: state.hero.x, y: state.hero.y, zone: state.hero.zone };
  const items = computeFloorDropPositions({
    count,
    anchor: at,
    toward,
    existing: state.campItems,
    isotropic: Boolean(level.mechanics.useIsotropicCoords),
    corridor: rules.floorDropCorridor ?? null
  }).map(pos => ({ uid: nextUid(state), id: item, x: pos.x, y: pos.y, zone: pos.zone }));
  state.campItems.push(...items);
  return { at, items };
}

function grantOrDrop(ctx: InteractContext, item: string, count: number, canDrop: boolean, toward: { x: number; y: number }): void {
  const { state, entity, events, options } = ctx;
  if (canFitInInventory(state.inventory, [], item, options?.maxUnique, count).fits) {
    for (let i = 0; i < count; i++) state.inventory.push(item);
    events.push({ type: 'ItemsGranted', entityId: entity.id, item, count });
  } else if (canDrop && !options?.abstract) {
    const { at, items } = dropOnFloor(state, ctx.level, ctx.rules, item, count, toward);
    events.push({ type: 'ItemsDropped', entityId: entity.id, item, count, at, items });
  }
}

function win(ctx: InteractContext, outcome?: string): void {
  declareVictory(ctx.state, ctx.events, ctx.entity.id, outcome);
}

export function interact(
  state: GameState,
  action: InteractAction,
  level: LevelDefinition,
  rules: LevelRules,
  options?: StepOptions
): StepResult {
  const { puzzle } = state;
  const isAbstract = Boolean(options?.abstract);
  const maxUnique = options?.maxUnique;
  const listed = options?.entityById?.get(action.entityId) ?? puzzle.puzzleEntities.find(e => e.id === action.entityId);
  if (!listed) return rejectWith(state, 'unknown_entity');
  const selection = action.offer ? (isAbstract ? action.offer : [...action.offer]) : [];
  const entity = withTradeTerms(state, listed, rules, selection);
  if (selection.some(id => !state.inventory.includes(id))) return rejectWith(state, 'not_in_inventory', entity.id);

  const levelRejection = rules.canInteract?.(state, entity, level, options);
  if (levelRejection) return rejectWith(state, levelRejection.reason, levelRejection.entityId);

  if (!rules.ignoresZones && !state.unlockedZones.includes(entity.zone) && !isReverseAccess(state, entity)) {
    const locked = rejectWith(state, 'zone_locked', findBlockingGatekeeper(state, entity).id);
    if (!isAbstract && rules.inspectsAcrossBarrier?.(state, entity, selection)) {
      locked.events = [{ type: 'EntityInspected', entityId: entity.id, walked: false }];
    }
    return locked;
  }

  const segmentedRock = isSegmentedRock(entity);
  const hit = planEntityHit(entity, state.defeated, action.segment);
  if (segmentedRock && hit.segmentIndex < 0) return rejectWith(state, 'already_done', entity.id);
  const segment = segmentedRock ? hit.segmentIndex : undefined;

  const s = copyState(state, isAbstract);
  const events: EngineEvent[] = [];
  const ctx: InteractContext = { level, rules, before: state, state: s, events, entity, selection, options };

  const override = rules.onInteract?.(ctx);
  if (override) return override;

  const tradeEvalEntity = segmentedRock
    ? { ...entity, reward: hit.reward, rewardCount: hit.rewardCount }
    : (hit.isFinal ? entity : { ...entity, reward: null, rewardCount: 1 });
  const tradeResult = evaluateEntityTrade(state.inventory, tradeEvalEntity, selection, {
    isTransformed: state.hero.form === 'merman',
    maxUnique,
    ...rules.tradeState?.(state)
  });

  const entityX = action.entityPos?.x ?? entity.x;
  const entityY = action.entityPos?.y ?? entity.y;
  const isInspectOnly =
    !isAbstract &&
    (!state.defeated.includes(entity.id) || segmentedRock) &&
    !entity.isPreset &&
    !tradeResult.isFreeUnTransform &&
    selection.length === 0 &&
    Boolean(entity.requires && entity.requires.length > 0);
  if (isInspectOnly) {
    const dist = Math.hypot(entityX - state.hero.x, entityY - state.hero.y);
    const freeInspect =
      Boolean(action.inspectInPlace) ||
      Boolean(rules.allowsFreeInspect?.(state, entity)) ||
      ((!isDivingLevel(level) || !UNDERWATER_INSPECT_MOVES_HERO) && dist <= getUnderwaterInspectRadius(state.inventory));
    if (freeInspect) {
      return {
        state,
        events: [{ type: 'EntityInspected', entityId: entity.id, walked: false, ...(segment !== undefined ? { segment } : {}) }],
        undoable: false
      };
    }
  }

  // ── The hero walks to the entity (skipped in abstract solver mode). ──
  // `to` is where the hero heads; `arrivalPos` (when the View has computed the walk) is where it stops.
  if (!isAbstract) {
    const approach = rules.approachPoint?.(state, entity, segment) ?? { x: entityX, y: entityY };
    const arrival = action.arrivalPos ?? { x: approach.x, y: approach.y, zone: entity.zone };
    s.hero = { ...s.hero, x: arrival.x, y: arrival.y, zone: arrival.zone };
    events.push({ type: 'HeroMoved', to: { x: approach.x, y: approach.y, zone: entity.zone }, entityId: entity.id });
  }
  // Loot that does not fit lands between the hero and where it came from.
  const lootSource = {
    x: entity.roamClass && !entity.roamClass.includes('elevator') ? 50 : entityX,
    y: entityY
  };

  const isRock = Boolean(rules.isBreakableRock?.(entity));
  const isSearchableContainer = entity.containerType === 'crate' || entity.containerType === 'mound';
  const accepted = (): StepResult => ({ state: s, events, undoable: true });

  // Already done (or a vent with nothing selected).
  if ((state.defeated.includes(entity.id) && !segmentedRock) || (entity.isVent && selection.length === 0)) {
    if (isSearchableContainer) {
      events.push({ type: 'ContainerOpened', entityId: entity.id, revisit: true, empty: true });
      return { state: s, events, rejected: { reason: 'already_done', entityId: entity.id }, undoable: true };
    }
    events.push({ type: 'EntityRevisited', entityId: entity.id });
    return entity.isVent
      ? { state: s, events, undoable: false }
      : { state: s, events, rejected: { reason: 'already_done', entityId: entity.id }, undoable: false };
  }

  // Free pickups, crates, exits and treasures.
  if (entity.isPreset && !entity.isGatekeeper) {
    const rewardCount = Math.max(1, Number(entity.rewardCount) || 1);
    if (entity.reward) {
      const { fits } = canFitInInventory(s.inventory, [], entity.reward, maxUnique, rewardCount);
      if (!fits && (!isSearchableContainer || isAbstract)) {
        return { state: s, events, rejected: { reason: 'inventory_full', entityId: entity.id }, undoable: false };
      }
    }
    if (entity.isExit) {
      defeat(ctx, entity.id, true);
      win(ctx);
      return accepted();
    }
    if (rules.collectsTreasureHoard && entity.isTreasure) {
      const hoard = puzzle.puzzleEntities.filter(t => t.isTreasure).map(t => t.id);
      s.defeated.push(...hoard);
      events.push({ type: 'TreasureHoardCollected', entityIds: hoard });
      win(ctx);
      return accepted();
    }
    if (entity.reward) {
      if (isSearchableContainer) events.push({ type: 'ContainerOpened', entityId: entity.id, revisit: false, empty: false });
      if (!entity.isVent && !entity.isRepeatable) {
        defeat(ctx, entity.id, true);
        if (level.mechanics.isVertical && entity.isTreasure) {
          const treasures = puzzle.puzzleEntities.filter(t => t.isTreasure);
          if (treasures.every(t => s.defeated.includes(t.id))) win(ctx);
        }
      }
      grantOrDrop(ctx, entity.reward, rewardCount, isSearchableContainer && !isAbstract, lootSource);
      return accepted();
    }
    if (isSearchableContainer) {
      events.push({ type: 'ContainerOpened', entityId: entity.id, revisit: false, empty: true });
      return accepted();
    }
    if (!entity.isVent) defeat(ctx, entity.id, true);
    return accepted();
  }

  // Walk up to read the requirement bubble.
  if (isInspectOnly) {
    events.push({ type: 'EntityInspected', entityId: entity.id, walked: true, ...(segment !== undefined ? { segment } : {}) });
    return accepted();
  }

  const autoDropRockReward = Boolean(
    !isAbstract && (segmentedRock || isRock) && tradeResult.exceedsCapacity && tradeResult.itemsToConsume.length > 0
  );
  if (tradeResult.exceedsCapacity && !autoDropRockReward) {
    return { state: s, events, rejected: { reason: 'inventory_full', entityId: entity.id }, undoable: false };
  }
  if (!(tradeResult.canDefeat || autoDropRockReward)) {
    return { state: s, events, rejected: { reason: 'requirements_unmet', entityId: entity.id }, undoable: false };
  }
  const levelRefusal = rules.beforeTrade?.(ctx);
  if (levelRefusal) return { state: s, events, rejected: levelRefusal, undoable: false };

  // ── The trade happens. ──
  for (const item of tradeResult.itemsToConsume) {
    const idx = s.inventory.indexOf(item);
    if (idx > -1) s.inventory.splice(idx, 1);
  }
  events.push({ type: 'ItemsConsumed', entityId: entity.id, items: [...tradeResult.itemsToConsume] });
  rules.onTradeAccepted?.(ctx);

  if (segmentedRock) {
    defeat(ctx, hit.token, false);
    events.push({ type: 'RockSegmentBroken', entityId: entity.id, index: hit.segmentIndex, opensGap: hit.isFinal });
    if (hit.isFinal) {
      defeat(ctx, entity.id, true);
      unlockZonesFor(ctx);
    }
    if (hit.reward) grantOrDrop(ctx, hit.reward, 1, !isAbstract, lootSource);
    return accepted();
  }

  if (!hit.isFinal) {
    defeat(ctx, hit.token, false);
    return accepted();
  }

  const keepsEntity = Boolean(entity.isRepeatable) || Boolean(rules.keepsEntityAfterTrade?.(s, entity));
  if (!keepsEntity) {
    defeat(ctx, entity.id, true);
    unlockZonesFor(ctx);
  }
  if (entity.reward) {
    grantOrDrop(ctx, entity.reward, Math.max(1, Number(entity.rewardCount) || 1), isRock && !isAbstract, lootSource);
  }
  rules.afterTrade?.(ctx);
  const defaultWin = entity.id === puzzle.goalEntityId;
  if (rules.isVictory ? rules.isVictory(s, entity, defaultWin) : defaultWin) {
    win(ctx, rules.victoryOutcome?.(s, entity));
  }
  return accepted();
}
