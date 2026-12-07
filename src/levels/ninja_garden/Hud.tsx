import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type { TranslationDictionary } from '../../types/index.ts';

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
  bellCoolingDown?: boolean;
  debugMode?: boolean;
  onTriggerSweep: () => void;
  onRingGong: () => void;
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
  bellCoolingDown = false,
  debugMode = false,
  onTriggerSweep,
  onRingGong,
  dict
}: NinjaGardenHudProps) {
  const isAdapted = !heroInLight && adaptationMoves >= requiredAdaptMoves;
  const adaptTooltip = heroInLight
    ? (dict.gardenAdaptLit || 'In warm light — eyes dazzled in darkness')
    : isAdapted
      ? (dict.gardenAdaptReady || 'Night vision adapted')
      : (dict.gardenAdaptAdjusting || 'Eyes adjusting to darkness');
  const progressTooltip =
    dict.gardenProgressTooltip || 'Ninjas found | Stone sanctuaries restored | Cairn balanced';
  const bellTooltip =
    dict.gardenBellTooltip || 'Ring the Temple Bell to startle hidden ninjas';

  return (
    <div
      data-testid="ninja-garden-hud"
      onClick={(e) => e.stopPropagation()}
      className="absolute top-3 left-3 z-[150] flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto"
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
        <span className="inline-flex items-center gap-1">
          <SpriteIcon id="stone_token" emoji="🪨" /> {cairnPhases}/{maxCairnPhases}
        </span>
      </div>

      {foundCount < totalNinjas && (
        <button
          type="button"
          data-testid="ninja-gong-button"
          title={bellTooltip}
          aria-label={bellTooltip}
          disabled={bellCoolingDown}
          onClick={onRingGong}
          className={`px-2.5 py-1.5 rounded-full border text-xs font-bold shadow-md flex items-center gap-1 transition-colors ${
            bellCoolingDown
              ? 'bg-stone-900/60 border-stone-700 text-stone-500 cursor-not-allowed opacity-60'
              : 'bg-stone-900/85 hover:bg-stone-800 border-amber-500/60 text-amber-200 cursor-pointer'
          }`}
        >
          <span>🔔</span>
        </button>
      )}
    </div>
  );
}
