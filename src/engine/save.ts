/**
 * Save/load of `GameState` (docs/HEADLESS_ENGINE_PLAN.md §2.1). A save stores the engine state without the
 * puzzle (the save file carries the puzzle, or its seed and settings, once); loading rebuilds the full
 * `GameState` from it. `src/logic/saveState.ts` wraps this in the `SavePayload` file format and migrates
 * older files.
 */
import type { LevelDefinition, PuzzleData, SavedGameState } from '../types/index.ts';
import { createGameState } from './state.ts';
import type { GameState } from './types.ts';

/** The engine state as stored in a save file (no puzzle, level id, seed or settings). */
export function serializeGameState(state: GameState): SavedGameState {
  return {
    inventory: [...state.inventory],
    campItems: state.campItems.map(ci => ({ ...ci })),
    defeated: [...state.defeated],
    unlockedZones: [...state.unlockedZones],
    hero: { ...state.hero },
    levelState: structuredClone(state.levelState),
    rng: { ...state.rng },
    uidCounter: state.uidCounter,
    clockMs: state.clockMs,
    status: state.status,
    outcome: state.outcome
  };
}

const ENGINE_UID = /^engine_(\d+)$/;

/** The highest engine-minted uid number among `campItems` (so a restored game never mints one twice). */
function highestEngineUid(saved: SavedGameState): number {
  let max = 0;
  for (const ci of saved.campItems ?? []) {
    const m = typeof ci.uid === 'string' ? ENGINE_UID.exec(ci.uid) : null;
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

/** Rebuilds a `GameState` for `puzzle` on `level` from a saved engine state. */
export function restoreGameState(
  level: LevelDefinition,
  puzzle: PuzzleData,
  saved: SavedGameState,
  meta: { seed?: string | number | null; settings?: Record<string, unknown> | null } = {}
): GameState {
  return createGameState(level, puzzle, {
    seed: meta.seed,
    settings: meta.settings,
    inventory: saved.inventory ?? puzzle.startItems ?? [],
    campItems: saved.campItems ?? [],
    defeated: saved.defeated ?? [],
    unlockedZones: saved.unlockedZones ?? [1],
    hero: saved.hero,
    form: saved.hero?.form,
    levelState: saved.levelState ?? {},
    rng: saved.rng,
    uidCounter: Math.max(saved.uidCounter ?? 0, highestEngineUid(saved)),
    clockMs: saved.clockMs,
    status: saved.status,
    outcome: saved.outcome
  });
}
