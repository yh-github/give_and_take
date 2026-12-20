import { createRNG, shuffle, type SeedInput } from '../../logic/rng.ts';
import { ALL_FLAVORS, type FlavorId } from './iceCreamLogic.ts';

/**
 * Pure, deterministic logic for Ice Cream Girl's Bucket Shuffle (cups & balls) mini-level.
 * Zero React/DOM imports so tests run in milliseconds in the `|logic|` tier.
 */

export type BucketDifficulty = 'easy' | 'normal' | 'hard' | 'expert';

export interface BucketPresetConfig {
  id: BucketDifficulty;
  label: string;
  bucketCount: number;
  swapCount: number;
  swapDurationMs: number;
  roundCount: number;
}

export const BUCKET_PRESETS: Record<BucketDifficulty, BucketPresetConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    bucketCount: 3,
    swapCount: 4,
    swapDurationMs: 680,
    roundCount: 2
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    bucketCount: 3,
    swapCount: 6,
    swapDurationMs: 500,
    roundCount: 3
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    bucketCount: 4,
    swapCount: 8,
    swapDurationMs: 360,
    roundCount: 3
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    bucketCount: 5,
    swapCount: 10,
    swapDurationMs: 280,
    roundCount: 4
  }
};

export interface BucketEntry {
  /** Stable unique bucket id (so React animates each bucket's transform smoothly). */
  id: string;
  flavor: FlavorId;
}

export type BucketSwap = readonly [number, number];

export interface ShuffleRound {
  roundIndex: number;
  difficulty: BucketDifficulty;
  /** Initial buckets ordered left → right (slot 0 .. bucketCount - 1). */
  buckets: BucketEntry[];
  /** Flavor the player must track and pick after shuffling. */
  targetFlavor: FlavorId;
  /** Sequence of slot-index swaps applied left → right. */
  swaps: BucketSwap[];
}

/**
 * Applies a sequence of slot swaps to an array of bucket IDs (non-mutating).
 * Returns `slotToBucketId[slot]` = bucket id sitting in that visual slot after shuffling.
 */
export function applyBucketSwaps(
  initialIds: readonly string[],
  swaps: readonly BucketSwap[]
): string[] {
  const slots = [...initialIds];
  for (const [a, b] of swaps) {
    const tmp = slots[a];
    slots[a] = slots[b];
    slots[b] = tmp;
  }
  return slots;
}

/**
 * Builds the inverse mapping `bucketId → visualSlotIndex` so CSS `translateX`
 * can smoothly slide each bucket to its current slot.
 */
export function getBucketPositions(slotToBucketId: readonly string[]): Record<string, number> {
  const pos: Record<string, number> = {};
  slotToBucketId.forEach((id, slot) => {
    pos[id] = slot;
  });
  return pos;
}

/**
 * Generates a deterministic shuffle round for the given difficulty, round index, and seed.
 */
export function generateShuffleRound(
  difficulty: BucketDifficulty = 'normal',
  roundIndex: number = 0,
  seed: SeedInput = 'buckets-1'
): ShuffleRound {
  const preset = BUCKET_PRESETS[difficulty];
  const rng = createRNG(`${difficulty}:${String(seed)}:round:${roundIndex}`);

  const pickedFlavors = shuffle([...ALL_FLAVORS], rng).slice(0, preset.bucketCount) as FlavorId[];
  const buckets: BucketEntry[] = pickedFlavors.map((flavor, idx) => ({
    id: `bucket-${roundIndex}-${idx}`,
    flavor
  }));

  const targetFlavor = pickedFlavors[Math.floor(rng() * pickedFlavors.length)];

  const swaps: BucketSwap[] = [];
  let lastPairKey = '';
  for (let i = 0; i < preset.swapCount; i++) {
    let a = 0;
    let b = 1;
    for (let attempt = 0; attempt < 20; attempt++) {
      a = Math.floor(rng() * preset.bucketCount);
      b = Math.floor(rng() * preset.bucketCount);
      if (a === b) continue;
      if (a > b) [a, b] = [b, a];
      const key = `${a}:${b}`;
      if (key !== lastPairKey || preset.bucketCount <= 2) {
        lastPairKey = key;
        break;
      }
    }
    swaps.push([a, b]);
  }

  return {
    roundIndex,
    difficulty,
    buckets,
    targetFlavor,
    swaps
  };
}

/**
 * Returns the final visual slot index holding `flavor` after applying `swaps`.
 */
export function findTargetFinalSlot(round: ShuffleRound): number {
  const finalIds = applyBucketSwaps(
    round.buckets.map((b) => b.id),
    round.swaps
  );
  const targetBucket = round.buckets.find((b) => b.flavor === round.targetFlavor);
  if (!targetBucket) return -1;
  return finalIds.indexOf(targetBucket.id);
}
