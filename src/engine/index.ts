/**
 * Headless game engine (docs/HEADLESS_ENGINE_PLAN.md §2). Pure TypeScript: no React, DOM, timers,
 * `Date.now()` or `Math.random()` anywhere under `src/engine/`.
 */
export * from './types.ts';
export { createGameState, getLevelDefinition } from './state.ts';
export { step, tick } from './step.ts';
export { legalActions } from './legalActions.ts';
export { replaySolution, solutionToActions, type ReplayOptions, type ReplayResult } from './replay.ts';
export { LANTERNFISH, planWalkthrough } from './walkthrough.ts';
export {
  applyEngineEvent,
  carriedTo,
  changesItemsOrProgress,
  findEngineEvent,
  hasEngineEvent,
  type EngineEventOf
} from './events.ts';
export { findBlockingGatekeeper, isReverseAccess, planEntityHit, resolveRockSegment } from './interact.ts';
export { campPosOf, isAtCamp } from './camp.ts';
export { popUndo, pushUndo, type UndoEntry, type UndoStack } from './undo.ts';
export { restoreGameState, serializeGameState } from './save.ts';
export { createRngState, nextRandom } from './rng.ts';
export { getLevelRules, resolveLevelRules } from '../levels/rulesRegistry.ts';
export * from './selectors.ts';
