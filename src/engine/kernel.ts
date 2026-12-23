/**
 * Cycle-free engine kernel (no `logicRegistry.ts` import). Used by `src/logic/solver.ts` and
 * `src/engine/replay.ts`, while the public wrappers (`state.ts`, `step.ts`, `legalActions.ts`)
 * add the default `getLevelDefinition(state.levelId)` lookup.
 */
import { MAX_UNIQUE_ITEMS } from '../constants.ts';
import { resolveLevelRules } from '../levels/rulesRegistry.ts';
import { uniqueCount } from '../logic/navigation.ts';
import {
  canFitInInventory,
  consumeRequiredItems,
  evaluateEntityTrade,
  isSectionedPortal,
  isSegmentedRock
} from '../logic/rules.ts';
import type { LevelDefinition, PuzzleData, PuzzleEntity } from '../types/index.ts';
import { chestStore, chestTake, dropItem, goToCamp, pickUpItem } from './camp.ts';
import { interact, planEntityHit, withTradeTerms } from './interact.ts';
import { rejectWith, unchanged } from './results.ts';
import { createRngState } from './rng.ts';
import type {
  Action,
  ChestAction,
  DropItemAction,
  GameState,
  GameStateInit,
  GoToCampAction,
  HeroAtAction,
  InteractAction,
  LegalActionsOptions,
  LevelAction,
  LevelRules,
  PickUpItemAction,
  StepOptions,
  StepResult
} from './types.ts';

const uniqueStrings = (items: readonly string[]): string[] => Array.from(new Set(items));

function isReverseAccessSet(entity: PuzzleEntity, unlockedZones: ReadonlySet<number>): boolean {
  return Boolean(
    entity.isGatekeeper &&
      entity.unlocksZones &&
      entity.unlocksZones.some(z => unlockedZones.has(z))
  );
}

/** Creates a `GameState` when the caller already has `level` (no registry import). */
export function createGameStateWithLevel(
  level: LevelDefinition,
  puzzle: PuzzleData,
  init: GameStateInit = {}
): GameState {
  const rules = resolveLevelRules(level);
  const campPos = puzzle.geometry?.campPos || level.campPos || { x: 50, y: 16 };
  const form = init.form ?? (level.mechanics.startsTransformed ? 'merman' : 'human');
  const seed = init.seed !== undefined ? init.seed : (puzzle.seed ?? null);
  return {
    levelId: level.id,
    seed,
    settings: { ...((init.settings ?? puzzle.settings ?? {}) as Record<string, unknown>) },
    puzzle,
    hero: init.hero
      ? { x: init.hero.x, y: init.hero.y, zone: init.hero.zone ?? 1, form }
      : { x: campPos.x, y: campPos.y, zone: 1, form },
    inventory: [...(init.inventory ?? puzzle.startItems ?? [])],
    campItems: (init.campItems ?? []).map(ci => ({ ...ci })),
    defeated: [...(init.defeated ?? [])],
    unlockedZones: [...(init.unlockedZones ?? [1])],
    levelState: rules.initLevelState ? rules.initLevelState(puzzle, level, init.levelState ?? {}) : {},
    rng: init.rng ? { ...init.rng } : createRngState(seed),
    uidCounter: init.uidCounter ?? 0,
    clockMs: init.clockMs ?? 0,
    status: init.status ?? 'playing',
    outcome: init.outcome ?? null
  };
}

/** Applies `action` to `state` with an explicit `level` (no registry import). */
export function stepWithLevel(
  state: GameState,
  action: Action,
  level: LevelDefinition,
  options?: StepOptions
): StepResult {
  if (!options?.abstract && state.status !== 'playing') return rejectWith(state, 'game_over');
  // Where the hero stands is a fact, not a move: no level rule can refuse it or charge for it.
  if (action.type === 'heroAt') return heroAt(state, action as HeroAtAction);
  const rules = options?.rules ?? resolveLevelRules(level);
  const ctx = { level, rules, options };
  if (!options?.abstract) {
    const refusal = rules.beforeAction?.(state, action, ctx);
    if (refusal) return rejectWith(state, refusal.reason, refusal.entityId);
  }
  const result = applyAction(state, action, level, rules, options);
  return !options?.abstract && rules.afterAction ? rules.afterAction(state, action, result, ctx) : result;
}

function heroAt(state: GameState, { x, y, zone }: HeroAtAction): StepResult {
  if (![x, y, zone].every(Number.isFinite)) return rejectWith(state, 'unsupported');
  const { hero } = state;
  if (hero.x === x && hero.y === y && hero.zone === zone) return unchanged(state);
  return unchanged({ ...state, hero: { ...hero, x, y, zone } });
}

function applyAction(
  state: GameState,
  action: Action,
  level: LevelDefinition,
  rules: LevelRules,
  options?: StepOptions
): StepResult {
  switch (action.type) {
    case 'interact':
      return interact(state, action as InteractAction, level, rules, options);
    case 'goToCamp':
      return goToCamp(state, action as GoToCampAction, level);
    case 'chestStore':
      return chestStore(state, action as ChestAction, level);
    case 'chestTake':
      return chestTake(state, action as ChestAction, level);
    case 'pickUpItem':
      return pickUpItem(state, action as PickUpItemAction);
    case 'dropItem':
      return dropItem(state, action as DropItemAction, level, rules);
  }
  const handler = rules.actions?.[action.type];
  if (handler) return handler(state, action as LevelAction, { level, rules, options });
  return rejectWith(state, 'unsupported');
}

/** Enumerates every action accepted by `stepWithLevel` from `state` (no registry import). */
export function legalActionsWithLevel(
  state: GameState,
  level: LevelDefinition,
  options?: LegalActionsOptions
): Action[] {
  const isAbstract = Boolean(options?.abstract);
  if (!isAbstract && state.status !== 'playing') return [];

  const rules = options?.rules ?? resolveLevelRules(level);
  if (!isAbstract && state.levelState.outOfAir) {
    const uniqueInv = uniqueStrings(state.inventory);
    return [
      { type: 'confirmOutOfAir', keep: null },
      ...uniqueInv.map(keep => ({ type: 'confirmOutOfAir', keep }))
    ];
  }

  const maxUnique = options?.maxUnique;
  const effectiveMax = maxUnique ?? MAX_UNIQUE_ITEMS;
  const stepOpts: StepOptions = isAbstract
    ? { abstract: true, maxUnique, entityById: options?.entityById, rules }
    : { maxUnique, entityById: options?.entityById, rules };
  const entities = options?.entities ?? state.puzzle.puzzleEntities;
  const defeatedSet = options?.defeatedSet ?? new Set(state.defeated);
  const unlockedZonesSet = options?.unlockedZonesSet ?? new Set(state.unlockedZones);

  const actions: Action[] = rules.legalActions ? [...rules.legalActions(state, level, options)] : [];
  const tradeStateBase = rules.tradeState
    ? {
        isTransformed: state.hero.form === 'merman',
        maxUnique,
        ...rules.tradeState(state)
      }
    : {
        isTransformed: state.hero.form === 'merman',
        maxUnique
      };

  const invSet = new Set(state.inventory);
  const hasPickaxe = invSet.has('pickaxe');
  const hasRoom = invSet.size < effectiveMax;

  for (let i = 0; i < entities.length; i++) {
    const entity = withTradeTerms(state, entities[i], rules);
    if (isSectionedPortal(entity)) continue;
    if (rules.canInteract?.(state, entity, level, stepOpts)) continue;
    if (
      !rules.ignoresZones &&
      !unlockedZonesSet.has(entity.zone) &&
      !isReverseAccessSet(entity, unlockedZonesSet)
    ) {
      continue;
    }

    if (isSegmentedRock(entity)) {
      if (!hasPickaxe) continue;
      const segs = entity.rockSegments || [];
      let anyExplicitBroken = false;
      if (defeatedSet.has(entity.id)) {
        for (let sIdx = 0; sIdx < segs.length; sIdx++) {
          if (defeatedSet.has(`${entity.id}#s${segs[sIdx].index}`)) {
            anyExplicitBroken = true;
            break;
          }
        }
        // Legacy full defeat with no #s* tokens: all segments are broken.
        if (!anyExplicitBroken) continue;
      }
      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        if (defeatedSet.has(`${entity.id}#s${seg.index}`)) continue;
        if (
          isAbstract &&
          seg.reward &&
          !invSet.has(seg.reward) &&
          !hasRoom &&
          !canFitInInventory(state.inventory, ['pickaxe'], seg.reward, maxUnique, 1).fits
        ) {
          continue;
        }
        actions.push({ type: 'interact', entityId: entity.id, offer: ['pickaxe'], segment: seg.index });
      }
      continue;
    }

    const isDefeated = defeatedSet.has(entity.id);

    if (entity.isPreset && !entity.isGatekeeper) {
      if (isDefeated && !entity.isRepeatable) continue;
      if (isAbstract && entity.isVent && !entity.reward && !entity.isGoal) continue;
      if (isAbstract && !entity.reward && !entity.isGoal && !entity.isExit && !entity.isTreasure) continue;
      // Live, a crate or mound opens with a full bag too: its loot lands on the floor.
      const dropsLoot = !isAbstract && (entity.containerType === 'crate' || entity.containerType === 'mound');
      if (entity.reward && !invSet.has(entity.reward) && !hasRoom && !dropsLoot) continue;
      if (!isAbstract && entity.isVent) continue;
      actions.push({ type: 'interact', entityId: entity.id, offer: [] });
      continue;
    }

    const isWitchReturnCandidate =
      entity.id === 'sea_witch' &&
      state.hero.form === 'merman' &&
      Boolean(level.mechanics.hasTransformation) &&
      !level.mechanics.startsTransformed &&
      Boolean(state.levelState.hasDeepTreasure) &&
      ((Array.isArray(entity.returnRequires) && entity.returnRequires.length > 0) ||
        state.puzzle.goalEntityId !== 'giant_octopus');
    if (isWitchReturnCandidate) {
      const retReqs = Array.isArray(entity.returnRequires) && entity.returnRequires.length > 0
        ? entity.returnRequires
        : [];
      const consumed = consumeRequiredItems(state.inventory, retReqs);
      if (consumed && uniqueCount(consumed.remaining) <= effectiveMax) {
        actions.push({ type: 'interact', entityId: entity.id, offer: uniqueStrings(retReqs) });
      }
      continue;
    }

    if (isDefeated && !entity.isRepeatable) continue;

    if (!isAbstract && rules.beforeTrade && entity.id === state.puzzle.goalEntityId && rules.sea?.goalWitchCameo) {
      const air = typeof state.levelState.air === 'number' ? state.levelState.air : 20;
      if (state.hero.form === 'human' && air <= 1 + Math.max(0, state.inventory.length - 3)) continue;
    }

    const hit = planEntityHit(entity, state.defeated);
    const tradeEvalEntity = hit.isFinal ? entity : { ...entity, reward: null, rewardCount: 1 };

    if (entity.id === 'sea_witch' && tradeStateBase.hasUnlockedMerman && state.hero.form !== 'merman') {
      const freeCheck = evaluateEntityTrade(state.inventory, tradeEvalEntity, [], tradeStateBase);
      if (freeCheck.canDefeat && freeCheck.isFreeUnTransform) {
        actions.push({ type: 'interact', entityId: entity.id, offer: [] });
        continue;
      }
    }

    const reqs = entity.requires || [];
    if (entity.reqType === 'AND') {
      if (reqs.length === 0) {
        if (evaluateEntityTrade(state.inventory, tradeEvalEntity, [], tradeStateBase).canDefeat) {
          actions.push({ type: 'interact', entityId: entity.id, offer: [] });
        }
      } else {
        let hasAll = true;
        for (let r = 0; r < reqs.length; r++) {
          if (!invSet.has(reqs[r])) {
            hasAll = false;
            break;
          }
        }
        if (!hasAll) continue;
        const offer = reqs.length === 1 ? reqs : uniqueStrings(reqs);
        if (evaluateEntityTrade(state.inventory, tradeEvalEntity, offer, tradeStateBase).canDefeat) {
          actions.push({ type: 'interact', entityId: entity.id, offer: [...offer] });
        }
      }
    } else {
      let seen: Set<string> | null = null;
      for (let r = 0; r < reqs.length; r++) {
        const itemId = reqs[r];
        if (!invSet.has(itemId)) continue;
        if (reqs.length > 1) {
          if (!seen) seen = new Set<string>();
          else if (seen.has(itemId)) continue;
          seen.add(itemId);
        }
        if (evaluateEntityTrade(state.inventory, tradeEvalEntity, [itemId], tradeStateBase).canDefeat) {
          actions.push({ type: 'interact', entityId: entity.id, offer: [itemId] });
        }
      }
    }
  }

  // Terms that change with the state may come with a last word of their own (`beforeTrade`).
  return rules.tradeTerms && rules.beforeTrade
    ? actions.filter(a => a.type !== 'interact' || !stepWithLevel(state, a, level, stepOpts).rejected)
    : actions;
}
