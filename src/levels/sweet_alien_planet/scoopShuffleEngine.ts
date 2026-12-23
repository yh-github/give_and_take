/**
 * The Ice Cream Girl's bucket shuffle inside the level: pay with an ingredient, watch the buckets move, then open up to
 * `picksLeft` of them. Pure and serializable; the state lives in `levelState.shuffle` and `rules.ts` puts the scoops on
 * the cones. (`bucketShuffleEngine.ts` is the older stand-alone guessing game.)
 */
import { nextRandom } from '../../engine/rng.ts';
import type { GameState, RngState } from '../../engine/types.ts';
import type { FlavorId } from './iceCreamLogic.ts';

/** How hard the shuffle is (stored on the Girl's entity in the puzzle). */
export interface ShuffleSettings {
  buckets: number;
  swaps: number;
  swapMs: number;
  picks: number;
  /** The bucket the player paid for stays marked while it moves. */
  marksPaid: boolean;
}

export interface ScoopShuffle {
  phase: 'peek' | 'mixing' | 'pick';
  /** `flavor` is `null` for an empty bucket. */
  buckets: Array<{ id: string; flavor: FlavorId | null }>;
  /** Bucket ids from left to right, as they stand now. */
  slotOrder: string[];
  swaps: Array<[number, number]>;
  swapsDone: number;
  swapMs: number;
  mixStartedAtMs: number;
  picksLeft: number;
  opened: string[];
  marksPaid: boolean;
  /** The backpack cone the next scoop goes on (`null`: a new cone). */
  coneId: string | null;
}

/** The bucket with the ingredient the player paid. */
export const PAID_BUCKET = 'paid';
/** The lids close before the first swap. */
export const LIDS_CLOSE_MS = 450;

export const shuffleOf = (state: Pick<GameState, 'levelState'>): ScoopShuffle | null =>
  (state.levelState.shuffle as ScoopShuffle | null | undefined) ?? null;

export function createScoopShuffle(
  startRng: RngState,
  { paid, flavors, settings, coneId }: {
    paid: FlavorId;
    /** The open flavors. */
    flavors: readonly FlavorId[];
    settings: ShuffleSettings;
    coneId: string | null;
  }
): { shuffle: ScoopShuffle; rng: RngState } {
  let rng = startRng;
  const below = (n: number): number => {
    const [value, next] = nextRandom(rng);
    rng = next;
    return Math.floor(value * n);
  };

  const others = flavors.filter(f => f !== paid);
  const buckets: ScoopShuffle['buckets'] = [{ id: PAID_BUCKET, flavor: paid }];
  // One other flavor and the rest empty: no flavor is in two buckets, and only paying for a flavor makes sure of it.
  if (others.length > 0) buckets.push({ id: 'b1', flavor: others[below(others.length)] });
  while (buckets.length < settings.buckets) buckets.push({ id: `b${buckets.length}`, flavor: null });

  const slotOrder = buckets.map(b => b.id);
  for (let i = slotOrder.length - 1; i > 0; i--) {
    const j = below(i + 1);
    [slotOrder[i], slotOrder[j]] = [slotOrder[j], slotOrder[i]];
  }

  const swaps: ScoopShuffle['swaps'] = [];
  while (swaps.length < settings.swaps) {
    const a = below(buckets.length);
    const b = (a + 1 + below(buckets.length - 1)) % buckets.length;
    const last = swaps.at(-1);
    // Swapping the same two back would only undo the last move.
    if (last && last.includes(a) && last.includes(b)) continue;
    swaps.push([a, b]);
  }

  return {
    rng,
    shuffle: {
      phase: 'peek',
      buckets,
      slotOrder,
      swaps,
      swapsDone: 0,
      swapMs: settings.swapMs,
      mixStartedAtMs: 0,
      picksLeft: Math.min(settings.picks, buckets.length),
      opened: [],
      marksPaid: settings.marksPaid,
      coneId
    }
  };
}

export const startMixing = (shuffle: ScoopShuffle, clockMs: number): ScoopShuffle => ({
  ...shuffle,
  phase: 'mixing',
  mixStartedAtMs: clockMs
});

function applySwaps(shuffle: ScoopShuffle, upTo: number): ScoopShuffle {
  const slotOrder = [...shuffle.slotOrder];
  for (const [a, b] of shuffle.swaps.slice(shuffle.swapsDone, upTo)) {
    [slotOrder[a], slotOrder[b]] = [slotOrder[b], slotOrder[a]];
  }
  return { ...shuffle, slotOrder, swapsDone: upTo };
}

/** Straight to the end of the mix. */
export const finishMixing = (shuffle: ScoopShuffle): ScoopShuffle => ({
  ...applySwaps(shuffle, shuffle.swaps.length),
  phase: 'pick'
});

/** The shuffle at `clockMs`: the same object when nothing has moved. */
export function advanceMixing(shuffle: ScoopShuffle, clockMs: number): ScoopShuffle {
  if (shuffle.phase !== 'mixing') return shuffle;
  const mixing = clockMs - shuffle.mixStartedAtMs - LIDS_CLOSE_MS;
  if (mixing < 0) return shuffle;
  if (mixing >= shuffle.swaps.length * shuffle.swapMs) return finishMixing(shuffle);
  const due = Math.floor(mixing / shuffle.swapMs) + 1;
  return due > shuffle.swapsDone ? applySwaps(shuffle, due) : shuffle;
}
