import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SweetAlienSprite } from './components.tsx';
import { FLAVOR_META, ScoopSvg } from './iceCreamArt.tsx';
import {
  BUCKET_PRESETS,
  generateShuffleRound,
  getBucketPositions,
  type BucketDifficulty,
  type ShuffleRound
} from './bucketShuffleLogic.ts';

/**
 * Ice Cream Girl's Bucket Shuffle (cups & balls) mini-level.
 * Smooth CSS-animated swaps that work great on desktop and mobile/PWA.
 * Zero impact on any other level in the app.
 */

type ShufflePhase = 'peek' | 'closing' | 'shuffling' | 'pick' | 'reveal' | 'victory';

const DIFFICULTIES: readonly BucketDifficulty[] = ['easy', 'normal', 'hard', 'expert'];

export interface BucketShuffleGameProps {
  onBack?: () => void;
  initialDifficulty?: BucketDifficulty;
  initialSeed?: string;
  /** Optional override for automated UI tests. */
  swapDurationOverrideMs?: number;
}

export function BucketShuffleGame({
  onBack,
  initialDifficulty = 'normal',
  initialSeed = 'buckets-1',
  swapDurationOverrideMs
}: BucketShuffleGameProps) {
  const [difficulty, setDifficulty] = useState<BucketDifficulty>(initialDifficulty);
  const [seed, setSeed] = useState<string>(initialSeed);
  const [seedCounter, setSeedCounter] = useState<number>(1);
  const [roundIndex, setRoundIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);

  const preset = BUCKET_PRESETS[difficulty];
  const swapMs = swapDurationOverrideMs ?? preset.swapDurationMs;

  const round: ShuffleRound = useMemo(
    () => generateShuffleRound(difficulty, roundIndex, seed),
    [difficulty, roundIndex, seed]
  );

  const [slotOrder, setSlotOrder] = useState<string[]>(() => round.buckets.map((b) => b.id));
  const [phase, setPhase] = useState<ShufflePhase>('peek');
  const [pickedBucketId, setPickedBucketId] = useState<string | null>(null);
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const [swapProgress, setSwapProgress] = useState<number>(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const resetRoundState = (nextRound: ShuffleRound) => {
    clearTimers();
    setSlotOrder(nextRound.buckets.map((b) => b.id));
    setPhase('peek');
    setPickedBucketId(null);
    setLastCorrect(null);
    setSwapProgress(0);
  };

  const handleChangeDifficulty = (nextDiff: BucketDifficulty) => {
    clearTimers();
    setDifficulty(nextDiff);
    setRoundIndex(0);
    setScore(0);
    const nextRound = generateShuffleRound(nextDiff, 0, seed);
    resetRoundState(nextRound);
  };

  const handleNewSeed = () => {
    clearTimers();
    const nextNum = seedCounter + 1;
    const nextSeed = `buckets-${nextNum}`;
    setSeedCounter(nextNum);
    setSeed(nextSeed);
    setRoundIndex(0);
    setScore(0);
    const nextRound = generateShuffleRound(difficulty, 0, nextSeed);
    resetRoundState(nextRound);
  };

  const handleStartShuffle = () => {
    if (phase !== 'peek') return;
    clearTimers();
    setPhase('closing');

    const closeDelay = swapDurationOverrideMs !== undefined ? swapDurationOverrideMs : 360;
    const t0 = window.setTimeout(() => {
      setPhase('shuffling');
      let currentSlots = round.buckets.map((b) => b.id);

      round.swaps.forEach(([a, b], idx) => {
        const tid = window.setTimeout(() => {
          currentSlots = [...currentSlots];
          const tmp = currentSlots[a];
          currentSlots[a] = currentSlots[b];
          currentSlots[b] = tmp;
          setSlotOrder(currentSlots);
          setSwapProgress(idx + 1);
        }, idx * swapMs);
        timersRef.current.push(tid);
      });

      const doneId = window.setTimeout(() => {
        setPhase('pick');
      }, round.swaps.length * swapMs + Math.round(swapMs * 0.25));
      timersRef.current.push(doneId);
    }, closeDelay);
    timersRef.current.push(t0);
  };

  const handlePickBucket = (bucketId: string) => {
    if (phase !== 'pick') return;
    const bucket = round.buckets.find((b) => b.id === bucketId);
    if (!bucket) return;

    const correct = bucket.flavor === round.targetFlavor;
    setPickedBucketId(bucketId);
    setLastCorrect(correct);
    if (correct) setScore((s) => s + 1);
    setPhase('reveal');
  };

  const handleNextRound = () => {
    const nextIdx = roundIndex + 1;
    if (nextIdx >= preset.roundCount) {
      setPhase('victory');
      return;
    }
    setRoundIndex(nextIdx);
    const nextRound = generateShuffleRound(difficulty, nextIdx, seed);
    resetRoundState(nextRound);
  };

  const handleRetryRound = () => {
    resetRoundState(round);
  };

  const positions = useMemo(() => getBucketPositions(slotOrder), [slotOrder]);
  const bucketWidthPct = 100 / preset.bucketCount;
  const targetLabel = FLAVOR_META[round.targetFlavor].label;

  return (
    <div
      data-testid="bucket-shuffle-game"
      className="min-h-screen w-full flex flex-col items-center p-4 sm:p-6 gap-4 font-sans select-none"
      style={{
        background:
          'linear-gradient(155deg, #fbcfe8 0%, #f5d0fe 42%, #ddd6fe 78%, #c4b5fd 100%)'
      }}
    >
      {/* Header bar */}
      <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-2 bg-white/85 backdrop-blur border-2 border-purple-900 rounded-2xl px-4 py-2.5 shadow-lg">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1 rounded-xl text-xs font-black border border-purple-300 bg-white text-purple-900 hover:bg-purple-50 cursor-pointer"
            >
              ← Menu
            </button>
          )}
          <span className="text-lg">🪣</span>
          <h1 className="text-sm sm:text-base font-black text-purple-950">
            Bucket Shuffle
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTIES.map((diff) => (
            <button
              key={diff}
              type="button"
              data-testid={`bucket-diff-${diff}`}
              onClick={() => handleChangeDifficulty(diff)}
              className={`px-2.5 py-1 rounded-xl text-xs font-black border transition cursor-pointer ${
                difficulty === diff
                  ? 'bg-purple-800 text-white border-purple-900'
                  : 'bg-white text-purple-900 border-purple-300 hover:bg-purple-50'
              }`}
            >
              {BUCKET_PRESETS[diff].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span
            data-testid="bucket-score"
            className="px-2.5 py-1 rounded-xl text-xs font-black bg-amber-100 border border-amber-400 text-amber-950"
          >
            ★ {score}/{preset.roundCount}
          </span>
          <button
            type="button"
            data-testid="bucket-new-seed-btn"
            onClick={handleNewSeed}
            className="px-2.5 py-1 rounded-xl text-xs font-black bg-pink-600 text-white border border-pink-800 hover:bg-pink-700 cursor-pointer"
          >
            New Seed
          </button>
        </div>
      </div>

      {/* Host + Target Scoop Prompt */}
      <div className="w-full max-w-4xl flex items-center justify-center gap-5">
        <div className="scale-[0.72] origin-bottom -my-5 hidden sm:block pointer-events-none">
          <SweetAlienSprite entityId="ice_cream_girl" />
        </div>

        <div className="flex flex-col items-center gap-2 bg-white/90 border-2 border-purple-900 rounded-3xl px-6 py-4 shadow-xl">
          <div className="text-[11px] font-black uppercase tracking-wider text-purple-700">
            Round {Math.min(roundIndex + 1, preset.roundCount)} of {preset.roundCount}
          </div>
          <div className="flex items-center gap-3">
            <ScoopSvg flavor={round.targetFlavor} size={44} />
            <div className="text-base sm:text-lg font-black text-purple-950">
              {phase === 'victory'
                ? 'All rounds done!'
                : phase === 'peek'
                  ? `Watch ${targetLabel}!`
                  : phase === 'closing' || phase === 'shuffling'
                    ? `Mixing... (${swapProgress}/${round.swaps.length})`
                    : phase === 'pick'
                      ? `Pick ${targetLabel}!`
                      : lastCorrect
                        ? `Found ${targetLabel}!`
                        : `Oops — it was ${targetLabel}!`}
            </div>
          </div>
        </div>
      </div>

      {/* Bucket stage */}
      {phase === 'victory' ? (
        <div
          data-testid="bucket-victory"
          className="w-full max-w-2xl bg-emerald-500 text-white border-2 border-emerald-800 rounded-3xl p-6 text-center shadow-2xl flex flex-col items-center gap-3"
        >
          <div className="text-2xl font-black">
            🎉 Score: {score} / {preset.roundCount}
          </div>
          <p className="text-sm font-bold opacity-95">
            {score === preset.roundCount
              ? 'Eagle eyes! You tracked every single bucket!'
              : 'Good game! Try another seed or bump the difficulty.'}
          </p>
          <button
            type="button"
            onClick={() => handleChangeDifficulty(difficulty)}
            className="mt-1 px-5 py-2 rounded-xl bg-white text-emerald-800 font-black text-sm hover:bg-emerald-50 cursor-pointer shadow"
          >
            Play Again
          </button>
        </div>
      ) : (
        <div
          data-testid="bucket-stage"
          className="relative w-full max-w-3xl h-[210px] sm:h-[230px] bg-white/70 border-2 border-purple-300 rounded-3xl shadow-inner overflow-hidden px-4"
        >
          {/* Countertop surface strip */}
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-b from-amber-100 to-amber-200 border-t-2 border-amber-300"
          />

          <div className="relative w-full h-full">
            {round.buckets.map((bucket) => {
              const slotIdx = positions[bucket.id] ?? 0;
              const isLidOpen =
                phase === 'peek' ||
                (phase === 'reveal' &&
                  (bucket.id === pickedBucketId || bucket.flavor === round.targetFlavor));
              const isTarget = bucket.flavor === round.targetFlavor;
              const isPicked = bucket.id === pickedBucketId;
              const isPickable = phase === 'pick';

              return (
                <button
                  key={bucket.id}
                  type="button"
                  data-testid={`bucket-${bucket.id}`}
                  data-flavor={bucket.flavor}
                  data-slot={slotIdx}
                  disabled={!isPickable}
                  onClick={() => handlePickBucket(bucket.id)}
                  className={`absolute bottom-8 flex flex-col items-center justify-end focus:outline-none ${isPickable ? 'cursor-pointer hover:brightness-105' : 'cursor-default'}`}
                  style={{
                    width: `${bucketWidthPct}%`,
                    left: 0,
                    transform: `translateX(${slotIdx * 100}%)`,
                    transition: `transform ${Math.max(80, swapMs - 40)}ms cubic-bezier(0.45, 0, 0.25, 1)`
                  }}
                >
                  {/* Scoop revealed beneath the lifted lid */}
                  <div
                    className={`transition-all duration-300 ${
                      isLidOpen
                        ? 'opacity-100 translate-y-2 scale-100'
                        : 'opacity-0 translate-y-6 scale-75 pointer-events-none'
                    }`}
                  >
                    <ScoopSvg flavor={bucket.flavor} size={46} />
                  </div>

                  {/* Bucket lid (slides up when open) */}
                  <div
                    className={`relative z-20 w-16 sm:w-20 h-4 rounded-t-xl border-2 transition-transform duration-300 ${
                      isTarget && phase === 'reveal'
                        ? 'bg-emerald-400 border-emerald-700'
                        : isPicked && !lastCorrect
                          ? 'bg-rose-400 border-rose-700'
                          : 'bg-pink-400 border-purple-900'
                    }`}
                    style={{
                      transform: isLidOpen ? 'translateY(-36px) rotate(-10deg)' : 'translateY(0)'
                    }}
                  />

                  {/* Bucket body */}
                  <div
                    className={`relative z-10 w-14 sm:w-[72px] h-16 sm:h-[72px] rounded-b-2xl border-2 border-t-0 flex items-center justify-center shadow-lg ${
                      isTarget && phase === 'reveal'
                        ? 'bg-gradient-to-b from-emerald-200 to-emerald-400 border-emerald-700'
                        : isPicked && !lastCorrect
                          ? 'bg-gradient-to-b from-rose-200 to-rose-400 border-rose-700'
                          : 'bg-gradient-to-b from-purple-100 to-purple-300 border-purple-900'
                    }`}
                  >
                    <span className="text-lg font-black text-purple-900/40">
                      {phase === 'pick' ? '?' : ''}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Action button row */}
      <div className="flex items-center gap-3">
        {phase === 'peek' && (
          <button
            type="button"
            data-testid="bucket-mix-btn"
            onClick={handleStartShuffle}
            className="px-6 py-2.5 rounded-2xl bg-purple-800 hover:bg-purple-700 text-white font-black text-sm sm:text-base shadow-lg border-b-4 border-purple-950 active:border-b-0 active:translate-y-0.5 transition cursor-pointer"
          >
            Mix &apos;em!
          </button>
        )}

        {phase === 'reveal' && (
          <>
            {!lastCorrect && (
              <button
                type="button"
                data-testid="bucket-retry-btn"
                onClick={handleRetryRound}
                className="px-4 py-2 rounded-2xl bg-white hover:bg-purple-50 text-purple-900 border-2 border-purple-400 font-black text-sm shadow cursor-pointer"
              >
                Retry Round
              </button>
            )}
            <button
              type="button"
              data-testid="bucket-next-btn"
              onClick={handleNextRound}
              className="px-6 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-sm sm:text-base shadow-lg border-b-4 border-emerald-800 active:border-b-0 active:translate-y-0.5 transition cursor-pointer"
            >
              {roundIndex + 1 >= preset.roundCount ? 'Finish!' : 'Next Round →'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default BucketShuffleGame;
