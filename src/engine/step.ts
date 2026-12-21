/**
 * The engine's entry points: `step(state, action)` and `tick(state, dtMs)` (§2.1). Pure and deterministic:
 * the input state is never modified, and the same state + action always gives the same result.
 */
import { resolveLevelRules } from '../levels/rulesRegistry.ts';
import type { LevelDefinition } from '../types/index.ts';
import { stepWithLevel } from './kernel.ts';
import { unchanged } from './results.ts';
import { getLevelDefinition } from './state.ts';
import type { Action, GameState, StepOptions, StepResult } from './types.ts';

/**
 * Applies `action` to `state`. `level` defaults to the registered logic definition of `state.levelId`
 * (pass the View's level object when it has one, so both always agree).
 * Pass `options: { abstract: true }` for geometry-free solver search (§2.5).
 */
export function step(
  state: GameState,
  action: Action,
  level: LevelDefinition = getLevelDefinition(state.levelId),
  options?: StepOptions
): StepResult {
  return stepWithLevel(state, action, level, options);
}

/** Advances simulated time (Phases 4–5). */
export function tick(state: GameState, dtMs: number, level: LevelDefinition = getLevelDefinition(state.levelId)): StepResult {
  const rules = resolveLevelRules(level);
  const advanced: GameState = { ...state, clockMs: state.clockMs + Math.max(0, dtMs) };
  if (rules.tick) return rules.tick(advanced, dtMs, { level, rules });
  return unchanged(advanced);
}
