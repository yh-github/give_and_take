/**
 * `legalActions(state, level?, options?)` (§2.1): enumerates the actions valid from `state` under the
 * engine's rules. Used by the solver (in abstract mode), fuzzers, hint systems and replay tools.
 */
import type { LevelDefinition } from '../types/index.ts';
import { legalActionsWithLevel } from './kernel.ts';
import { getLevelDefinition } from './state.ts';
import type { Action, GameState, LegalActionsOptions } from './types.ts';

export function legalActions(
  state: GameState,
  level: LevelDefinition = getLevelDefinition(state.levelId),
  options?: LegalActionsOptions
): Action[] {
  return legalActionsWithLevel(state, level, options);
}
