// The first seeds of every preset. More seeds of the same checks: generation_seeds.full.test.js.
import { describe, expect, it } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { isValidEntityTrade, sanitizePuzzleEntities } from '../src/logic/rules.ts';
import { buildHomeVillageLayout, buildHomeVillageNodes } from '../src/levels/home_village/data.ts';
import { RIVER_KNOB_DEFS } from '../src/levels/home_village/presets.ts';
import {
  expectCoinTrap,
  expectFirstTry,
  expectNoSillyPairs,
  expectPortalStones,
  expectWalkthroughsWin,
  FIRST_TRY,
  firstSeeds,
  PORTAL_STONES,
  presetsOf,
  WALKTHROUGH_PRESETS
} from './helpers/generationChecks.js';

const SEEDS = firstSeeds(3);

describe('False-profit trades', () => {
  const trap = { id: 't', zone: 3, requires: ['pearl', 'doubloon'], reqType: 'AND', reward: 'doubloon', isFalseProfit: true };

  it('may ask for the item they give only when declared, costing something else, and never paying a profit', () => {
    expect(isValidEntityTrade(trap)).toBe(true);
    expect(isValidEntityTrade({ ...trap, isFalseProfit: undefined })).toBe(false);
    expect(isValidEntityTrade({ ...trap, rewardCount: 2 })).toBe(false);
    expect(isValidEntityTrade({ ...trap, reqType: 'OR' })).toBe(false);
    expect(isValidEntityTrade({ ...trap, requires: ['doubloon'] })).toBe(false);
    expect(sanitizePuzzleEntities([trap], [])[0].requires).toEqual(['pearl', 'doubloon']);
  });

  // On puzzles the next tests generate anyway.
  it.each([['hard', 96], ['expert', 217]])('Under the Sea %s, seed %i: the coin trap takes a relic and gains no coins', expectCoinTrap);
});

describe('Generators satisfy their constraints without retrying', () => {
  // Crowded seabeds where the mounds had no spot away from the doubloon buyers, so the puzzle was regenerated.
  it.each([['hard', 96], ['hard', 172], ['hard', 410], ['expert', 217]])('Under the Sea %s, seed %i', (presetId, k) => {
    expectFirstTry('underwater', presetId, [k]);
    expectNoSillyPairs('underwater', presetId, [k]);
  });

  it.each(presetsOf('shipwreck_v2', 'easy'))('Ship Wreck v2 %s', presetId => {
    expectFirstTry('shipwreck_v2', presetId, SEEDS);
    expectNoSillyPairs('shipwreck_v2', presetId, SEEDS);
  });

  it.each(presetsOf('home_village'))('Home Village %s', presetId => {
    expectFirstTry('home_village', presetId, SEEDS);
  });

  it('Home Village: every steps setting the slider offers is honoured', () => {
    const { min, max } = RIVER_KNOB_DEFS.targetSteps;
    for (let steps = min; steps <= max; steps++) {
      const puzzle = generateLevelPuzzle(LEVEL_REGISTRY.home_village, steps, 0, `slider-${steps}`, null);
      expect(puzzle.steps, `setting ${steps}`).toBe(steps + 1);
      expect(puzzle.diagnostics.generation, `setting ${steps}`).toMatchObject(FIRST_TRY);
    }
  });

  // The portal stones: same-shape look-alikes, which only light tells apart, are for Hard and Expert.
  it.each(PORTAL_STONES)('Ninja Garden %s, with %i portal stones and %i-%i look-alikes', (presetId, stoneCount, min, max) => {
    expectFirstTry('ninja_garden', presetId, SEEDS);
    expectPortalStones(presetId, stoneCount, min, max, SEEDS);
  });

  it('Home Village keeps its fixed spots apart at every size', () => {
    for (const steps of [8, 10, 12, 14]) {
      const layout = buildHomeVillageLayout(steps);
      const nodes = buildHomeVillageNodes(layout);
      const spots = [...nodes.northTreeNodes, ...nodes.northTraderNodes, ...nodes.northForageNodes, nodes.raftGoalNode];
      spots.forEach((a, i) => {
        for (const b of spots.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, (a.y - b.y) * layout.screens), `${steps}: ${a.x} / ${b.x}`).toBeGreaterThanOrEqual(8);
        }
      });
    }
  });
});

// The levels that are slow to generate: walkthrough.full.test.js.
describe('"Show Solution" wins every generated puzzle', () => {
  it.each(WALKTHROUGH_PRESETS)('%s %s', (levelId, presetId) => {
    expectWalkthroughsWin(levelId, presetId, SEEDS);
  });
});
