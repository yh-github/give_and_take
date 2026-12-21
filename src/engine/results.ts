/**
 * Small leaf helpers for building `StepResult`s and working copies. Level rules modules import these (and
 * `types.ts`) only, so there is no import cycle between the engine and `src/levels/*\/rules.ts`.
 */
import type { EngineEvent, GameState, Rejection, RejectReason, StepResult } from './types.ts';

export function rejectWith(state: GameState, reason: RejectReason, entityId?: string): StepResult {
  const rejected: Rejection = entityId === undefined ? { reason } : { reason, entityId };
  return { state, events: [], rejected, undoable: false };
}

export function unchanged(state: GameState): StepResult {
  return { state, events: [], undoable: false };
}

/**
 * Copy-on-write working copy used inside `step`: every top-level array/object is copied, so rules can mutate
 * the copy freely. Nested values (campItems entries, levelState values) must be replaced, never mutated.
 * In `abstract` solver mode, `hero`, `campItems`, and `rng` are untouched and kept by reference.
 */
export function copyState(state: GameState, abstract = false): GameState {
  if (abstract) {
    return {
      ...state,
      hero: { ...state.hero },
      inventory: [...state.inventory],
      defeated: [...state.defeated],
      unlockedZones: [...state.unlockedZones],
      levelState: { ...state.levelState }
    };
  }
  return {
    ...state,
    hero: { ...state.hero },
    inventory: [...state.inventory],
    campItems: [...state.campItems],
    defeated: [...state.defeated],
    unlockedZones: [...state.unlockedZones],
    levelState: { ...state.levelState },
    rng: { ...state.rng }
  };
}

/** Next deterministic uid for an item the engine creates (mutates the working copy `state`). */
export function nextUid(state: GameState): string {
  state.uidCounter += 1;
  return `engine_${state.uidCounter}`;
}

/** Adds `zone` to `zones` (keeping order) unless it is already there. */
export function withZone(zones: readonly number[], zone: number): number[] {
  return zones.includes(zone) ? [...zones] : [...zones, zone];
}

/** Marks the working copy won (once) and records the `Victory` event. */
export function declareVictory(state: GameState, events: EngineEvent[], entityId?: string, outcome?: string): void {
  if (state.status !== 'playing') return;
  state.status = 'won';
  state.outcome = outcome ?? null;
  const event: EngineEvent = { type: 'Victory' };
  if (entityId !== undefined) event.entityId = entityId;
  if (outcome !== undefined) event.outcome = outcome;
  events.push(event);
}
