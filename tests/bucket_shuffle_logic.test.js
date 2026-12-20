import { describe, it, expect } from 'vitest';
import {
  applyBucketSwaps,
  BUCKET_PRESETS,
  findTargetFinalSlot,
  generateShuffleRound,
  getBucketPositions
} from '../src/levels/sweet_alien_planet/bucketShuffleLogic.ts';

const DIFFICULTIES = ['easy', 'normal', 'hard', 'expert'];

describe('bucketShuffleLogic — deterministic cups & balls engine', () => {
  it('generates identical rounds for the same seed and difficulty', () => {
    const a = generateShuffleRound('hard', 1, 'shuffle-seed-7');
    const b = generateShuffleRound('hard', 1, 'shuffle-seed-7');
    expect(a).toEqual(b);
  });

  it('produces valid bucket counts, swap counts, distinct flavors, and solvable final slot across all presets', () => {
    for (const diff of DIFFICULTIES) {
      const preset = BUCKET_PRESETS[diff];
      for (let r = 0; r < preset.roundCount; r++) {
        const round = generateShuffleRound(diff, r, `test-${diff}`);
        expect(round.buckets.length).toBe(preset.bucketCount);
        expect(round.swaps.length).toBe(preset.swapCount);
        expect(new Set(round.buckets.map((b) => b.flavor)).size).toBe(preset.bucketCount);

        const finalSlot = findTargetFinalSlot(round);
        expect(finalSlot).toBeGreaterThanOrEqual(0);
        expect(finalSlot).toBeLessThan(preset.bucketCount);

        const finalIds = applyBucketSwaps(
          round.buckets.map((b) => b.id),
          round.swaps
        );
        const positions = getBucketPositions(finalIds);
        const targetBucket = round.buckets.find((b) => b.flavor === round.targetFlavor);
        expect(positions[targetBucket.id]).toBe(finalSlot);
      }
    }
  });
});
