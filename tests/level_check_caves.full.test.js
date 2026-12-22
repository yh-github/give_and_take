// The Level Checker ratchet for Deep Cave. Underground has its own file, level_check_underground.full.test.js, where its
// puzzles are shared with other checks.
import { describe, it } from 'vitest';
import { checkLevelAgainstBaseline } from './levelCheck/ratchet.ts';

describe.skipIf(process.env.LEVEL_CHECK === '1')('Level Checker ratchet (caves)', () => {
  it('deep_cave is no worse than its baseline', () => checkLevelAgainstBaseline('deep_cave', 3), 120000);
});
