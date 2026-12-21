// Phase 6 extended certification test (docs/HEADLESS_ENGINE_PLAN.md):
// generates fresh puzzles across all registered levels and certifies them under live engine rules.
import { describe, it, expect } from 'vitest';
import { replaySolution } from '../src/engine/index.ts';
import LEVEL_LOGIC_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';

const ALL_LEVELS = Object.keys(LEVEL_LOGIC_REGISTRY);

describe('replaySolution full-registry certification', () => {
  it('certifies generated puzzles across all 9 registered levels', () => {
    for (const levelId of ALL_LEVELS) {
      const level = LEVEL_LOGIC_REGISTRY[levelId];
      const puzzle = generateLevelPuzzle(level, 5, 1, `phase6-cert-${levelId}`);
      expect(puzzle, levelId).not.toBeNull();
      const res = replaySolution(level, puzzle, { allowSurfacing: true });
      expect(res.won, `${levelId}: ${res.failure}`).toBe(true);
    }
  });
});
