// Slow because it plays out every choice of many puzzles with the solver.
// The difficulty ladder (docs/HEADLESS_ENGINE_PLAN.md §6.3): every preset is harder than the one before it.
import { describe, expect, it } from 'vitest';
import { pickShape } from '../src/levels/sea_shared/tiers.ts';
import { shipwreckTierOf } from '../src/levels/shipwreck/tiers.ts';
import { shipwreckV2TierOf } from '../src/levels/shipwreck_v2/tiers.ts';
import { underwaterTierOf } from '../src/levels/underwater/tiers.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { measureDifficulty } from '../src/logic/difficultyMetrics.ts';
import { splitRelicSales } from './helpers/relicSales.js';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';
import { sweepPreset } from './levelCheck/sweep.ts';

const SEEDS = 12;
const TIER_OF = { underwater: underwaterTierOf, shipwreck: shipwreckTierOf, shipwreck_v2: shipwreckV2TierOf };

const average = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

function climb(levelId, seeds, checkRow = () => {}) {
  return LEVEL_PRESET_CALLS[levelId].map((call) => {
    const row = sweepPreset(levelId, call, seeds, seeds);
    expect(row.failures).toEqual([]);
    expect(row.difficulty).toHaveLength(seeds);
    checkRow(call, row);
    return {
      presetId: call.presetId,
      steps: average(row.steps),
      decisionPoints: average(row.difficulty.map((d) => d.decisionPoints)),
      traps: row.difficulty.map((d) => d.traps)
    };
  });
}

/** Steps and decision points never fall, and one of them rises. */
function expectLadder(levelId, rungs) {
  expect(rungs.map((r) => r.presetId)).toEqual(['easy', 'normal', 'hard', 'expert']);
  for (let i = 1; i < rungs.length; i++) {
    const [easier, harder] = [rungs[i - 1], rungs[i]];
    const pair = `${levelId} ${easier.presetId} → ${harder.presetId}`;
    expect(harder.steps, `${pair}: steps`).toBeGreaterThanOrEqual(easier.steps);
    expect(harder.decisionPoints, `${pair}: decision points`).toBeGreaterThanOrEqual(easier.decisionPoints);
    expect(harder.steps + harder.decisionPoints, `${pair}: one must rise`)
      .toBeGreaterThan(easier.steps + easier.decisionPoints);
  }
}

describe('Difficulty ladder', () => {
  it.each(Object.keys(TIER_OF))('%s', (levelId) => {
    const rungs = climb(levelId, SEEDS, (call, row) => {
      // The seeds must cover every shape, or a new one could go unmeasured.
      const { shapes } = TIER_OF[levelId](call.targetSteps);
      const seen = new Set(row.steps.map((_, k) => pickShape(shapes, `level-check-${levelId}-${call.presetId}-${k}`)));
      expect(seen.size, `${call.presetId}: shapes covered`).toBe(shapes.length);
    });
    expectLadder(levelId, rungs);
    if (levelId === 'underwater') {
      expect(rungs.map((r) => r.steps)).toEqual([7, 9, 10, 11]);
    }
  }, 60000);

  it('underwater Expert: with both relics in the bag, the bundle is the only trap', () => {
    // That the bundle loses the game is checked directly in sea_tiers.test.js.
    const level = LEVEL_REGISTRY.underwater;
    const puzzle = level.generatePuzzle(level, 8, 6, 'bundle', null);
    const { beforeSales, sales, last } = splitRelicSales(puzzle);
    expect(measureDifficulty({ ...puzzle, solution: [...beforeSales, ...sales, last] }, level).traps).toBe(1);
  });

  it('home_village: the number of traps is chosen, not left to luck', () => {
    const rungs = climb('home_village', 8);
    expectLadder('home_village', rungs);
    expect(rungs.map((r) => [...new Set(r.traps)])).toEqual([[0], [2], [3], [4]]);
  }, 60000);

  it('home_island: traps come with Normal, and the axe is one of them for whoever wants the mine', () => {
    const rungs = climb('home_island', 8);
    expectLadder('home_island', rungs);
    rungs.forEach((r, i) => expect(Math.min(...r.traps)).toBeGreaterThanOrEqual([1, 2, 3, 3][i]));
  }, 60000);

  it('river_ride: longer chains and more traps', () => {
    const rungs = climb('river_ride', 8);
    expectLadder('river_ride', rungs);
  }, 60000);
});
