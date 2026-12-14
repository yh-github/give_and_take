import type { TranslationDictionary } from '../../types/index.ts';
import type { EyeStyleId } from './eyeOverlays.tsx';

export interface NinjaGardenHudProps {
  adaptationMoves: number;
  requiredAdaptMoves: number;
  foundCount: number;
  totalNinjas: number;
  restoredShrines: number;
  totalShrines: number;
  cairnPhases: number;
  maxCairnPhases: number;
  heroInLight: boolean;
  sweepActive: boolean;
  sweepCoolingDown: boolean;
  debugMode?: boolean;
  eyeStyle?: EyeStyleId;
  onTriggerSweep: () => void;
  onToggleEyeStyle?: () => void;
  dict: TranslationDictionary;
}

export function NinjaGardenHud({
  adaptationMoves,
  requiredAdaptMoves,
  foundCount,
  totalNinjas,
  restoredShrines,
  totalShrines,
  cairnPhases,
  maxCairnPhases,
  heroInLight,
  sweepActive,
  sweepCoolingDown,
  debugMode = false,
  eyeStyle = 'glint',
  onTriggerSweep,
  onToggleEyeStyle,
  dict
}: NinjaGardenHudProps) {
  const isAdapted = !heroInLight && adaptationMoves >= requiredAdaptMoves;
  const adaptTooltip = heroInLight
    ? (dict.gardenAdaptLit || 'In warm light — eyes dazzled in darkness')
    : isAdapted
      ? (dict.gardenAdaptReady || 'Night vision adapted')
      : (dict.gardenAdaptAdjusting || 'Eyes adjusting to darkness');
  const progressTooltip =
    dict.gardenProgressTooltip || 'Ninjas found | Stone guardians awakened | Moon-Gate sockets';
  const isGoogly = eyeStyle === 'googly';
  const eyeStyleTooltip = isGoogly
    ? (dict.gardenEyeStyleGoogly || 'Eye style: Googly eyes (tap for realistic glint)')
    : (dict.gardenEyeStyleGlint || 'Eye style: Realistic glint (tap for googly eyes)');

  return (
    <div
      data-testid="ninja-garden-hud"
      onClick={(e) => e.stopPropagation()}
      className="absolute top-3 left-3 right-14 sm:right-16 z-[150] flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto"
    >
      <div
        data-testid="ninja-adaptation-badge"
        title={adaptTooltip}
        aria-label={adaptTooltip}
        className={`px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center gap-1 ${
          heroInLight
            ? 'bg-amber-950/85 border-amber-500/50 text-amber-200'
            : isAdapted
              ? 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200'
              : 'bg-slate-900/85 border-slate-500/60 text-slate-300'
        }`}
      >
        <span>{heroInLight ? '🔥' : isAdapted ? '👁️' : '🌒'}</span>
        <span>
          {heroInLight
            ? ''
            : isAdapted
              ? '✓'
              : `${adaptationMoves}/${requiredAdaptMoves}`}
        </span>
      </div>

      {debugMode && (
        <button
          type="button"
          data-testid="ninja-sweep-button"
          disabled={sweepActive || sweepCoolingDown}
          onClick={onTriggerSweep}
          className={`px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center gap-1 transition-all ${
            sweepActive
              ? 'bg-amber-400 border-amber-100 text-stone-950 scale-105 shadow-amber-400/50'
              : sweepCoolingDown
                ? 'bg-slate-900/60 border-slate-700 text-slate-500 cursor-not-allowed opacity-60'
                : 'bg-slate-900/90 hover:bg-amber-950/90 border-amber-400/70 text-amber-200 cursor-pointer'
          }`}
        >
          <span>🔦</span>
        </button>
      )}

      <div
        data-testid="ninja-progress-badge"
        title={progressTooltip}
        aria-label={progressTooltip}
        className="px-2.5 py-1.5 rounded-full bg-slate-900/85 border border-slate-600 text-slate-100 text-xs font-bold shadow-md flex items-center gap-2"
      >
        <span>🥷 {foundCount}/{totalNinjas}</span>
        {totalShrines > 0 && (
          <>
            <span className="text-slate-500">|</span>
            <span>🗿 {restoredShrines}/{totalShrines}</span>
          </>
        )}
        <span className="text-slate-500">|</span>
        <span>⛩️ {cairnPhases}/{maxCairnPhases}</span>
      </div>

      {onToggleEyeStyle && (
        <button
          type="button"
          data-testid="ninja-eye-style-toggle"
          data-eye-style={eyeStyle}
          aria-pressed={isGoogly}
          title={eyeStyleTooltip}
          aria-label={eyeStyleTooltip}
          onClick={(e) => {
            e.stopPropagation();
            onToggleEyeStyle();
          }}
          className={`min-w-[36px] min-h-[32px] px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center justify-center transition-colors cursor-pointer ${
            isGoogly
              ? 'bg-cyan-950/90 hover:bg-cyan-900/90 border-cyan-300/80 text-cyan-100'
              : 'bg-slate-900/85 hover:bg-slate-800/90 border-slate-600 text-amber-200'
          }`}
        >
          <svg
            viewBox="0 0 24 12"
            width="20"
            height="10"
            className="pointer-events-none"
            aria-hidden="true"
          >
            {isGoogly ? (
              <>
                <circle cx="6.5" cy="6" r="5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />
                <circle cx="7.8" cy="5.4" r="2.2" fill="#090d16" />
                <circle cx="7.0" cy="4.6" r="0.7" fill="#ffffff" />
                <circle cx="17.5" cy="6" r="5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />
                <circle cx="18.8" cy="5.4" r="2.2" fill="#090d16" />
                <circle cx="18.0" cy="4.6" r="0.7" fill="#ffffff" />
              </>
            ) : (
              <>
                <ellipse cx="6.5" cy="6" rx="5.2" ry="2.6" fill="rgba(251, 191, 36, 0.35)" />
                <path d="M2 6 Q6.5 3.3 11 6 Q6.5 8.4 2 6 Z" fill="#fef9c3" />
                <circle cx="7.3" cy="5.4" r="0.7" fill="#ffffff" />
                <ellipse cx="17.5" cy="6" rx="5.2" ry="2.6" fill="rgba(251, 191, 36, 0.35)" />
                <path d="M13 6 Q17.5 3.3 22 6 Q17.5 8.4 13 6 Z" fill="#fef9c3" />
                <circle cx="18.3" cy="5.4" r="0.7" fill="#ffffff" />
              </>
            )}
          </svg>
        </button>
      )}
    </div>
  );
}
