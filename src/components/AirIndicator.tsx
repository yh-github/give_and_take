import React, { useEffect, useRef, useState } from 'react';
import { getLevelRules } from '../engine/index.ts';
import { getMaxAir } from '../logic/underwater.ts';
import type { LevelDefinition } from '../types/index.ts';

export interface AirIndicatorProps {
  air: number;
  level: LevelDefinition;
  isTransformed: boolean;
  isHeavy?: boolean;
  airCost?: number;
  onSwimToSurface: () => void;
}

/**
 * Clean animated oxygen gauge bar for diving levels (`underwater` & `shipwreck`).
 * Displays centered numeric air readout directly over the progress bar plus live weight cost,
 * and animates smoothly in/out when transforming between Human and Merman forms.
 */
export function AirIndicator({
  air,
  level,
  isTransformed,
  isHeavy = false,
  airCost,
  onSwimToSurface
}: AirIndicatorProps) {
  const prevTransformedRef = useRef(isTransformed);
  const prevLevelIdRef = useRef(level.id);
  const [transitionState, setTransitionState] = useState<'idle' | 'disappearing' | 'appearing'>('idle');

  useEffect(() => {
    if (prevLevelIdRef.current !== level.id) {
      prevLevelIdRef.current = level.id;
      prevTransformedRef.current = isTransformed;
      setTransitionState('idle');
      return;
    }

    const wasTransformed = prevTransformedRef.current;
    prevTransformedRef.current = isTransformed;
    if (wasTransformed === isTransformed) return;

    const nextState = isTransformed ? 'disappearing' : 'appearing';
    setTransitionState(nextState);
    const timer = window.setTimeout(() => {
      setTransitionState('idle');
    }, 850);
    return () => window.clearTimeout(timer);
  }, [isTransformed, level.id]);

  if (!level.mechanics.hasAir) return null;
  if (isTransformed && transitionState !== 'disappearing') return null;

  const isDisappearing = transitionState === 'disappearing';
  const isAppearing = transitionState === 'appearing';

  const maxAir = getMaxAir(level);
  const clampedAir = Math.max(0, Math.min(maxAir, air));
  const fillPct = maxAir > 0 ? (clampedAir / maxAir) * 100 : 0;
  const effectiveAirCost = airCost ?? (isHeavy ? 2 : 1);
  const showWeightPenalty = isHeavy || effectiveAirCost > 1;
  const isCriticalAir = clampedAir <= Math.max(2, effectiveAirCost) || fillPct <= 25;

  const barColorClass = isCriticalAir
    ? 'bg-gradient-to-r from-rose-600 via-amber-500 to-rose-400'
    : isHeavy
      ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-cyan-400'
      : 'bg-gradient-to-r from-sky-600 via-cyan-500 to-teal-300';

  const transitionClass = isDisappearing
    ? 'animate-air-bar-vanish pointer-events-none'
    : isAppearing
      ? 'animate-air-bar-appear'
      : '';

  const hasHull = Boolean(getLevelRules(level.id).sea?.hull);
  return (
    <button
      type="button"
      data-testid="air-indicator"
      data-air-transition={transitionState}
      title={hasHull ? 'Swim to Air Pocket' : 'Swim back to boat'}
      onClick={onSwimToSurface}
      className={`absolute top-3 left-[54%] transform -translate-x-1/2 flex items-center gap-1.5 z-[150] bg-sky-950/90 p-1 rounded-full border-2 backdrop-blur-md cursor-pointer hover:bg-sky-900/95 transition-colors select-none ${transitionClass} ${
        isCriticalAir
          ? 'border-rose-400/95 shadow-[0_4px_16px_rgba(244,63,94,0.5)] animate-pulse'
          : isHeavy
            ? 'border-amber-400/90 shadow-[0_4px_15px_rgba(245,158,11,0.45)] hover:border-amber-300'
            : 'border-cyan-300/80 shadow-[0_4px_15px_rgba(0,0,0,0.45)] hover:border-cyan-200'
      }`}
    >
      {/* Granular Animated Oxygen Gauge Bar with Centered Readout */}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={maxAir}
        aria-valuenow={clampedAir}
        className="relative w-28 sm:w-32 h-5 rounded-full bg-slate-950/95 border border-cyan-200/35 overflow-hidden shadow-inner flex items-center justify-center"
      >
        <div
          data-testid="air-gauge-fill"
          className={`absolute left-0 top-0 bottom-0 rounded-full transition-all duration-300 ease-out ${barColorClass}`}
          style={{ width: `${fillPct}%` }}
        />
        {/* Subtle quarter-tank tick marks */}
        {[25, 50, 75].map((pct) => (
          <span
            key={pct}
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-px bg-slate-950/45 pointer-events-none z-10"
            style={{ left: `${pct}%` }}
          />
        ))}
        <span
          data-testid="air-count-badge"
          className={`relative z-20 text-[11px] font-mono font-black tracking-tight whitespace-nowrap drop-shadow-[0_1px_2px_rgba(2,6,23,0.95)] ${
            isCriticalAir ? 'text-rose-100' : 'text-white'
          }`}
        >
          {clampedAir}/{maxAir}
        </span>
      </div>

      {showWeightPenalty && (
        <span
          data-testid="heavy-air-badge"
          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none whitespace-nowrap shadow-sm ${
            isHeavy ? 'bg-amber-400 text-stone-950' : 'bg-sky-800 text-cyan-100 border border-cyan-400/50'
          }`}
        >
          {isHeavy ? `🎒 -${effectiveAirCost}` : `-${effectiveAirCost}`}
        </span>
      )}
    </button>
  );
}

export default AirIndicator;
