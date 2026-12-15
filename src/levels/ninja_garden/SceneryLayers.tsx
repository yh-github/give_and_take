import React, { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { ObstacleSegment, Point2D } from '../../types/index.ts';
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
import { getPointReflectionState, type BrazierLightPolygon } from './logic.ts';
import { LowCoverPropSVG, PropImage, WindFoliageSVG } from './sprites.tsx';

export const LANTERN_HOLD_TOGGLE_MS = 420;

/**
 * Computes consistent Y-depth CSS `zIndex` for garden props and actors so everything
 * stays strictly in `20..160`, below the darkness veil (`185`) and speech bubbles (`230`).
 */
export function gardenYToZ(y: number): number {
  return 20 + Math.round(y * 1.4);
}

const RAIN_TILE_A_DATA_URL =
  'url("data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="187" height="233" viewBox="0 0 187 233">' +
      '<g stroke="#bae6fd" stroke-linecap="round">' +
        '<line x1="28" y1="16" x2="21" y2="44" stroke-width="1.15" opacity="0.46"/>' +
        '<line x1="112" y1="34" x2="104" y2="68" stroke-width="1.05" opacity="0.34"/>' +
        '<line x1="164" y1="18" x2="158" y2="41" stroke-width="1.2" opacity="0.42"/>' +
        '<line x1="58" y1="118" x2="50" y2="150" stroke-width="1.1" opacity="0.40"/>' +
        '<line x1="138" y1="152" x2="131" y2="180" stroke-width="1.0" opacity="0.32"/>' +
        '<line x1="88" y1="196" x2="82" y2="219" stroke-width="1.15" opacity="0.44"/>' +
      '</g>' +
    '</svg>'
  ) +
  '")';

const RAIN_TILE_B_DATA_URL =
  'url("data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="251" height="311" viewBox="0 0 251 311">' +
      '<g stroke="#e0f2fe" stroke-linecap="round">' +
        '<line x1="42" y1="24" x2="36" y2="46" stroke-width="0.9" opacity="0.32"/>' +
        '<line x1="146" y1="62" x2="139" y2="88" stroke-width="0.95" opacity="0.26"/>' +
        '<line x1="214" y1="38" x2="207" y2="64" stroke-width="0.85" opacity="0.30"/>' +
        '<line x1="94" y1="168" x2="88" y2="192" stroke-width="0.9" opacity="0.28"/>' +
        '<line x1="186" y1="212" x2="179" y2="240" stroke-width="0.95" opacity="0.34"/>' +
        '<line x1="28" y1="262" x2="22" y2="286" stroke-width="0.85" opacity="0.24"/>' +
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
  sweepPolygon = null,
  lightningActive = false,
  obstacleSegments = [],
  heroPos = null,
  spookedSpotId,
  spookReason,
  mysticalAwakening = false,
  onMoveToBrazier,
  onToggleBrazier
}: {
  litBraziers: readonly string[];
  brazierPolygons: readonly BrazierLightPolygon[];
  sweepPolygon?: readonly Point2D[] | null;
  lightningActive?: boolean;
  obstacleSegments?: readonly ObstacleSegment[];
  heroPos?: Point2D | null;
  spookedSpotId: string | null;
  spookReason: 'bright' | 'adapting' | 'hidden' | null;
  mysticalAwakening?: boolean;
  onMoveToBrazier?: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
  onToggleBrazier: (brazier: GardenBrazierSpec, e: MouseEvent) => void;
}) {
  const [holdState, setHoldState] = useState<{ id: string; progress: number; isLit: boolean } | null>(null);
  const [quickTapHintId, setQuickTapHintId] = useState<string | null>(null);
  const holdRef = useRef<{ brazier: GardenBrazierSpec; timerId: number; startedAt: number; completed: boolean } | null>(null);
  const skipNextClickIdRef = useRef<string | null>(null);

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
        skipNextClickIdRef.current = brazier.id;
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

  const endHold = (brazier: GardenBrazierSpec, e: PointerEvent<HTMLButtonElement>, isRelease: boolean) => {
    e.stopPropagation();
    const ref = holdRef.current;
    if (isRelease && ref && ref.brazier.id === brazier.id && !ref.completed) {
      skipNextClickIdRef.current = brazier.id;
      onMoveToBrazier?.(brazier, e as unknown as MouseEvent);
      setQuickTapHintId(brazier.id);
      window.setTimeout(() => {
        setQuickTapHintId(prev => (prev === brazier.id ? null : prev));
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
        const unlitRefl = !isLit
          ? getPointReflectionState(
              brazier,
              brazierPolygons,
              sweepPolygon,
              lightningActive,
              obstacleSegments,
              GARDEN_SCREENS,
              heroPos
            )
          : null;
        const glintColor =
          unlitRefl?.tint === 'amber'
            ? '#fde68a'
            : unlitRefl?.tint === 'sweep'
              ? '#a5f3fc'
              : '#e0f2fe';
        const glintGlow =
          unlitRefl?.tint === 'amber'
            ? 'rgba(251,191,36,0.88)'
            : unlitRefl?.tint === 'sweep'
              ? 'rgba(34,211,238,0.88)'
              : 'rgba(186,230,253,0.92)';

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

            {/* Reflective brass/mirror finial glint above the darkness veil (`193`) when another light hits an unlit Tōrō */}
            {unlitRefl?.lit && (
              <div
                data-testid={`toro-reflection-glint-${brazier.id}`}
                data-reflection-tint={unlitRefl.tint || 'none'}
                className="absolute transform -translate-x-1/2 -translate-y-[128%] pointer-events-none"
                style={{
                  left: `${brazier.x}%`,
                  top: `${brazier.y}%`,
                  opacity: Math.max(0.75, unlitRefl.intensity),
                  zIndex: 193
                }}
              >
                <div
                  className="relative w-[3.2cqw] h-[3.2cqw] flex items-center justify-center animate-pulse"
                  style={{ filter: `drop-shadow(0 0 6px ${glintGlow})` }}
                >
                  <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
                    <circle cx="12" cy="12" r="4.5" fill={glintColor} opacity="0.28" />
                    <path
                      d="M12 2 L14.2 9.8 L22 12 L14.2 14.2 L12 22 L9.8 14.2 L2 12 L9.8 9.8 Z"
                      fill={glintColor}
                    />
                    <circle cx="12" cy="12" r="2.1" fill="#ffffff" />
                  </svg>
                </div>
              </div>
            )}

            {/* Interactive Hold-to-Toggle hitbox above darkness veil (`188`) */}
            <button
              type="button"
              data-testid={`garden-brazier-${brazier.id}`}
              data-brazier-kind="toro"
              data-lit={isLit ? 'true' : 'false'}
              data-holding={activeHold ? 'true' : 'false'}
              aria-label={brazier.name}
              onPointerDown={(e) => startHold(brazier, isLit, e)}
              onPointerUp={(e) => endHold(brazier, e, true)}
              onPointerLeave={(e) => endHold(brazier, e, false)}
              onPointerCancel={(e) => endHold(brazier, e, false)}
              onClick={(e) => {
                e.stopPropagation();
                if (skipNextClickIdRef.current === brazier.id) {
                  skipNextClickIdRef.current = null;
                  return;
                }
                // Keyboard Enter/Space (`detail === 0`) toggles; pointer clicks move Hero without switching (`10C`)
                if (e.detail === 0) {
                  onToggleBrazier(brazier, e);
                } else {
                  onMoveToBrazier?.(brazier, e);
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
      className="absolute inset-0 pointer-events-none overflow-hidden opacity-45"
    >
      <div
        className="absolute -top-[233px] -right-[52px] left-0 bottom-0 animate-garden-rain-tile-a animate-garden-rain-squall"
        style={{
          backgroundImage: RAIN_TILE_A_DATA_URL,
          backgroundRepeat: 'repeat',
          backgroundSize: '187px 233px'
        }}
      />
      <div
        className="absolute -top-[311px] -right-[68px] left-0 bottom-0 animate-garden-rain-tile-b animate-garden-rain-squall"
        style={{
          backgroundImage: RAIN_TILE_B_DATA_URL,
          backgroundRepeat: 'repeat',
          backgroundSize: '251px 311px',
          animationDelay: '0s, -4.1s'
        }}
      />
    </div>
  );
});

const DRY_LEAF_PALETTE = ['#8a6236', '#a16207', '#7f8c46', '#785233'] as const;

export const DriftingLeavesLayer = React.memo(function DriftingLeavesLayer({
  leafCount,
  sakuraProgress,
  windIntensity
}: {
  leafCount: number;
  sakuraProgress: number;
  windIntensity: number;
}) {
  const durSec = Math.max(6.5, Number((13.5 - windIntensity * 4.8).toFixed(1)));
  const totalLeaves = Math.max(6, Math.min(20, Math.round(leafCount)));
  const streakCount = windIntensity >= 0.65 ? 3 : 2;

  return (
    <>
      {Array.from({ length: totalLeaves }).map((_, idx) => {
        const topPct = 3 + ((idx * 37) % 89);
        const leafDur = Number((durSec + (idx % 4) * 1.15).toFixed(2));
        const delaySec = -Number(((idx * 1.37) % leafDur).toFixed(2));
        const isPetal = sakuraProgress >= 0.55 && idx % 3 === 0;
        const sizeScale = 0.82 + (idx % 3) * 0.16;
        const driftClass = idx % 2 === 0 ? 'animate-garden-leaf-drift' : 'animate-garden-leaf-drift-alt';
        return (
          <div
            key={`wind-leaf-${idx}`}
            data-testid={`wind-leaf-${idx}`}
            className={`absolute pointer-events-none ${driftClass}`}
            style={{
              left: 0,
              top: `${topPct}%`,
              animationDuration: `${leafDur}s`,
              animationDelay: `${delaySec}s`
            }}
          >
            {isPetal ? (
              <svg
                viewBox="0 0 16 16"
                className="w-[2.1cqw] h-[2.1cqw] select-none"
                style={{ transform: `scale(${sizeScale})` }}
                aria-hidden="true"
              >
                <path
                  d="M8 2 C11.5 2.5 13.5 6 12.2 10.2 C10.8 13.5 5.2 13.5 3.8 10.2 C2.5 6 4.5 2.5 8 2 Z"
                  fill="#fbcfe8"
                  stroke="#9d174d"
                  strokeOpacity="0.45"
                  strokeWidth="0.9"
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 18 12"
                className="w-[2.4cqw] h-[1.6cqw] select-none"
                style={{ transform: `scale(${sizeScale})` }}
                aria-hidden="true"
              >
                <path
                  d="M1 7 C4.5 2 11.5 1.5 17 4.5 C12.5 9.5 6 10.5 1 7 Z"
                  fill={DRY_LEAF_PALETTE[idx % DRY_LEAF_PALETTE.length]}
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
            top: `${14 + idx * 32}%`,
            animationDuration: `${Math.max(4.6, 7.5 - windIntensity * 2)}s`,
            animationDelay: `${-(idx * 2.6)}s`
          }}
        >
          <svg viewBox="0 0 120 14" className="w-[20cqw] h-[2.4cqw] select-none" aria-hidden="true">
            <path
              d="M4 9 Q46 2 114 7"
              fill="none"
              stroke="rgba(186, 230, 253, 0.42)"
              strokeWidth="1.5"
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
 * Lush mossy marsh bank & moonlit shallow pond grounding the East Terrace Water Buffalo herd
 * (`WATER_BUFFALO_HERD`) so they rest inside natural garden water and vegetation instead of grey stone.
 */
export const BuffaloWallowLayer = React.memo(function BuffaloWallowLayer({
  restorationProgress
}: {
  restorationProgress: number;
}) {
  const rippleOpacity = (0.45 + restorationProgress * 0.30).toFixed(2);
  return (
    <div
      data-testid="ninja-buffalo-wallow"
      className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-none"
      style={{ left: '75.5%', top: '50.4%', width: '40cqw', height: '19cqw', zIndex: 6 }}
    >
      <svg viewBox="0 0 200 95" className="w-full h-full overflow-visible" aria-hidden="true">
        <defs>
          <radialGradient id="ng-wallow-grass" cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor="#355e37" stopOpacity="0.96" />
            <stop offset="62%" stopColor="#2b4c2f" stopOpacity="0.90" />
            <stop offset="86%" stopColor="#223b26" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#1b2d1e" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ng-wallow-mud" cx="50%" cy="52%" r="50%">
            <stop offset="0%" stopColor="#263b2d" stopOpacity="0.92" />
            <stop offset="72%" stopColor="#2d4430" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#233726" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ng-wallow-water" cx="48%" cy="46%" r="54%">
            <stop offset="0%" stopColor="#43798d" stopOpacity="0.94" />
            <stop offset="56%" stopColor="#2b5568" stopOpacity="0.92" />
            <stop offset="86%" stopColor="#1e3d4d" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#183240" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ng-wallow-sheen" cx="44%" cy="40%" r="48%">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.28" />
            <stop offset="58%" stopColor="#38bdf8" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Wide lush mossy grass & clover meadow bank covering grey gravel cleanly above retaining wall */}
        <path
          d="M 4 47 C 8 15, 48 3, 102 4 C 154 5, 193 17, 196 47 C 199 74, 158 91, 102 90 C 46 89, 1 75, 4 47 Z"
          fill="url(#ng-wallow-grass)"
        />
        <path
          d="M 16 48 C 20 22, 54 11, 102 12 C 148 13, 182 24, 184 48 C 186 70, 150 83, 102 82 C 52 81, 13 69, 16 48 Z"
          fill="url(#ng-wallow-mud)"
        />

        {/* Irregular organic shallow marsh water matching painted Koi Pond palette */}
        <path
          d="M 24 47 C 28 24, 62 15, 102 16 C 142 17, 174 26, 175 48 C 176 68, 142 79, 102 78 C 60 77, 21 67, 24 47 Z"
          fill="url(#ng-wallow-water)"
        />
        <ellipse cx="96" cy="45" rx="58" ry="22" fill="url(#ng-wallow-sheen)" />

        {/* Subtle lush grass tufts around the bank rim */}
        <g stroke="#4b834e" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.78">
          <path d="M 14 38 L 12 31 M 16 39 L 17 32 M 18 40 L 21 34" />
          <path d="M 42 15 L 40 9 M 45 15 L 46 8 M 48 16 L 51 11" />
          <path d="M 148 14 L 146 8 M 151 14 L 152 7 M 154 15 L 157 10" />
          <path d="M 178 62 L 177 55 M 181 62 L 183 56" />
          <path d="M 52 80 L 50 73 M 55 81 L 56 74 M 136 82 L 135 75 M 139 82 L 142 76" />
        </g>

        {/* Natural mossy shoreline rocks edging the marsh water */}
        <g fill="#42514c" stroke="#18221e" strokeWidth="0.8" opacity="0.9">
          <ellipse cx="28" cy="30" rx="6.2" ry="3.0" />
          <ellipse cx="64" cy="15" rx="5.0" ry="2.5" />
          <ellipse cx="128" cy="14" rx="5.8" ry="2.7" />
          <ellipse cx="164" cy="25" rx="6.4" ry="3.1" />
          <ellipse cx="175" cy="54" rx="5.4" ry="2.8" />
          <ellipse cx="36" cy="68" rx="5.6" ry="2.8" />
          <ellipse cx="132" cy="77" rx="5.2" ry="2.5" />
        </g>

        {/* Waterline ripples directly beneath each seated water buffalo */}
        <g fill="none" stroke="rgba(186, 230, 253, 0.50)" opacity={rippleOpacity}>
          <ellipse cx="52.5" cy="44" rx="19" ry="6.6" strokeWidth="1.0" />
          <ellipse cx="102.5" cy="28" rx="18" ry="6.2" strokeWidth="0.95" />
          <ellipse cx="146.5" cy="56" rx="19" ry="6.4" strokeWidth="1.0" />
          <ellipse cx="95.0" cy="71" rx="19" ry="6.6" strokeWidth="1.0" />
        </g>
      </svg>

      {/* Floating pond lilies & swaying marsh edge reeds/ferns */}
      <img
        src="./sprites/pond_lily.png"
        alt=""
        className="absolute left-[18%] bottom-[22%] w-[4.0cqw] h-[3.1cqw] object-contain opacity-90 drop-shadow-sm pointer-events-none select-none"
        draggable={false}
      />
      <img
        src="./sprites/pond_lily.png"
        alt=""
        className="absolute right-[22%] top-[20%] w-[3.6cqw] h-[2.8cqw] object-contain opacity-85 drop-shadow-sm pointer-events-none select-none"
        draggable={false}
      />
      <img
        src="./sprites/pond_reeds.png"
        alt=""
        className="absolute left-[2%] top-[10%] w-[4.6cqw] h-[4.6cqw] object-contain opacity-85 animate-garden-sway pointer-events-none select-none"
        style={{ transformOrigin: 'bottom center' }}
        draggable={false}
      />
      <img
        src="./sprites/pond_reeds.png"
        alt=""
        className="absolute right-[2%] top-[14%] w-[4.8cqw] h-[4.8cqw] object-contain opacity-85 animate-garden-sway pointer-events-none select-none"
        style={{ transformOrigin: 'bottom center', animationDelay: '-1.4s' }}
        draggable={false}
      />
      <img
        src="./sprites/foliage_fern.png"
        alt=""
        className="absolute right-[8%] bottom-[0%] w-[4.4cqw] h-[3.8cqw] object-contain opacity-85 animate-garden-sway pointer-events-none select-none"
        style={{ transformOrigin: 'bottom center', animationDelay: '-2.3s' }}
        draggable={false}
      />
    </div>
  );
});
