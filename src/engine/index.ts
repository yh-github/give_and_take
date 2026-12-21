/**
 * Headless game engine (docs/HEADLESS_ENGINE_PLAN.md §2). Pure TypeScript: no React, DOM, timers,
 * `Date.now()` or `Math.random()` anywhere under `src/engine/`.
 */
export * from './types.ts';
export { createGameState, getLevelDefinition } from './state.ts';
export { step, tick } from './step.ts';
export { findEngineEvent, hasEngineEvent, type EngineEventOf } from './events.ts';
export { findBlockingGatekeeper, isReverseAccess, planEntityHit, resolveRockSegment } from './interact.ts';
export { createRngState, nextRandom } from './rng.ts';
export { getLevelRules } from '../levels/rulesRegistry.ts';
