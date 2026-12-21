// Phase 0 safety net (docs/HEADLESS_ENGINE_PLAN.md): replay every frozen fixture's certified solution
// through the scenario runner. Later phases swap the driver; the replay must still end in victory.
import { describe, it, expect } from 'vitest';
import { legacyDriver } from './scenarios/legacyDriver.ts';
import { runScenario } from './scenarios/runner.ts';
import { solutionToSteps } from './scenarios/solutionReplay.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

export const REPLAYED_FIXTURES = ['home_village', 'underground', 'underwater', 'deep_cave', 'shipwreck', 'ninja_garden'];

describe('Frozen fixture solutions replay to victory (legacy driver)', () => {
  for (const levelId of REPLAYED_FIXTURES) {
    it(`${levelId}: every solution step is accepted and the game is won`, () => {
      const puzzle = loadFrozenPuzzle(levelId);
      const steps = solutionToSteps(levelId, puzzle);
      const result = runScenario(
        {
          name: `replay ${levelId}`,
          fixture: { level: levelId, puzzle: 'frozen' },
          actions: steps,
          expect: { status: 'won', outOfAir: false }
        },
        legacyDriver
      );
      expect(result.failures).toEqual([]);
      // Every accepted step is undoable except Moon Gate rotations (handleRotatePortalSection saves no history).
      const rotations = steps.filter(s => s.type === 'rotatePortalStone').length;
      expect(result.final.historyDepth).toBe(steps.length - rotations);
    });

    it(`${levelId}: undoing the whole solution returns to the starting state`, () => {
      const puzzle = loadFrozenPuzzle(levelId);
      const steps = solutionToSteps(levelId, puzzle);
      const undoable = steps.length - steps.filter(s => s.type === 'rotatePortalStone').length;
      const fixture = { level: levelId, puzzle: 'frozen' };
      const start = legacyDriver.observe(legacyDriver.init(fixture, {}));
      const result = runScenario(
        {
          name: `replay+undo ${levelId}`,
          fixture,
          actions: [...steps, ...Array.from({ length: undoable }, () => ({ type: 'undo' }))],
          expect: { historyDepth: 0, status: 'playing' }
        },
        legacyDriver
      );
      expect(result.failures).toEqual([]);
      // Moon Gate rotations are not undo steps, so only placement/ownership is compared there.
      const { portalPlaced: _p, ...finalRest } = result.final;
      const { portalPlaced: _q, ...startRest } = start;
      if (levelId === 'shipwreck') {
        // Known quirk (kept): handleUndo sets hasUnlockedMerman = prev.hasUnlockedMerman || prev.isTransformed,
        // and Ship Wreck starts transformed, so undoing to the start reports true where a fresh game has false.
        // The flag only matters on Under the Sea.
        expect(finalRest.hasUnlockedMerman).toBe(true);
        expect(startRest.hasUnlockedMerman).toBe(false);
        finalRest.hasUnlockedMerman = startRest.hasUnlockedMerman;
      }
      expect(finalRest).toEqual(startRest);
    });
  }
});
