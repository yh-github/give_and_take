// Phase 4 air verification (docs/HEADLESS_ENGINE_PLAN.md): every certified sea solution must win in the engine with
// air on. Fast tier: the frozen sea fixtures, plus one generated Ship Wreck v2 puzzle per preset (it has no frozen
// fixture and generates in milliseconds). The sweep over generated seeds is `air_replay.full.test.js`.
import { describe, it, expect } from 'vitest';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { SEA_PRESETS } from '../src/levels/sea_shared/presets.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';
import { replayUnderAir } from './scenarios/airReplay.ts';

describe('certified sea solutions win under air (engine)', () => {
  for (const levelId of ['underwater', 'shipwreck']) {
    it(`${levelId} fixture: wins as played, without a trip for air`, () => {
      const report = replayUnderAir(levelId, loadFrozenPuzzle(levelId));
      expect(report.literal).toMatchObject({ won: true, failure: null, refills: 0 });
      expect(report.diver.won).toBe(true);
      expect(report.literal.minAir).toBeGreaterThan(0);
    });
  }

  for (const [presetId, preset] of Object.entries(SEA_PRESETS)) {
    it(`shipwreck_v2 ${presetId}: the generated solution (plus the strongroom chest) wins under air`, () => {
      const puzzle = generateLevelPuzzle(LEVEL_REGISTRY.shipwreck_v2, preset.targetSteps, preset.numDiggers, `air-${presetId}`, null);
      const report = replayUnderAir('shipwreck_v2', puzzle);
      expect(report.diver.failure).toBeNull();
      expect(report.literal.won).toBe(true);
    });
  }

  it('the diver is not vacuous: a drowning solution fails as played and wins with a trip to the surface', () => {
    // Under the Sea with a tiny air supply: the literal replay drowns, the diver surfaces first.
    const level = { ...LEVEL_REGISTRY.underwater, mechanics: { ...LEVEL_REGISTRY.underwater.mechanics, maxAir: 4 } };
    const original = LEVEL_REGISTRY.underwater;
    LEVEL_REGISTRY.underwater = level;
    try {
      const report = replayUnderAir('underwater', loadFrozenPuzzle('underwater'));
      expect(report.literal.won).toBe(false);
      expect(report.literal.failure).toMatch(/out of air/);
      expect(report.diver.won).toBe(true);
      expect(report.diver.refills).toBeGreaterThan(0);
    } finally {
      LEVEL_REGISTRY.underwater = original;
    }
  });
});
