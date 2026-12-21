/**
 * Turns a generator `solution` (SolutionStep[]) into scenario actions, delegating to the engine's
 * shared `solutionToActions` (`src/engine/replay.ts`) so tests and production certification stay identical.
 */
import { solutionToActions } from '../../src/engine/index.ts';
import type { PuzzleData } from '../../src/types/index.ts';
import type { ScenarioStep } from './types.ts';

/** The scenario steps that replay `puzzle.solution`, followed by the finishing click(s) the player needs. */
export function solutionToSteps(levelId: string, puzzle: PuzzleData): ScenarioStep[] {
  return solutionToActions(levelId, puzzle) as ScenarioStep[];
}
