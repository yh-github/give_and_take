import React, { useEffect, useRef, useState } from 'react';
import type { TranslationDictionary } from '../../types/index.ts';

export interface RapidsResult {
  caughtBonusItems: string[];
  bumpCount: number;
}

export interface WaterfallRapidsMiniGameProps {
  dict: TranslationDictionary;
  onComplete: (result: RapidsResult) => void;
}

interface RapidsObject {
  id: number;
  kind: 'rock' | 'driftwood' | 'rope';
  lane: 0 | 1 | 2;
  yAtStart: number; // Progress Y (0..100 downriver distance) when active
  collectedOrHit?: boolean;
}

const RAPIDS_DURATION_MS = 8500;
const PLUNGE_DURATION_MS = 1200;
const LANE_X = [68, 160, 252] as const;

const COURSE_OBJECTS: readonly RapidsObject[] = [
  { id: 1, kind: 'rock', lane: 1, yAtStart: 22 },
  { id: 2, kind: 'driftwood', lane: 0, yAtStart: 38 },
  { id: 3, kind: 'rock', lane: 2, yAtStart: 50 },
  { id: 4, kind: 'rock', lane: 0, yAtStart: 64 },
  { id: 5, kind: 'rope', lane: 2, yAtStart: 76 },
  { id: 6, kind: 'rock', lane: 1, yAtStart: 88 }
];

/**
 * Short forgiving Act 1 river-rapids steering run ending in a waterfall plunge into Act 2 Cove.
 */
export function WaterfallRapidsMiniGame({
  dict,
  onComplete
}: WaterfallRapidsMiniGameProps) {
  const [lane, setLane] = useState<0 | 1 | 2>(1);
  const [progress, setProgress] = useState(0); // 0..100
  const [phase, setPhase] = useState<'rapids' | 'plunge'>('rapids');
  const [bumpCount, setBumpCount] = useState(0);
  const [caughtBonusItems, setCaughtBonusItems] = useState<string[]>([]);
  const [hitIds, setHitIds] = useState<Set<number>>(() => new Set());
  const [shakeTick, setShakeTick] = useState(0);

  const laneRef = useRef<0 | 1 | 2>(1);
  const progressRef = useRef(0);
  const hitIdsRef = useRef<Set<number>>(new Set());
  const caughtRef = useRef<string[]>([]);
  const bumpRef = useRef(0);
  const completedRef = useRef(false);

  laneRef.current = lane;

  const steer = (dir: -1 | 1) => {
    setLane((prev) => {
      const next = Math.max(0, Math.min(2, prev + dir)) as 0 | 1 | 2;
      laneRef.current = next;
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        steer(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        steer(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const tickMs = 60;
    const step = (tickMs / RAPIDS_DURATION_MS) * 100;
    let plungeTimer: ReturnType<typeof setTimeout> | null = null;

    const timer = setInterval(() => {
      const next = Math.min(100, progressRef.current + step);
      progressRef.current = next;
      setProgress(next);

      for (const obj of COURSE_OBJECTS) {
        if (hitIdsRef.current.has(obj.id)) continue;
        if (Math.abs(next - obj.yAtStart) <= 4.5 && obj.lane === laneRef.current) {
          hitIdsRef.current.add(obj.id);
          setHitIds(new Set(hitIdsRef.current));
          if (obj.kind === 'rock') {
            bumpRef.current += 1;
            setBumpCount(bumpRef.current);
            setShakeTick((t) => t + 1);
          } else {
            caughtRef.current = [...caughtRef.current, obj.kind];
            setCaughtBonusItems([...caughtRef.current]);
          }
        }
      }

      if (next >= 100) {
        clearInterval(timer);
        setPhase('plunge');
        plungeTimer = setTimeout(() => {
          if (!completedRef.current) {
            completedRef.current = true;
            onComplete({
              caughtBonusItems: caughtRef.current,
              bumpCount: bumpRef.current
            });
          }
        }, PLUNGE_DURATION_MS);
      }
    }, tickMs);

    return () => {
      clearInterval(timer);
      if (plungeTimer) clearTimeout(plungeTimer);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete({
      caughtBonusItems: caughtRef.current,
      bumpCount: bumpRef.current
    });
  };

  return (
    <div
      data-testid="waterfall-rapids-minigame"
      className="absolute inset-0 z-[210] bg-slate-950/90 flex flex-col items-center justify-center p-3 sm:p-5 select-none"
    >
      <div className="w-full max-w-md bg-stone-900/95 border-2 border-cyan-500/70 rounded-3xl shadow-2xl p-3 sm:p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-xl font-black text-cyan-200 tracking-wide">
            {dict.waterfallRapidsTitle || '🌊 Waterfall Rapids'}
          </h2>
          <button
            type="button"
            data-testid="rapids-skip-btn"
            onClick={handleSkip}
            className="px-3 py-1 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-xs font-sans font-bold text-amber-200 cursor-pointer"
          >
            {dict.waterfallSkipToCove || 'Skip to Cove ⏩'}
          </button>
        </div>

        <p className="text-xs font-sans text-cyan-100/80 leading-snug">
          {dict.waterfallRapidsHint || 'Steer with ◀ ▶ or tap left/right — dodge boulders and snag floating flotsam before the drop!'}
        </p>

        {/* Live Rushing River Viewport */}
        <div
          className={`relative w-full aspect-[320/360] rounded-2xl overflow-hidden border-2 border-cyan-700/80 bg-[#083344] ${
            shakeTick > 0 ? 'animate-troll-mad' : ''
          }`}
          key={shakeTick}
        >
          <svg viewBox="0 0 320 360" className="w-full h-full">
            <defs>
              <linearGradient id="rapids-water" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0e7490" />
                <stop offset="65%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>

            {/* Rocky Gorge Banks */}
            <rect width="320" height="360" fill="#334155" />
            <rect x="26" y="0" width="268" height="360" fill="url(#rapids-water)" />

            {/* Moving Foam Streaks */}
            {[64, 128, 192, 256].map((fx, i) => (
              <line
                key={fx}
                x1={fx}
                y1="0"
                x2={fx}
                y2="360"
                stroke="#bae6fd"
                strokeWidth="3"
                strokeDasharray="18 28"
                opacity="0.45"
                className="animate-waterfall-streak"
                style={{ animationDelay: `${i * -0.22}s` }}
              />
            ))}

            {/* Approaching Waterfall Horizon Rim in final 20% */}
            {progress >= 72 && (
              <g>
                <rect x="26" y="318" width="268" height="42" fill="#e0f2fe" opacity="0.72" />
                <line x1="26" y1="318" x2="294" y2="318" stroke="#f8fafc" strokeWidth="6" strokeDasharray="14 10" />
              </g>
            )}

            {/* Incoming Boulders & Flotsam */}
            {COURSE_OBJECTS.map((obj) => {
              if (hitIds.has(obj.id)) return null;
              const relDelta = obj.yAtStart - progress;
              if (relDelta < -12 || relDelta > 34) return null;
              const screenY = 265 - relDelta * 8.2;
              const cx = LANE_X[obj.lane];
              return (
                <g key={obj.id} transform={`translate(${cx}, ${screenY})`}>
                  {obj.kind === 'rock' ? (
                    <>
                      <ellipse cx="0" cy="6" rx="22" ry="9" fill="#bae6fd" opacity="0.55" />
                      <polygon points="-18,8 -10,-12 8,-14 18,6 4,13" fill="#475569" stroke="#1e293b" strokeWidth="2.5" />
                    </>
                  ) : (
                    <>
                      <circle r="19" fill="#fbbf24" opacity="0.22" />
                      <text x="0" y="7" textAnchor="middle" fontSize="24">
                        {obj.kind === 'driftwood' ? '🪵' : '🪢'}
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {/* Hero on Raft */}
            <g
              transform={`translate(${LANE_X[lane]}, ${phase === 'plunge' ? 328 : 265})`}
              style={{ transition: 'transform 160ms ease-out' }}
            >
              <ellipse cx="0" cy="14" rx="28" ry="10" fill="#bae6fd" opacity="0.55" />
              <rect x="-24" y="-8" width="48" height="32" rx="6" fill="#92400e" stroke="#451a03" strokeWidth="2.5" />
              <line x1="-12" y1="-8" x2="-12" y2="24" stroke="#fcd34d" strokeWidth="2.5" />
              <line x1="12" y1="-8" x2="12" y2="24" stroke="#fcd34d" strokeWidth="2.5" />
              <text x="0" y="13" textAnchor="middle" fontSize="24">🤠</text>
            </g>
          </svg>

          {/* Transparent left/right tap steer halves */}
          <div className="absolute inset-0 grid grid-cols-2">
            <button
              type="button"
              data-testid="rapids-steer-left"
              aria-label="Steer Left"
              onClick={() => steer(-1)}
              className="w-full h-full bg-transparent hover:bg-cyan-300/10 active:bg-cyan-300/20 cursor-pointer flex items-end justify-start p-3"
            >
              <span className="px-2.5 py-1 rounded-full bg-slate-950/75 border border-cyan-400/60 text-cyan-100 text-xs font-bold">
                ◀
              </span>
            </button>
            <button
              type="button"
              data-testid="rapids-steer-right"
              aria-label="Steer Right"
              onClick={() => steer(1)}
              className="w-full h-full bg-transparent hover:bg-cyan-300/10 active:bg-cyan-300/20 cursor-pointer flex items-end justify-end p-3"
            >
              <span className="px-2.5 py-1 rounded-full bg-slate-950/75 border border-cyan-400/60 text-cyan-100 text-xs font-bold">
                ▶
              </span>
            </button>
          </div>

          {phase === 'plunge' && (
            <div
              data-testid="rapids-plunge-phase"
              className="absolute inset-0 bg-cyan-950/75 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-4"
            >
              <div className="text-5xl animate-bounce">💦</div>
              <div className="mt-2 text-lg font-black text-white">🌊 OVER THE FALLS! 🌊</div>
            </div>
          )}
        </div>

        {/* Bottom Progress & Bonus Loot HUD */}
        <div className="flex items-center justify-between gap-2 text-xs font-sans">
          <div className="flex items-center gap-1.5 text-amber-200 font-bold">
            <span>{caughtBonusItems.length > 0 ? caughtBonusItems.map((i) => (i === 'driftwood' ? '🪵' : '🪢')).join(' ') : '⛵'}</span>
            <span>{bumpCount > 0 ? `💥 ${bumpCount}` : '✓ Clean Run'}</span>
          </div>
          <div className="flex-1 h-2 rounded-full bg-stone-800 overflow-hidden border border-stone-700">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-sky-300 transition-all duration-100"
              style={{ width: `${Math.round(progress)}%` }}
            />
          </div>
          <span className="text-cyan-200 font-mono font-bold">{Math.round(progress)}%</span>
        </div>
      </div>
    </div>
  );
}

export default WaterfallRapidsMiniGame;
