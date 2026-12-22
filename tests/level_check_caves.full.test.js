// The Level Checker ratchet for the caves, in its own file so that the slow cave sweeps run next to the others.
import { describe, it } from 'vitest';
import { CAVE_LEVELS } from './levelCheck/presets.ts';
import { checkLevelAgainstBaseline } from './levelCheck/ratchet.ts';

describe.skipIf(process.env.LEVEL_CHECK === '1')('Level Checker ratchet (caves)', () => {
  it.each([...CAVE_LEVELS])('%s is no worse than its baseline', levelId => {
    checkLevelAgainstBaseline(levelId, 3);
  }, 120000);
});
