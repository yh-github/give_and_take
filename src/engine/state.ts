/**
 * Creating and copying `GameState`s.
 */
import LEVEL_LOGIC_REGISTRY from '../levels/logicRegistry.ts';
import { getLevelRules } from '../levels/rulesRegistry.ts';
import type { LevelDefinition, PuzzleData } from '../types/index.ts';
import { createRngState } from './rng.ts';
import type { GameState, GameStateInit } from './types.ts';

/** The logic-side level definition for `levelId` (throws for an unknown level). */
export function getLevelDefinition(levelId: string): LevelDefinition {
  const level = LEVEL_LOGIC_REGISTRY[levelId];
  if (!level) throw new Error(`Unknown level "${levelId}"`);
  return level;
}

/**
 * A game state for `puzzle` on `level`: a fresh game, or (with `init`) a saved / in-progress one.
 * Arrays are copied; `puzzle` is shared (it is immutable after generation).
 */
export function createGameState(level: LevelDefinition, puzzle: PuzzleData, init: GameStateInit = {}): GameState {
  const rules = getLevelRules(level.id);
  const campPos = puzzle.geometry?.campPos || level.campPos;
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
