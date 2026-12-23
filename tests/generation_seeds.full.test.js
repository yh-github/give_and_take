// Slow because it generates many seeds per preset. `npm test` runs the same checks (from helpers/) on 2-3 seeds:
// constructive_generation, sea_tiers, ninja_garden, anti_silliness and deep_cave_geometry.
import { describe, expect, it } from 'vitest';
import { expectOpenDoorways } from './helpers/caveDoorways.js';
import {
  expectCoinTrap,
  expectFirstTry,
  expectNoSillyGardens,
  expectNoSillyPairs,
  expectNoSpareKelp,
  expectPortalStones,
  expectVariedExpertSteps,
  expectVariedGardens,
  expectWalkthroughsWin,
  firstSeeds,
  PORTAL_STONES,
  presetsOf,
  WALKTHROUGH_PRESETS
} from './helpers/generationChecks.js';

const TEN = firstSeeds(10);

describe('Generators satisfy their constraints without retrying', { timeout: 60000 }, () => {
  it.each(presetsOf('shipwreck_v2', 'easy'))('Ship Wreck v2 %s', presetId => {
    expectFirstTry('shipwreck_v2', presetId, TEN);
    expectNoSillyPairs('shipwreck_v2', presetId, TEN);
  });

  it.each(presetsOf('home_village'))('Home Village %s', presetId => {
    expectFirstTry('home_village', presetId, TEN);
  });

  it.each(PORTAL_STONES)('Ninja Garden %s, with %i portal stones and %i-%i look-alikes', (presetId, stoneCount, min, max) => {
    expectFirstTry('ninja_garden', presetId, TEN);
    expectPortalStones(presetId, stoneCount, min, max, TEN);
  });

  it.each(['hard', 'expert'])('Under the Sea %s: the coin trap takes a relic and gains no coins', presetId => {
    expectCoinTrap(presetId, 0);
  });

  it('Ship Wreck v2 Expert: no spare kelp floats around, so both traps can lose the game', () => {
    expectNoSpareKelp(firstSeeds(12));
  });
});

describe('Ninja Garden variety', { timeout: 60000 }, () => {
  it('gives different trade graphs and portal stones', () => expectVariedGardens(firstSeeds(6)));

  it('puts no free pickup beside who wants it', () => expectNoSillyGardens([1, 2, 3]));

  it('varies the step count of Expert', () => expectVariedExpertSteps([1, 2, 3, 4, 5, 6, 7, 8]));
});

describe('Deep Cave', { timeout: 60000 }, () => {
  it('guarantees open doorways and reachable slots in 3 to 6 rows', () => expectOpenDoorways([1, 2, 3, 4]));
});

describe('"Show Solution" wins every generated puzzle', { timeout: 60000 }, () => {
  it('covers levels', () => expect(WALKTHROUGH_PRESETS.length).toBeGreaterThan(0));

  it.each(WALKTHROUGH_PRESETS)('%s %s', (levelId, presetId) => {
    expectWalkthroughsWin(levelId, presetId, firstSeeds(5));
  });
});
