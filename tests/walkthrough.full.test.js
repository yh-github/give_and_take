// "Show Solution" plays the actions of `planWalkthrough` on the live engine: on every level and preset they must win,
// without a refusal, a drowning or loot left on the floor.
// Slow because these levels take 50 ms to 2 s to generate a puzzle. The other levels: constructive_generation.test.js and
// engine_solver_cert.test.js. Underground plays the shared puzzles of level_check_underground.full.test.js.
import { describe, it } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { expectReplayWins, expectWalkthroughWins, WALKTHROUGHS_IN_FULL_SUITE } from './helpers/walkthrough.js';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';

const SEEDS = 5;

describe('planWalkthrough wins every generated puzzle', () => {
  for (const levelId of WALKTHROUGHS_IN_FULL_SUITE.filter(id => id !== 'underground')) {
    for (const { presetId, targetSteps, numDiggers, settings } of LEVEL_PRESET_CALLS[levelId]) {
      it(`${levelId} ${presetId}`, () => {
        for (let i = 0; i < SEEDS; i++) {
          const puzzle = generateLevelPuzzle(LEVEL_REGISTRY[levelId], targetSteps, numDiggers, `walkthrough-${i}`, settings);
          expectWalkthroughWins(levelId, puzzle, `seed ${i}`);
        }
      }, 60000);
    }
  }
});

// level_contract.test.js plays frozen puzzles; this is the same promise for a freshly generated one.
describe('the first preset of every level can be won as generated today', () => {
  it.each(Object.keys(LEVEL_REGISTRY))('%s', levelId => {
    const { targetSteps, numDiggers, settings } = LEVEL_PRESET_CALLS[levelId][0];
    const puzzle = generateLevelPuzzle(LEVEL_REGISTRY[levelId], targetSteps, numDiggers, 'level-contract', settings);
    expectWalkthroughWins(levelId, puzzle, 'level-contract');
  }, 60000);
});

describe('replaySolution certification', () => {
  it.each(WALKTHROUGHS_IN_FULL_SUITE)('certifies generated puzzles of %s', expectReplayWins, 60000);
});
