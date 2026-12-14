import React, { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { isPointInVisibilityPolygon } from '../../logic/visibility.ts';
import {
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  LOW_COVER_PROPS,
  TEMPLE_GONG_POS,
  WIND_FOLIAGE,
  type GardenBrazierSpec
} from './data.ts';
import type { BrazierLightPolygon } from './logic.ts';
import { LowCoverPropSVG, PropImage, WindFoliageSVG } from './sprites.tsx';

export const LANTERN_HOLD_TOGGLE_MS = 420;

/**
 * Computes consistent Y-depth CSS `zIndex` for garden props and actors so everything
 * stays strictly in `20..160`, below the darkness veil (`185`) and speech bubbles (`230`).
 */
export function gardenYToZ(y: number): number {
  return 20 + Math.round(y * 1.4);
}

const RAIN_TILE_DATA_URL =
  'url("data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="160" viewBox="0 0 120 160">' +
      '<g stroke="#bae6fd" stroke-width="1.35" stroke-linecap="round" opacity="0.52">' +
        '<line x1="18" y1="12" x2="10" y2="38"/>' +
        '<line x1="64" y1="24" x2="55" y2="54"/>' +
        '<line x1="102" y1="8" x2="94" y2="32"/>' +
        '<line x1="36" y1="86" x2="27" y2="116"/>' +
        '<line x1="82" y1="98" x2="74" y2="126"/>' +
        '<line x1="112" y1="118" x2="104" y2="146"/>' +
      '</g>' +
    '</svg>'
  ) +
  '")';

export const StaticSceneryPropsLayer = React.memo(function StaticSceneryPropsLayer({
  sakuraProgress,
  restorationProgress,
  windIntensity = 0.7,
  mysticalAwakening = false
}: {
  sakuraProgress: number;
  restorationProgress: number;
  windIntensity?: number;
  mysticalAwakening?: boolean;
}) {
  const windAmp = Number((0.78 + Math.max(0, Math.min(1.2, windIntensity)) * 0.44).toFixed(2));
  return (
    <div className="absolute inset-0 pointer-events-none" style={{ ['--wind-amp' as string]: String(windAmp) }}>
      {GARDEN_PROPS.map(prop => (
        <div
          key={prop.id}
          data-testid={`garden-prop-${prop.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[78%] pointer-events-none"
          style={{ left: `${prop.x}%`, top: `${prop.y}%`, zIndex: gardenYToZ(prop.y) }}
        >
          <PropImage
            prop={prop}
            restorationProgress={sakuraProgress}
            mysticalAwakening={mysticalAwakening}
          />
        </div>
      ))}

      {LOW_COVER_PROPS.map((cover) => (
        <div
          key={cover.id}
          data-testid={`low-cover-${cover.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[68%] pointer-events-none"
          style={{ left: `${cover.x}%`, top: `${cover.y}%`, zIndex: gardenYToZ(cover.y) }}
        >
          <LowCoverPropSVG
            kind={cover.kind}
            x={cover.x}
            y={cover.y}
            restorationProgress={restorationProgress}
            mysticalAwakening={mysticalAwakening}
          />
        </div>
      ))}

      {WIND_FOLIAGE.map(fol => (
        <div
          key={fol.id}
          data-testid={`wind-foliage-${fol.id}`}
          className="absolute transform -translate-x-1/2 -translate-y-[76%] pointer-events-none"
          style={{ left: `${fol.x}%`, top: `${fol.y}%`, zIndex: gardenYToZ(fol.y) }}
        >
          <WindFoliageSVG foliage={fol} />
        </div>
      ))}
    </div>
  );
});

export const ToroBraziersLayer = React.memo(function ToroBraziersLayer({
  litBraziers,
  brazierPolygons,
  spookedSpotId,
  spookReason,
  mysticalAwakening = false,
  onToggleBrazier
}: {
  litBraziers: readonly string[];
  brazierPolygons: readonly BrazierLightPolygon[];
  spookedSpotId: string | null;
  spookReason: 'bright' | 'adapting' | 'hidden' | null;
  mysticalAwakening?: boolean;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
}) {
  const [holdState, setHoldState] = useState<{ id: string; progress: number; isLit: boolean } | null>(null);
  const [quickTapHintId, setQuickTapHintId] = useState<string | null>(null);
  const holdRef = useRef<{ brazier: GardenBrazierSpec; timerId: number; startedAt: number; completed: boolean } | null>(null);

  const clearActiveHold = () => {
    if (holdRef.current) {
      window.clearInterval(holdRef.current.timerId);
      holdRef.current = null;
    }
    setHoldState(null);
  };

  useEffect(() => {
    return () => {
      if (holdRef.current) {
        window.clearInterval(holdRef.current.timerId);
        holdRef.current = null;
      }
    };
  }, []);

  const spookedSpotObj = spookedSpotId && spookReason === 'bright'
    ? HIDING_SPOTS.find(s => s.id === spookedSpotId)
    : null;

  const startHold = (brazier: GardenBrazierSpec, isLit: boolean, e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    clearActiveHold();
    const startedAt = Date.now();
    setHoldState({ id: brazier.id, progress: 0.05, isLit });

    const timerId = window.setInterval(() => {
      const ref = holdRef.current;
      if (!ref || ref.brazier.id !== brazier.id) return;
      const elapsed = Date.now() - ref.startedAt;
      const progress = Math.min(1, elapsed / LANTERN_HOLD_TOGGLE_MS);
      if (progress >= 1 && !ref.completed) {
        ref.completed = true;
        window.clearInterval(ref.timerId);
        holdRef.current = null;
        setHoldState(null);
        onToggleBrazier(brazier, e as unknown as MouseEvent);
      } else {
        setHoldState({ id: brazier.id, progress, isLit });
      }
    }, 30);

    holdRef.current = { brazier, timerId, startedAt, completed: false };
  };

  const endHold = (brazierId: string, e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const ref = holdRef.current;
    if (ref && ref.brazier.id === brazierId && !ref.completed) {
      setQuickTapHintId(brazierId);
      window.setTimeout(() => {
        setQuickTapHintId(prev => (prev === brazierId ? null : prev));
      }, 650);
    }
    clearActiveHold();
  };

  return (
    <>
      {GARDEN_BRAZIERS.map(brazier => {
        const isLit = litBraziers.includes(brazier.id);
        const visualZ = gardenYToZ(brazier.y);
        const poly = brazierPolygons.find(p => p.id === brazier.id);
        const isBlockingSpooked = Boolean(
          isLit &&
          spookedSpotObj &&
          poly &&
          isPointInVisibilityPolygon({ x: spookedSpotObj.x, y: spookedSpotObj.y * GARDEN_SCREENS }, poly.points)
        );
        const activeHold = holdState && holdState.id === brazier.id ? holdState : null;
        const showQuickHint = quickTapHintId === brazier.id;
        const ringCircumference = 2 * Math.PI * 22;

        return (
          <React.Fragment key={brazier.id}>
            {/* Depth-sorted visual sprite strictly below dark veil (`185`) & speaking bubbles (`230`) */}
            <div
              className="absolute transform -translate-x-1/2 -translate-y-[74%] pointer-events-none"
              style={{ left: `${brazier.x}%`, top: `${brazier.y}%`, zIndex: visualZ }}
            >
              {isBlockingSpooked && (
                <div
                  data-testid={`blocking-toro-ring-${brazier.id}`}
                  className="absolute inset-[-45%] rounded-full border-4 border-amber-300 pointer-events-none animate-ping"
                />
              )}
              {isLit && (
                <div
                  className="absolute inset-[-70%] rounded-full pointer-events-none"
                  style={{
                    background: mysticalAwakening
                      ? 'radial-gradient(circle, rgba(103,232,249,0.72) 0%, rgba(45,212,191,0.34) 48%, rgba(251,191,36,0.16) 66%, transparent 80%)'
                      : 'radial-gradient(circle, rgba(251,191,36,0.44) 0%, rgba(245,158,11,0.14) 55%, transparent 78%)'
                  }}
                />
              )}
              <img
                src={isLit ? './sprites/stone_lantern_lit.png' : './sprites/stone_lantern_unlit.png'}
                alt="Tōrō Lantern"
                className="w-[10.8cqw] h-[12.2cqw] object-contain select-none drop-shadow-lg"
                draggable={false}
              />
            </div>

            {/* Interactive Hold-to-Toggle hitbox above darkness veil (`188`) */}
            <button
              type="button"
              data-testid={`garden-brazier-${brazier.id}`}
              data-brazier-kind="toro"
              data-lit={isLit ? 'true' : 'false'}
              data-holding={activeHold ? 'true' : 'false'}
              aria-label={brazier.name}
              onPointerDown={(e) => startHold(brazier, isLit, e)}
              onPointerUp={(e) => endHold(brazier.id, e)}
              onPointerLeave={(e) => endHold(brazier.id, e)}
              onPointerCancel={(e) => endHold(brazier.id, e)}
              onClick={(e) => {
                e.stopPropagation();
                // Allow keyboard Enter/Space (`detail === 0`) while keeping pointer clicks hold-gated (`10C`)
                if (e.detail === 0) {
                  onToggleBrazier(brazier, e);
                }
              }}
              className="absolute transform -translate-x-1/2 -translate-y-[74%] w-[10.8cqw] h-[12.2cqw] cursor-pointer bg-transparent border-0 p-0 focus:outline-none touch-none"
              style={{ left: `${brazier.x}%`, top: `${brazier.y}%`, zIndex: 188 }}
            >
              {activeHold && (
                <svg
                  data-testid={`lantern-hold-ring-${brazier.id}`}
                  viewBox="0 0 56 56"
                  className="absolute inset-[-12%] w-[124%] h-[124%] pointer-events-none -rotate-90"
                >
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke="rgba(15, 23, 42, 0.72)"
                    strokeWidth="4.5"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke={activeHold.isLit ? '#94a3b8' : '#fbbf24'}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringCircumference * (1 - activeHold.progress)}
                  />
                </svg>
              )}
              {showQuickHint && !activeHold && (
                <div
                  data-testid={`lantern-hold-hint-${brazier.id}`}
                  className="absolute -top-4 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-slate-950/95 border border-amber-400/80 text-[2.8cqw] sm:text-xs font-bold text-amber-200 whitespace-nowrap pointer-events-none shadow-md"
                >
                  {isLit ? '💨 Hold' : '🔥 Hold'}
                </div>
              )}
            </button>
          </React.Fragment>
        );
      })}
    </>
  );
});

export const TempleGongLayer = React.memo(function TempleGongLayer({
  bellRippleActive,
  bellCoolingDown,
  bellRippleAt,
  onRingGong
}: {
  bellRippleActive: boolean;
  bellCoolingDown: boolean;
  bellRippleAt: number | null;
  onRingGong?: (e: MouseEvent) => void;
}) {
  return (
    <>
      <div
        className="absolute pointer-events-none"
        style={{
          left: `${TEMPLE_GONG_POS.x}%`,
          top: `${TEMPLE_GONG_POS.y}%`,
          transform: 'translate3d(-50%, -74%, 0)',
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
          zIndex: gardenYToZ(TEMPLE_GONG_POS.y)
        }}
      >
        <div
          aria-hidden="true"
          className="absolute left-[14%] right-[14%] -bottom-[3%] h-[18%] rounded-full bg-slate-950/55 blur-[2px] pointer-events-none"
        />
        <img
          src="./sprites/temple_gong.png"
          alt="Temple Gong"
          className={`relative w-[12.6cqw] h-[12.6cqw] object-contain select-none ${
            bellRippleActive ? 'animate-garden-gong-swing' : ''
          }`}
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden'
          }}
          draggable={false}
        />
      </div>

      {bellRippleActive && (
        <div
          key={`bell-ripple-${bellRippleAt}`}
          data-testid="ninja-bell-ripple"
          className="absolute rounded-full border-2 border-amber-300/80 shadow-[0_0_24px_rgba(251,191,36,0.5)] pointer-events-none animate-garden-bell-ripple"
          style={{
            left: `${TEMPLE_GONG_POS.x}%`,
            top: `${TEMPLE_GONG_POS.y - 2}%`,
            width: '40cqw',
            height: '40cqw',
            zIndex: 186
          }}
        />
      )}

      <button
        type="button"
        data-testid="garden-temple-gong"
        aria-label="Temple Gong"
        disabled={bellCoolingDown}
        onClick={(e) => {
          e.stopPropagation();
          onRingGong?.(e);
        }}
        className={`absolute w-[12.6cqw] h-[12.6cqw] bg-transparent border-0 p-0 focus:outline-none ${
          bellCoolingDown ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
        style={{
          left: `${TEMPLE_GONG_POS.x}%`,
          top: `${TEMPLE_GONG_POS.y}%`,
          transform: 'translate3d(-50%, -74%, 0)',
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
          WebkitTapHighlightColor: 'transparent',
          zIndex: 188
        }}
      />
    </>
  );
});

export const RainSheetLayer = React.memo(function RainSheetLayer() {
  return (
    <div
      data-testid="ninja-rain-layer"
      className="absolute inset-0 pointer-events-none overflow-hidden opacity-65"
    >
      <div
        className="absolute -top-[160px] inset-x-0 bottom-0 animate-garden-rain-tile"
        style={{
          backgroundImage: RAIN_TILE_DATA_URL,
          backgroundRepeat: 'repeat',
          backgroundSize: '120px 160px'
        }}
      />
    </div>
  );
});

export const DriftingLeavesLayer = React.memo(function DriftingLeavesLayer({
  leafCount,
  sakuraProgress,
  windIntensity
}: {
  leafCount: number;
  sakuraProgress: number;
  windIntensity: number;
}) {
  const durSec = Math.max(7, Math.round(14 - windIntensity * 5));
  const cappedCount = Math.min(6, Math.max(2, Math.round(leafCount * 0.35)));
  const streakCount = windIntensity >= 0.65 ? 2 : 1;

  return (
    <>
      {Array.from({ length: cappedCount }).map((_, idx) => {
        const topPct = (5 + idx * 14.5) % 86;
        const delaySec = -((idx * 2.1) % durSec);
        const isPetal = sakuraProgress >= 0.55 && idx % 2 === 0;
        return (
          <div
            key={`wind-leaf-${idx}`}
            data-testid={`wind-leaf-${idx}`}
            className="absolute pointer-events-none animate-garden-leaf-drift"
            style={{
              left: 0,
              top: `${topPct}%`,
              animationDuration: `${durSec + (idx % 3) * 1.5}s`,
              animationDelay: `${delaySec}s`
            }}
          >
            {isPetal ? (
              <svg viewBox="0 0 16 16" className="w-[2.1cqw] h-[2.1cqw] select-none" aria-hidden="true">
                <path
                  d="M8 2 C11.5 2.5 13.5 6 12.2 10.2 C10.8 13.5 5.2 13.5 3.8 10.2 C2.5 6 4.5 2.5 8 2 Z"
                  fill="#fbcfe8"
                  stroke="#9d174d"
                  strokeOpacity="0.45"
                  strokeWidth="0.9"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 18 12" className="w-[2.4cqw] h-[1.6cqw] select-none" aria-hidden="true">
                <path
                  d="M1 7 C4.5 2 11.5 1.5 17 4.5 C12.5 9.5 6 10.5 1 7 Z"
                  fill={idx % 3 === 0 ? '#7f8c46' : '#8a6236'}
                  stroke="#0f172a"
                  strokeOpacity="0.6"
                  strokeWidth="0.9"
                />
              </svg>
            )}
          </div>
        );
      })}

      {Array.from({ length: streakCount }).map((_, idx) => (
        <div
          key={`wind-streak-${idx}`}
          data-testid={`wind-streak-${idx}`}
          className="absolute pointer-events-none animate-garden-wind-streak"
          style={{
            left: 0,
            top: `${18 + idx * 38}%`,
            animationDuration: `${Math.max(4.8, 7.5 - windIntensity * 2)}s`,
            animationDelay: `${-(idx * 3.1)}s`
          }}
        >
          <svg viewBox="0 0 120 14" className="w-[20cqw] h-[2.4cqw] select-none" aria-hidden="true">
            <path
              d="M4 9 Q46 2 114 7"
              fill="none"
              stroke="rgba(186, 230, 253, 0.45)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      ))}
    </>
  );
});

export const KoiPondLayer = React.memo(function KoiPondLayer({
  koiRestored,
  restorationProgress
}: {
  koiRestored: boolean;
  restorationProgress: number;
}) {
  const showLife = koiRestored || restorationProgress > 0.35;
  return (
    <div
      data-testid="ninja-koi-pond"
      className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
      style={{ left: '28.5%', top: '40.5%', width: '32cqw', height: '14cqw', zIndex: 5 }}
    >
      <div
        className="relative w-full h-full rounded-full transition-opacity duration-700 overflow-hidden"
        style={{
          background: koiRestored
            ? 'radial-gradient(circle, rgba(34,211,238,0.36) 0%, rgba(8,145,178,0.16) 58%, transparent 76%)'
            : `radial-gradient(circle, rgba(34,211,238,${(restorationProgress * 0.22).toFixed(2)}) 0%, transparent 72%)`
        }}
      >
        {showLife && (
          <svg viewBox="0 0 160 70" className="w-full h-full opacity-80" aria-hidden="true">
            <ellipse
              cx="66"
              cy="34"
              rx="22"
              ry="9"
              fill="none"
              stroke="rgba(165, 243, 252, 0.35)"
              strokeWidth="1"
            />
            <ellipse
              cx="104"
              cy="40"
              rx="16"
              ry="7"
              fill="none"
              stroke="rgba(165, 243, 252, 0.28)"
              strokeWidth="0.9"
            />
            {koiRestored && (
              <>
                <g className="animate-garden-koi-orbit" style={{ transformOrigin: '80px 35px' }}>
                  <ellipse cx="64" cy="34" rx="5.5" ry="2.2" fill="#fb923c" opacity="0.82" />
                  <ellipse cx="60" cy="34" rx="2.5" ry="1.4" fill="#fef3c7" opacity="0.75" />
                </g>
                <g
                  className="animate-garden-koi-orbit"
                  style={{ transformOrigin: '80px 35px', animationDelay: '-9s' }}
                >
                  <ellipse cx="92" cy="38" rx="4.8" ry="1.9" fill="#f8fafc" opacity="0.78" />
                  <ellipse cx="90" cy="38" rx="2.0" ry="1.2" fill="#ef4444" opacity="0.75" />
                </g>
              </>
            )}
          </svg>
        )}
        {koiRestored && (
          <>
            <img
              src="./sprites/pond_lily.png"
              alt=""
              className="absolute left-[22%] top-[24%] w-[4.4cqw] h-[3.4cqw] object-contain opacity-90 drop-shadow-sm"
              draggable={false}
            />
            <img
              src="./sprites/pond_lily.png"
              alt=""
              className="absolute right-[24%] bottom-[22%] w-[3.8cqw] h-[2.9cqw] object-contain opacity-85 drop-shadow-sm"
              draggable={false}
            />
          </>
        )}
      </div>
    </div>
  );
});

/**
 * Shallow mossy marsh wallow grounding the East Terrace Water Buffalo herd (`WATER_BUFFALO_HERD`)
 * so they rest in shallow water and mud instead of dry raked stone.
 */
export const BuffaloWallowLayer = React.memo(function BuffaloWallowLayer({
  restorationProgress
}: {
  restorationProgress: number;
}) {
  const rippleOpacity = (0.32 + restorationProgress * 0.28).toFixed(2);
  return (
    <div
      data-testid="ninja-buffalo-wallow"
      className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
      style={{ left: '75.5%', top: '52.0%', width: '36cqw', height: '16.5cqw', zIndex: 5 }}
    >
      <svg viewBox="0 0 180 82" className="w-full h-full overflow-visible" aria-hidden="true">
        <defs>
          <radialGradient id="ng-wallow-mud" cx="50%" cy="52%" r="52%">
            <stop offset="0%" stopColor="#1b2620" stopOpacity="0.92" />
            <stop offset="68%" stopColor="#202a21" stopOpacity="0.78" />
            <stop offset="88%" stopColor="#262d24" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#1e241d" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ng-wallow-water" cx="48%" cy="48%" r="54%">
            <stop offset="0%" stopColor="#16303f" stopOpacity="0.92" />
            <stop offset="62%" stopColor="#0f2331" stopOpacity="0.88" />
            <stop offset="88%" stopColor="#11222d" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#0d1b24" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ng-wallow-sheen" cx="45%" cy="42%" r="48%">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.20" />
            <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer feathered mud & wet moss bank */}
        <path
          d="M 10 42 C 14 18, 48 6, 92 7 C 134 8, 168 19, 171 42 C 174 63, 142 77, 94 76 C 46 75, 6 63, 10 42 Z"
          fill="url(#ng-wallow-mud)"
        />
        {/* Inner shallow pond water */}
        <path
          d="M 19 42 C 23 23, 53 13, 92 14 C 130 15, 160 25, 161 43 C 162 60, 134 69, 93 69 C 51 69, 15 59, 19 42 Z"
          fill="url(#ng-wallow-water)"
        />
        {/* Soft moonlit surface sheen */}
        <ellipse cx="86" cy="40" rx="54" ry="20" fill="url(#ng-wallow-sheen)" />

        {/* Shore pebbles & moss clumps along upper-right bank */}
        <g fill="#2b3630" stroke="#141c18" strokeWidth="0.6" opacity="0.85">
          <ellipse cx="26" cy="24" rx="5.2" ry="2.6" />
          <ellipse cx="64" cy="12" rx="4.4" ry="2.2" />
          <ellipse cx="144" cy="22" rx="5.8" ry="2.8" />
          <ellipse cx="159" cy="48" rx="4.6" ry="2.4" />
          <ellipse cx="44" cy="65" rx="4.2" ry="2.1" />
        </g>

        {/* Subtle shallow-water ripples around each seated buffalo */}
        <g fill="none" stroke="rgba(165, 243, 252, 0.42)" opacity={rippleOpacity}>
          <ellipse cx="40" cy="45" rx="18" ry="6.2" strokeWidth="0.9" />
          <ellipse cx="91" cy="24" rx="17" ry="5.8" strokeWidth="0.85" />
          <ellipse cx="138" cy="54" rx="18" ry="6.0" strokeWidth="0.9" />
          <ellipse cx="84" cy="63" rx="18" ry="6.2" strokeWidth="0.9" />
        </g>
      </svg>

      {/* Swaying marsh reeds along outer wallow rim */}
      <img
        src="./sprites/pond_reeds.png"
        alt=""
        className="absolute left-[4%] top-[8%] w-[4.4cqw] h-[4.4cqw] object-contain opacity-75 animate-garden-sway pointer-events-none select-none"
        style={{ transformOrigin: 'bottom center' }}
        draggable={false}
      />
      <img
        src="./sprites/pond_reeds.png"
        alt=""
        className="absolute right-[3%] top-[12%] w-[4.6cqw] h-[4.6cqw] object-contain opacity-80 animate-garden-sway pointer-events-none select-none"
        style={{ transformOrigin: 'bottom center', animationDelay: '-1.4s' }}
        draggable={false}
      />
      <img
        src="./sprites/pond_reeds.png"
        alt=""
        className="absolute right-[10%] bottom-[2%] w-[3.9cqw] h-[3.9cqw] object-contain opacity-75 animate-garden-sway pointer-events-none select-none"
        style={{ transformOrigin: 'bottom center', animationDelay: '-2.6s' }}
        draggable={false}
      />
    </div>
  );
});
