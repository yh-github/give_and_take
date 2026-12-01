import React from 'react';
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
 * Non-emoji animated oxygen gauge bar for diving levels (`underwater` & `shipwreck`).
 * Displays current/max air, low-air pulse warning, and live per-move item-weight cost.
 */
export function AirIndicator({
  air,
  level,
  isTransformed,
  isHeavy = false,
  airCost,
  onSwimToSurface
}: AirIndicatorProps) {
  if (!level.mechanics.hasAir || isTransformed) return null;

  const maxAir = getMaxAir(level);
  const clampedAir = Math.max(0, Math.min(maxAir, air));
  const fillPct = maxAir > 0 ? (clampedAir / maxAir) * 100 : 0;
  const effectiveAirCost = airCost ?? (isHeavy ? 2 : 1);
  const showWeightPenalty = isHeavy || effectiveAirCost > 1;
  const isCriticalAir = clampedAir <= Math.max(2, effectiveAirCost) || fillPct <= 25;

  const barColorClass = isCriticalAir
    ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-rose-400'
    : isHeavy
      ? 'bg-gradient-to-r from-amber-500 via-yellow-300 to-cyan-300'
      : 'bg-gradient-to-r from-sky-500 via-cyan-400 to-teal-200';

  return (
    <button
      type="button"
      data-testid="air-indicator"
      title={level.id === 'shipwreck' ? 'Swim back to Sea Witch' : 'Swim back to boat'}
      onClick={onSwimToSurface}
      className={`absolute top-3 left-[54%] transform -translate-x-1/2 flex items-center gap-2 z-[150] bg-sky-950/90 px-3 py-1.5 rounded-full border-2 backdrop-blur-md cursor-pointer hover:bg-sky-900/95 transition-colors select-none ${
        isCriticalAir
          ? 'border-rose-400/95 shadow-[0_4px_16px_rgba(244,63,94,0.5)] animate-pulse'
          : isHeavy
            ? 'border-amber-400/90 shadow-[0_4px_15px_rgba(245,158,11,0.45)] hover:border-amber-300'
            : 'border-cyan-300/80 shadow-[0_4px_15px_rgba(0,0,0,0.45)] hover:border-cyan-200'
      }`}
    >
      {/* Crisp SVG Oxygen Tank Icon */}
      <svg
        viewBox="0 0 20 20"
        aria-hidden="true"
        className={`w-4 h-4 shrink-0 ${isCriticalAir ? 'text-rose-300' : 'text-cyan-300'}`}
      >
        <rect x="7" y="1.5" width="6" height="2" rx="0.8" fill="currentColor" opacity="0.9" />
        <rect x="9.1" y="3.2" width="1.8" height="2" fill="currentColor" />
        <rect
          x="5.5"
          y="5"
          width="9"
          height="13.5"
          rx="3.2"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <line x1="8" y1="8.5" x2="8" y2="14.5" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
      </svg>

      {/* Granular Animated Oxygen Gauge Bar */}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={maxAir}
        aria-valuenow={clampedAir}
        className="relative w-24 sm:w-28 h-2.5 rounded-full bg-slate-950/90 border border-cyan-200/30 overflow-hidden shadow-inner"
      >
        <div
          data-testid="air-gauge-fill"
          className={`h-full rounded-full transition-all duration-300 ease-out ${barColorClass}`}
          style={{ width: `${fillPct}%` }}
        />
        {/* Subtle quarter-tank tick marks */}
        {[25, 50, 75].map((pct) => (
          <span
            key={pct}
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-px bg-sky-950/60 pointer-events-none"
            style={{ left: `${pct}%` }}
          />
        ))}
      </div>

      <span
        data-testid="air-count-badge"
        className={`text-[11px] font-mono font-black whitespace-nowrap ${
          isCriticalAir ? 'text-rose-200' : 'text-cyan-100'
        }`}
      >
        {clampedAir}/{maxAir}
      </span>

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
