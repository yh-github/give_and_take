/**
 * Creating and looking up `GameState`s.
 */
import LEVEL_LOGIC_REGISTRY from '../levels/logicRegistry.ts';
import type { LevelDefinition, PuzzleData } from '../types/index.ts';
import { createGameStateWithLevel } from './kernel.ts';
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
  return createGameStateWithLevel(level, puzzle, init);
}
