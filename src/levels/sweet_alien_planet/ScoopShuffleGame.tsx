import React from 'react';
import type { Action, GameState } from '../../engine/types.ts';
import type { TranslationDictionary } from '../../types/index.ts';
import { getBucketPositions } from './bucketShuffleLogic.ts';
import { SweetAlienSprite } from './components.tsx';
import { CONE_SLOTS, scoopsOf, unfinishedCones } from './cones.ts';
import { ConeStackSvg, ScoopSvg } from './iceCreamArt.tsx';
import { PAID_BUCKET, shuffleOf } from './scoopShuffleEngine.ts';

export interface LevelOverlayProps {
  state: GameState;
  dispatch: (action: Action) => unknown;
  dict: TranslationDictionary;
  isDemonstrating: boolean;
}

const BUTTON =
  'px-5 py-2.5 rounded-2xl font-black text-base shadow-lg border-b-4 transition active:border-b-0 active:translate-y-0.5 disabled:opacity-50 cursor-pointer disabled:cursor-default';

/** The Ice Cream Girl's shuffle, drawn over the meadow while one is running (`scoopShuffleEngine.ts` plays it). */
export function ScoopShuffleGame({ state, dispatch, dict, isDemonstrating }: LevelOverlayProps) {
  const shuffle = shuffleOf(state);
  if (!shuffle) return null;

  const { phase, buckets, slotOrder, opened, picksLeft, coneId, swapMs, marksPaid } = shuffle;
  const positions = getBucketPositions(slotOrder);
  const isPicking = phase === 'pick';
  const cones = unfinishedCones(state.inventory);
  // The cone being built stays in view when its last scoop is on.
  const shownCones: Array<string | null> = [
    ...(coneId && !cones.includes(coneId) ? [coneId] : []),
    ...cones,
    ...(picksLeft > 0 ? [null] : [])
  ];
  const targetIsUnfinished = coneId !== null && cones.includes(coneId);
  const targetIsFull = coneId !== null && !targetIsUnfinished;

  return (
    <div
      data-testid="scoop-shuffle"
      className="absolute inset-0 z-[215] flex items-center justify-center p-2 bg-purple-950/55 font-sans select-none cursor-default"
      onClick={e => e.stopPropagation()}
      onPointerDown={e => e.stopPropagation()}
    >
      <div className="w-full max-w-xl max-h-full overflow-y-auto rounded-3xl border-4 border-purple-900 bg-gradient-to-b from-pink-100 to-violet-200 p-3 sm:p-4 flex flex-col items-center gap-3 shadow-2xl">
        <div className="flex items-end justify-center gap-4 w-full">
          <div className="hidden sm:block h-[120px] overflow-visible">
            <div className="scale-[0.65] origin-top">
              <SweetAlienSprite entityId="ice_cream_girl" />
            </div>
          </div>

          {/* The cones to build on; the chosen one gets the next scoop. */}
          <div className="flex items-end gap-2" role="radiogroup" aria-label={dict.items.cone}>
            {shownCones.map(id => {
              const isTarget = id === coneId;
              const scoops = id ? scoopsOf(id)! : [];
              return (
                <button
                  key={id ?? 'new'}
                  type="button"
                  role="radio"
                  aria-checked={isTarget}
                  aria-label={id ? scoops.map(f => dict.items[f] ?? f).join(', ') : dict.scoopNewCone}
                  data-testid={`shuffle-cone-${id ?? 'new'}`}
                  disabled={isDemonstrating || isTarget || picksLeft === 0}
                  onClick={() => dispatch({ type: 'chooseCone', coneId: id })}
                  className={`h-[112px] min-w-[58px] px-2 pb-1.5 rounded-2xl border-[3px] flex flex-col items-center justify-end ${
                    isTarget
                      ? 'bg-white border-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.8)]'
                      : 'bg-white/50 border-purple-300 enabled:hover:bg-white cursor-pointer'
                  }`}
                >
                  {id === null && !isTarget && <span className="text-xl font-black text-purple-700 leading-none">+</span>}
                  <ConeStackSvg
                    slots={[...scoops, ...Array.from({ length: isTarget ? CONE_SLOTS - scoops.length : 0 }, () => null)]}
                    scoopSize={28}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-1.5 pb-2" data-testid="shuffle-picks" data-left={picksLeft} aria-label={`${picksLeft}`}>
            {Array.from({ length: picksLeft }, (_, i) => (
              <span key={i} className="text-2xl leading-none">🥄</span>
            ))}
          </div>
        </div>

        {/* Counter with the buckets. Left to right in every language: they move by position. */}
        <div dir="ltr" className="relative w-full h-[168px] rounded-2xl bg-white/70 border-2 border-purple-300 overflow-hidden">
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-amber-100 to-amber-200 border-t-2 border-amber-300" />
          {buckets.map(({ id, flavor }) => {
            const isOpen = phase === 'peek' || opened.includes(id);
            const canPick = isPicking && !isOpen && picksLeft > 0 && !targetIsFull;
            const isMarked = marksPaid && id === PAID_BUCKET;
            return (
              <button
                key={id}
                type="button"
                data-testid={`shuffle-bucket-${id}`}
                disabled={!canPick || isDemonstrating}
                onClick={() => dispatch({ type: 'pickScoop', bucketId: id })}
                aria-label={!isOpen ? '?' : flavor ? (dict.items[flavor] ?? flavor) : dict.scoopEmpty}
                className={`absolute left-0 bottom-4 flex flex-col items-center justify-end ${canPick ? 'cursor-pointer hover:brightness-110' : 'cursor-default'}`}
                style={{
                  width: `${100 / buckets.length}%`,
                  transform: `translateX(${positions[id] * 100}%)`,
                  transition: `transform ${Math.max(80, swapMs - 60)}ms cubic-bezier(0.45, 0, 0.25, 1)`
                }}
              >
                <span className={`transition-all duration-300 ${isOpen ? 'opacity-100 translate-y-2' : 'opacity-0 translate-y-8 scale-75'}`}>
                  {flavor ? (
                    <ScoopSvg flavor={flavor} size={46} />
                  ) : (
                    <span className="flex h-[46px] items-center text-3xl leading-none">💨</span>
                  )}
                </span>
                <span
                  className={`relative z-20 w-[76px] max-w-[92%] h-4 rounded-t-xl border-2 border-purple-900 transition-transform duration-300 ${isMarked ? 'bg-amber-400' : 'bg-pink-400'}`}
                  style={{ transform: isOpen ? 'translateY(-52px) rotate(-10deg)' : undefined }}
                />
                <span
                  className={`relative z-10 w-[68px] max-w-[84%] h-[62px] rounded-b-2xl border-2 border-t-0 border-purple-900 flex items-center justify-center text-2xl shadow-lg ${
                    isMarked ? 'bg-gradient-to-b from-amber-100 to-amber-300' : 'bg-gradient-to-b from-purple-100 to-purple-300'
                  }`}
                >
                  {isMarked ? '⭐' : canPick ? <span className="font-black text-purple-900/50">?</span> : null}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 h-[52px]">
          {phase === 'peek' && (
            <button
              type="button"
              data-testid="shuffle-mix"
              disabled={isDemonstrating}
              onClick={() => dispatch({ type: 'startMix' })}
              className={`${BUTTON} bg-purple-800 enabled:hover:bg-purple-700 border-purple-950 text-white`}
            >
              🌀 <bdi>{dict.scoopMix}</bdi>
            </button>
          )}
          {!isPicking && (
            <button
              type="button"
              data-testid="shuffle-skip"
              disabled={isDemonstrating}
              onClick={() => dispatch({ type: 'skipMix' })}
              className={`${BUTTON} bg-white enabled:hover:bg-purple-50 border-purple-300 text-purple-900`}
            >
              ⏩ <bdi>{dict.scoopSkip}</bdi>
            </button>
          )}
          {isPicking && (
            <button
              type="button"
              data-testid="shuffle-leave"
              disabled={isDemonstrating}
              onClick={() => dispatch({ type: 'leaveShuffle' })}
              className={`${BUTTON} ${opened.length > 0 ? 'bg-emerald-500 enabled:hover:bg-emerald-600 border-emerald-800 text-white' : 'bg-white border-purple-300 text-purple-900'}`}
            >
              {targetIsUnfinished ? '🎒' : '✓'} <bdi>{targetIsUnfinished ? dict.scoopSaveCone : dict.scoopDone}</bdi>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ScoopShuffleGame;
