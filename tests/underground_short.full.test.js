// Slow because these settings are off the presets, so they need Underground puzzles of their own (up to 0.6 s each).
import { describe, expect, it } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { findSillyFreeItemPairs } from '../src/logic/antiSilliness.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { isValidEntityTrade } from '../src/logic/rules.ts';

describe('Short Underground puzzles', () => {
  // Custom settings of 5 steps or fewer used to fail outright or throw most candidates away.
  it.each([3, 4, 5])('Underground with %i steps is built at the first attempt', targetSteps => {
    const level = LEVEL_REGISTRY.underground;
    for (const pickaxeSurplus of [0, 1, 2]) {
      const settings = { targetSteps, numDiggers: 1, decoyCount: 1, pickaxeSurplus, torchRadius: 50 };
      for (let k = 0; k < 3; k++) {
        const puzzle = generateLevelPuzzle(level, targetSteps, 1, `short-${k}`, settings);
        expect(puzzle, `surplus ${pickaxeSurplus}, seed ${k}`).toBeTruthy();
        expect(puzzle.diagnostics.generation).toMatchObject({ attempts: 1, rejectedSolves: 0 });
        expect(findSillyFreeItemPairs(puzzle.puzzleEntities, level)).toEqual([]);
        expect(puzzle.puzzleEntities.filter(
          e => !isValidEntityTrade(e) || (e.reward && e.requires?.includes(e.reward))
        )).toEqual([]);
        const sellers = puzzle.puzzleEntities.filter(e => !e.isPreset && !e.isGatekeeper && e.reward === 'mushroom');
        expect(sellers).toEqual([]);
      }
    }
  }, 30000);
});
