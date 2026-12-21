/**
 * Pure, deterministic, serializable engine for Ice Cream Girl's Bucket Shuffle mini-game.
 * Zero React/DOM/timers/`Date.now()`/`Math.random()` imports.
 */
import {
  BUCKET_PRESETS,
  generateShuffleRound,
  type BucketDifficulty,
  type ShuffleRound
} from './bucketShuffleLogic.ts';

export type ShufflePhase = 'peek' | 'closing' | 'shuffling' | 'pick' | 'reveal' | 'victory';

export interface BucketShuffleState {
  difficulty: BucketDifficulty;
  seed: string;
  roundIndex: number;
  roundCount: number;
  score: number;
  round: ShuffleRound;
  slotOrder: string[];
  phase: ShufflePhase;
  pickedBucketId: string | null;
  lastCorrect: boolean | null;
  swapProgress: number;
  clockMs: number;
  phaseStartedAtMs: number;
  swapDurationMs: number;
  closeDelayMs: number;
}

export type BucketShuffleAction =
  | { type: 'startShuffle' }
  | { type: 'pickBucket'; bucketId: string }
  | { type: 'nextRound' }
  | { type: 'retryRound' }
  | { type: 'reset'; difficulty?: BucketDifficulty; seed?: string; swapDurationMs?: number; closeDelayMs?: number };

export type BucketShuffleEvent =
  | { type: 'ShuffleStarted' }
  | { type: 'BucketsClosed' }
  | { type: 'SwapApplied'; index: number; a: number; b: number }
  | { type: 'ShuffleFinished' }
  | { type: 'BucketPicked'; bucketId: string; correct: boolean }
  | { type: 'RoundStarted'; roundIndex: number }
  | { type: 'Victory'; score: number; roundCount: number };

export type BucketShuffleRejectReason = 'invalid_phase' | 'unknown_bucket';

export interface BucketShuffleStepResult {
  state: BucketShuffleState;
  events: BucketShuffleEvent[];
  rejected?: BucketShuffleRejectReason;
}

export interface CreateBucketShuffleOptions {
  difficulty?: BucketDifficulty;
  seed?: string;
  swapDurationMs?: number;
  closeDelayMs?: number;
}

export function createBucketShuffleState(options: CreateBucketShuffleOptions = {}): BucketShuffleState {
  const difficulty: BucketDifficulty = options.difficulty ?? 'normal';
  const seed = options.seed ?? 'buckets-1';
  const preset = BUCKET_PRESETS[difficulty];
  const swapDurationMs = options.swapDurationMs ?? preset.swapDurationMs;
  const closeDelayMs = options.closeDelayMs ?? (options.swapDurationMs !== undefined ? options.swapDurationMs : 360);
  const round = generateShuffleRound(difficulty, 0, seed);
  return {
    difficulty,
    seed,
    roundIndex: 0,
    roundCount: preset.roundCount,
    score: 0,
    round,
    slotOrder: round.buckets.map(b => b.id),
    phase: 'peek',
    pickedBucketId: null,
    lastCorrect: null,
    swapProgress: 0,
    clockMs: 0,
    phaseStartedAtMs: 0,
    swapDurationMs,
    closeDelayMs
  };
}

export function stepBucketShuffle(state: BucketShuffleState, action: BucketShuffleAction): BucketShuffleStepResult {
  switch (action.type) {
    case 'startShuffle': {
      if (state.phase !== 'peek') {
        return { state, events: [], rejected: 'invalid_phase' };
      }
      return {
        state: {
          ...state,
          slotOrder: state.round.buckets.map(b => b.id),
          phase: 'closing',
          pickedBucketId: null,
          lastCorrect: null,
          swapProgress: 0,
          phaseStartedAtMs: state.clockMs
        },
        events: [{ type: 'ShuffleStarted' }]
      };
    }

    case 'pickBucket': {
      if (state.phase !== 'pick') {
        return { state, events: [], rejected: 'invalid_phase' };
      }
      const bucket = state.round.buckets.find(b => b.id === action.bucketId);
      if (!bucket) {
        return { state, events: [], rejected: 'unknown_bucket' };
      }
      const correct = bucket.flavor === state.round.targetFlavor;
      return {
        state: {
          ...state,
          pickedBucketId: action.bucketId,
          lastCorrect: correct,
          score: correct ? state.score + 1 : state.score,
          phase: 'reveal'
        },
        events: [{ type: 'BucketPicked', bucketId: action.bucketId, correct }]
      };
    }

    case 'nextRound': {
      if (state.phase !== 'reveal') {
        return { state, events: [], rejected: 'invalid_phase' };
      }
      const nextIdx = state.roundIndex + 1;
      if (nextIdx >= state.roundCount) {
        return {
          state: { ...state, phase: 'victory' },
          events: [{ type: 'Victory', score: state.score, roundCount: state.roundCount }]
        };
      }
      const nextRound = generateShuffleRound(state.difficulty, nextIdx, state.seed);
      return {
        state: {
          ...state,
          roundIndex: nextIdx,
          round: nextRound,
          slotOrder: nextRound.buckets.map(b => b.id),
          phase: 'peek',
          pickedBucketId: null,
          lastCorrect: null,
          swapProgress: 0,
          phaseStartedAtMs: state.clockMs
        },
        events: [{ type: 'RoundStarted', roundIndex: nextIdx }]
      };
    }

    case 'retryRound': {
      if (state.phase !== 'reveal') {
        return { state, events: [], rejected: 'invalid_phase' };
      }
      return {
        state: {
          ...state,
          slotOrder: state.round.buckets.map(b => b.id),
          phase: 'peek',
          pickedBucketId: null,
          lastCorrect: null,
          swapProgress: 0,
          phaseStartedAtMs: state.clockMs
        },
        events: [{ type: 'RoundStarted', roundIndex: state.roundIndex }]
      };
    }

    case 'reset': {
      const nextDiff = action.difficulty ?? state.difficulty;
      const nextSeed = action.seed ?? state.seed;
      const nextPreset = BUCKET_PRESETS[nextDiff];
      const nextSwapMs = action.swapDurationMs ?? (action.difficulty !== undefined ? nextPreset.swapDurationMs : state.swapDurationMs);
      const nextCloseMs = action.closeDelayMs ?? (action.difficulty !== undefined ? 360 : state.closeDelayMs);
      return {
        state: createBucketShuffleState({
          difficulty: nextDiff,
          seed: nextSeed,
          swapDurationMs: nextSwapMs,
          closeDelayMs: nextCloseMs
        }),
        events: [{ type: 'RoundStarted', roundIndex: 0 }]
      };
    }
  }
}

export function tickBucketShuffle(state: BucketShuffleState, dtMs: number): BucketShuffleStepResult {
  const safeDt = Math.max(0, dtMs);
  const clockMs = state.clockMs + safeDt;
  if (state.phase !== 'closing' && state.phase !== 'shuffling') {
    return { state: { ...state, clockMs }, events: [] };
  }

  const events: BucketShuffleEvent[] = [];
  let phase: ShufflePhase = state.phase;
  let slotOrder = state.slotOrder;
  let swapProgress = state.swapProgress;
  const shuffleStartMs = state.phaseStartedAtMs + state.closeDelayMs;

  if (phase === 'closing' && clockMs >= shuffleStartMs) {
    phase = 'shuffling';
    events.push({ type: 'BucketsClosed' });
  }

  if (phase === 'shuffling') {
    const swaps = state.round.swaps;
    while (swapProgress < swaps.length && clockMs >= shuffleStartMs + swapProgress * state.swapDurationMs) {
      const [a, b] = swaps[swapProgress];
      const nextSlots = [...slotOrder];
      const tmp = nextSlots[a];
      nextSlots[a] = nextSlots[b];
      nextSlots[b] = tmp;
      slotOrder = nextSlots;
      events.push({ type: 'SwapApplied', index: swapProgress, a, b });
      swapProgress += 1;
    }

    const doneMs = shuffleStartMs + swaps.length * state.swapDurationMs + Math.round(state.swapDurationMs * 0.25);
    if (swapProgress >= swaps.length && clockMs >= doneMs) {
      phase = 'pick';
      events.push({ type: 'ShuffleFinished' });
    }
  }

  return {
    state: { ...state, clockMs, phase, slotOrder, swapProgress },
    events
  };
}

/** Exact ms until the next phase/swap transition, or `null` when idle. */
export function nextBucketShuffleDelayMs(state: BucketShuffleState): number | null {
  const shuffleStartMs = state.phaseStartedAtMs + state.closeDelayMs;
  if (state.phase === 'closing') {
    return Math.max(0, shuffleStartMs - state.clockMs);
  }
  if (state.phase === 'shuffling') {
    if (state.swapProgress < state.round.swaps.length) {
      const nextSwapAt = shuffleStartMs + state.swapProgress * state.swapDurationMs;
      return Math.max(0, nextSwapAt - state.clockMs);
    }
    const doneAt = shuffleStartMs + state.round.swaps.length * state.swapDurationMs + Math.round(state.swapDurationMs * 0.25);
    return Math.max(0, doneAt - state.clockMs);
  }
  return null;
}
