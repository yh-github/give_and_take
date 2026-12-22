// The sea difficulty ladder (docs/HEADLESS_ENGINE_PLAN.md §6.3): every preset is harder than the one before it.
import { describe, expect, it } from 'vitest';
import { pickShape } from '../src/levels/sea_shared/tiers.ts';
import { shipwreckTierOf } from '../src/levels/shipwreck/tiers.ts';
import { shipwreckV2TierOf } from '../src/levels/shipwreck_v2/tiers.ts';
import { underwaterTierOf } from '../src/levels/underwater/tiers.ts';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';
import { sweepPreset } from './levelCheck/sweep.ts';

const SEEDS = 12;
const TIER_OF = { underwater: underwaterTierOf, shipwreck: shipwreckTierOf, shipwreck_v2: shipwreckV2TierOf };

/** Pairs that may tie on steps and decision points (their separation is deferred). They must differ in this instead. */
const MAY_TIE = { 'underwater normal → hard': 'itemsInFlight' };

const average = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('Sea difficulty ladder', () => {
  it.each(Object.keys(TIER_OF))('%s: steps and decision points never fall, and one of them rises', (levelId) => {
    const rungs = LEVEL_PRESET_CALLS[levelId].map((call) => {
      const row = sweepPreset(levelId, call, SEEDS, SEEDS);
      expect(row.failures).toEqual([]);
      expect(row.difficulty).toHaveLength(SEEDS);

      // The seeds above must cover every shape, or a new one could go unmeasured.
      const { shapes } = TIER_OF[levelId](call.targetSteps);
      const seen = new Set(row.steps.map((_, k) => pickShape(shapes, `level-check-${levelId}-${call.presetId}-${k}`)));
      expect(seen.size, `${call.presetId}: shapes covered`).toBe(shapes.length);

      return {
        presetId: call.presetId,
        steps: average(row.steps),
        decisionPoints: average(row.difficulty.map((d) => d.decisionPoints)),
        itemsInFlight: average(row.difficulty.map((d) => d.itemsInFlight))
      };
    });

    expect(rungs.map((r) => r.presetId)).toEqual(['easy', 'normal', 'hard', 'expert']);
    for (let i = 1; i < rungs.length; i++) {
      const [easier, harder] = [rungs[i - 1], rungs[i]];
      const pair = `${levelId} ${easier.presetId} → ${harder.presetId}`;
      expect(harder.steps, `${pair}: steps`).toBeGreaterThanOrEqual(easier.steps);
      expect(harder.decisionPoints, `${pair}: decision points`).toBeGreaterThanOrEqual(easier.decisionPoints);
      const instead = MAY_TIE[pair];
      if (instead) {
        expect(harder[instead], `${pair}: ${instead}`).toBeGreaterThan(easier[instead]);
      } else {
        expect(harder.steps + harder.decisionPoints, `${pair}: one must rise`)
          .toBeGreaterThan(easier.steps + easier.decisionPoints);
      }
    }
  }, 60000);
});
