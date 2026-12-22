// Phase 6 certification test (docs/HEADLESS_ENGINE_PLAN.md):
// generates fresh puzzles and certifies them under live engine rules.
// The levels that are slow to generate: walkthrough.full.test.js.
import { describe, it } from 'vitest';
import LEVEL_LOGIC_REGISTRY from '../src/levels/logicRegistry.ts';
import { expectReplayWins, WALKTHROUGHS_IN_FULL_SUITE } from './helpers/walkthrough.js';

describe('replaySolution certification', () => {
  it.each(Object.keys(LEVEL_LOGIC_REGISTRY).filter(id => !WALKTHROUGHS_IN_FULL_SUITE.includes(id)))(
    'certifies generated puzzles of %s', expectReplayWins
  );
});
