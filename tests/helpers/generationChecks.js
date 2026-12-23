// Checks of generated puzzles that run on 2-3 seeds in `npm test` and on every seed in generation_seeds.full.test.js.
import { expect } from 'vitest';
import LEVEL_REGISTRY from '../../src/levels/logicRegistry.ts';
import { HIDING_SPOTS, STONE_LOOKALIKE_FAMILY } from '../../src/levels/ninja_garden/data.ts';
import { NINJA_GARDEN_PRESETS } from '../../src/levels/ninja_garden/presets.ts';
import { findSillyFreeItemPairs } from '../../src/logic/antiSilliness.ts';
import { measureDifficulty } from '../../src/logic/difficultyMetrics.ts';
import { generateLevelPuzzle } from '../../src/logic/generator.ts';
import { evaluateEntityTrade } from '../../src/logic/rules.ts';
import { LEVEL_PRESET_CALLS } from '../levelCheck/presets.ts';
import { expectWalkthroughWins, WALKTHROUGHS_IN_FULL_SUITE } from './walkthrough.js';

/** The seeds 0 to count - 1. */
export const firstSeeds = count => Array.from({ length: count }, (_, k) => k);

const generated = new Map();
/** The k-th puzzle of a preset, the same as in the Level Checker. Tests share it, so they must not change it. */
export const generate = (levelId, presetId, k) => {
  const { targetSteps, numDiggers, settings } = LEVEL_PRESET_CALLS[levelId].find(c => c.presetId === presetId);
  const seed = `level-check-${levelId}-${presetId}-${k}`;
  if (!generated.has(seed)) {
    generated.set(seed, generateLevelPuzzle(LEVEL_REGISTRY[levelId], targetSteps, numDiggers, seed, settings));
  }
  return generated.get(seed);
};

/** The first candidate was right: nothing was regenerated and the solver rejected nothing. */
export const FIRST_TRY = { attempts: 1, solverCalls: 1, rejectedSolves: 0, wrapperRetries: 0 };

/** Presets of `levelId`, easiest first, without the ones named. */
export const presetsOf = (levelId, ...without) =>
  LEVEL_PRESET_CALLS[levelId].map(call => call.presetId).filter(id => !without.includes(id));

/** Preset, portal stones, and the least and most same-shape look-alikes, which only light tells apart. */
export const PORTAL_STONES = [['easy', 2, 0, 1], ['normal', 3, 0, 1], ['hard', 4, 2, 3], ['expert', 5, 2, 3]];

/** Under the Sea Hard and Expert: the coin trap takes a relic and gains no coins. */
export function expectCoinTrap(presetId, k) {
  const traps = generate('underwater', presetId, k).puzzleEntities.filter(e => e.isFalseProfit);
  expect(traps).toHaveLength(1);
  const [relic] = traps[0].requires.filter(id => id !== 'doubloon');
  const inventory = [relic, 'doubloon', 'doubloon'];
  const trade = evaluateEntityTrade(inventory, traps[0]);
  expect(trade.canDefeat).toBe(true);
  expect(trade.nextInventory).toEqual(['doubloon', 'doubloon']);
}

export function expectFirstTry(levelId, presetId, seeds) {
  for (const k of seeds) {
    expect(generate(levelId, presetId, k).diagnostics.generation, `seed ${k}`).toMatchObject(FIRST_TRY);
  }
}

export function expectNoSillyPairs(levelId, presetId, seeds) {
  for (const k of seeds) {
    expect(findSillyFreeItemPairs(generate(levelId, presetId, k).puzzleEntities, LEVEL_REGISTRY[levelId]), `seed ${k}`).toEqual([]);
  }
}

export function expectPortalStones(presetId, stoneCount, min, max, seeds) {
  for (const k of seeds) {
    const puzzle = generate('ninja_garden', presetId, k);
    const stones = puzzle.puzzleEntities.find(e => e.id === 'zen_cairn').portalSections.map(s => s.requiredItem);
    expect(stones, `seed ${k}`).toHaveLength(stoneCount);
    const lookAlikes = stones.filter(id => STONE_LOOKALIKE_FAMILY.includes(id)).length;
    expect(lookAlikes, `seed ${k}`).toBeGreaterThanOrEqual(min);
    expect(lookAlikes, `seed ${k}`).toBeLessThanOrEqual(max);
  }
}

/** The levels whose walkthroughs are not in walkthrough.full.test.js, each with its presets. */
export const WALKTHROUGH_PRESETS = Object.keys(LEVEL_PRESET_CALLS)
  .filter(levelId => !WALKTHROUGHS_IN_FULL_SUITE.includes(levelId))
  .flatMap(levelId => presetsOf(levelId).map(presetId => [levelId, presetId]));

export function expectWalkthroughsWin(levelId, presetId, seeds) {
  for (const k of seeds) expectWalkthroughWins(levelId, generate(levelId, presetId, k), `seed ${k}`);
}

/** Ship Wreck v2 Expert: no spare kelp floats around, so both traps can lose the game. */
export function expectNoSpareKelp(seeds) {
  const level = LEVEL_REGISTRY.shipwreck_v2;
  for (const k of seeds) {
    const puzzle = level.generatePuzzle(level, 8, 6, `kelp-${k}`, null);
    expect(puzzle.startItems).toContain('sea_kelp');
    expect(puzzle.puzzleEntities.filter((e) => e.isPreset).map((e) => e.reward)).not.toContain('sea_kelp');
    expect(measureDifficulty(puzzle, level).traps).toBe(2);
  }
}

/** Ninja Garden: different seeds give at least three different trade graphs and portal stone combinations. */
export function expectVariedGardens(seeds) {
  const signatures = new Set();
  for (const i of seeds) {
    const p = generateLevelPuzzle(LEVEL_REGISTRY.ninja_garden, 5, 2, `procedural-variety-${i}`);
    expect(p).toBeTruthy();
    const goal = p.puzzleEntities.find(e => e.id === 'zen_cairn');
    const sig = `${(goal?.portalSections || []).map(s => s.requiredItem).join(',')}::${p.puzzleEntities
      .filter(e => e.id.startsWith('shrine_') || e.id.startsWith('ninja_'))
      .map(e => `${e.id}:${(e.requires || []).join('+')}=>${e.reward}`)
      .join('|')}`;
    signatures.add(sig);
  }
  expect(signatures.size).toBeGreaterThanOrEqual(3);
}

/** Ninja Garden, Normal to Expert: no free pickup lies beside a trader, a hiding spot or the Moon-Gate that wants it. */
export function expectNoSillyGardens(seeds) {
  const level = LEVEL_REGISTRY.ninja_garden;
  const spotMap = new Map(HIDING_SPOTS.map(s => [s.id, s]));

  for (const presetName of ['normal', 'hard', 'expert']) {
    const preset = NINJA_GARDEN_PRESETS[presetName];
    for (const i of seeds) {
      const puzzle = generateLevelPuzzle(level, preset.targetSteps, 1, `ns-ng-${presetName}-${i}`, preset);
      expect(puzzle, `${presetName}:${i}`).toBeTruthy();

      const extraPositionsByEntityId = new Map();
      for (const ent of puzzle.puzzleEntities) {
        if (typeof ent.hidingSpotId === 'string') {
          const spot = spotMap.get(ent.hidingSpotId);
          if (spot) extraPositionsByEntityId.set(ent.id, [{ x: spot.x, y: spot.y }]);
        }
      }
      const pairs = findSillyFreeItemPairs(puzzle.puzzleEntities, level, { extraPositionsByEntityId });
      expect(pairs, `${presetName}:${i} silly pairs: ${JSON.stringify(pairs)}`).toHaveLength(0);
    }
  }
}

/** Ninja Garden Expert varies its step count across seeds via Archetypes A/B/C. */
export function expectVariedExpertSteps(seeds) {
  const steps = new Set();
  for (const s of seeds) {
    const puzzle = generateLevelPuzzle(LEVEL_REGISTRY.ninja_garden, 9, 4, `ng-exp-div-${s}`, NINJA_GARDEN_PRESETS.expert);
    expect(puzzle).toBeTruthy();
    steps.add(puzzle.steps);
  }
  expect(steps.size).toBeGreaterThanOrEqual(2);
}
