/**
 * The engine's entry points: `step(state, action)` and `tick(state, dtMs)` (§2.1). Pure and deterministic:
 * the input state is never modified, and the same state + action always gives the same result.
 */
import { getLevelRules } from '../levels/rulesRegistry.ts';
import type { LevelDefinition } from '../types/index.ts';
import { chestStore, chestTake, dropItem, goToCamp, pickUpItem } from './camp.ts';
import { interact } from './interact.ts';
import { rejectWith, unchanged } from './results.ts';
import { getLevelDefinition } from './state.ts';
import type {
  Action,
  ChestAction,
  DropItemAction,
  GameState,
  GoToCampAction,
  InteractAction,
  LevelAction,
  LevelRules,
  PickUpItemAction,
  StepResult
} from './types.ts';

/**
 * Applies `action` to `state`. `level` defaults to the registered logic definition of `state.levelId`
 * (pass the View's level object when it has one, so both always agree).
 */
export function step(state: GameState, action: Action, level: LevelDefinition = getLevelDefinition(state.levelId)): StepResult {
  if (state.status !== 'playing') return rejectWith(state, 'game_over');
  const rules = getLevelRules(level.id);
  const ctx = { level, rules };
  const refusal = rules.beforeAction?.(state, action, ctx);
  if (refusal) return rejectWith(state, refusal.reason, refusal.entityId);
  const result = applyAction(state, action, level, rules);
  return rules.afterAction ? rules.afterAction(state, action, result, ctx) : result;
}

function applyAction(state: GameState, action: Action, level: LevelDefinition, rules: LevelRules): StepResult {
  switch (action.type) {
    case 'interact':
      return interact(state, action as InteractAction, level, rules);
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
  if (handler) return handler(state, action as LevelAction, { level, rules });
  return rejectWith(state, 'unsupported');
}

/** Advances simulated time (time-based mechanics arrive with Phases 4–5). */
export function tick(state: GameState, dtMs: number, level: LevelDefinition = getLevelDefinition(state.levelId)): StepResult {
  const rules = getLevelRules(level.id);
  const advanced: GameState = { ...state, clockMs: state.clockMs + Math.max(0, dtMs) };
  if (rules.tick) return rules.tick(advanced, dtMs, { level, rules });
  return unchanged(advanced);
}
