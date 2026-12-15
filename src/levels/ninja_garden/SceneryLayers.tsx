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
import { computeDarkAdaptationVisuals } from './LightingLayers.tsx';
import { LowCoverPropSVG, PropImage, WindFoliageSVG } from './sprites.tsx';

export const LANTERN_HOLD_TOGGLE_MS = 420;

/**
 * Computes consistent Y-depth CSS `zIndex` for garden props and actors so everything
 * stays strictly in `20..160`, below the darkness veil (`185`) and speech bubbles (`230`).
 */
export function gardenYToZ(y: number): number {
  return 20 + Math.round(y * 1.4);
}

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
                <div className="relative w-[3.4cqw] h-[3.4cqw] flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
                    <defs>
                      <radialGradient id={`toro-glint-halo-${brazier.id}`} cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor={glintColor} stopOpacity="0.72" />
                        <stop offset="55%" stopColor={glintColor} stopOpacity="0.22" />
                        <stop offset="100%" stopColor={glintColor} stopOpacity="0" />
                      </radialGradient>
                    </defs>
                    <circle cx="12" cy="12" r="11" fill={`url(#toro-glint-halo-${brazier.id})`} />
                    <path
                      d="M12 2.5 L14 10 L21.5 12 L14 14 L12 21.5 L10 14 L2.5 12 L10 10 Z"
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

const DRY_LEAF_PALETTE = ['#8a6236', '#a16207', '#7f8c46', '#785233'] as const;

let cachedPhospheneSprites: { indigo: HTMLCanvasElement; teal: HTMLCanvasElement } | null = null;

function getPhospheneSprites(): { indigo: HTMLCanvasElement; teal: HTMLCanvasElement } | null {
  if (cachedPhospheneSprites) return cachedPhospheneSprites;
  if (typeof document === 'undefined') return null;
  const makeOrb = (inner: string, mid: string) => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d');
    if (!g) return c;
    const grad = g.createRadialGradient(48, 48, 4, 48, 48, 46);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 96, 96);
    return c;
  };
  cachedPhospheneSprites = {
    indigo: makeOrb('rgba(99, 102, 241, 0.24)', 'rgba(55, 48, 163, 0.11)'),
    teal: makeOrb('rgba(45, 212, 191, 0.18)', 'rgba(56, 189, 248, 0.08)')
  };
  return cachedPhospheneSprites;
}

/**
 * Single mobile-safe `<canvas>` atmosphere layer rendering drifting phosphenes,
 * wind-swept non-grid rain squalls, wind streaks, and abundant East -> West dry leaves/petals
 * in ONE GPU texture (replacing 25+ separate `will-change` / `mix-blend-mode` layers).
 */
export const GardenAtmosphereCanvas = React.memo(function GardenAtmosphereCanvas({
  adaptRatio,
  restorationProgress,
  heroInLight,
  lightningActive,
  lightningIntensity = lightningActive ? 1 : 0,
  mysticalAwakening = false,
  isRaining,
  isCutsceneRunning = false,
  leafCount,
  sakuraProgress,
  windIntensity
}: {
  adaptRatio: number;
  restorationProgress: number;
  heroInLight: boolean;
  lightningActive: boolean;
  lightningIntensity?: number;
  mysticalAwakening?: boolean;
  isRaining: boolean;
  isCutsceneRunning?: boolean;
  leafCount: number;
  sakuraProgress: number;
  windIntensity: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const { phospheneOpacity } = computeDarkAdaptationVisuals({
    adaptRatio,
    heroInLight,
    restorationProgress,
    lightningIntensity: lStrength,
    mysticalAwakening
  });

  const totalLeaves = Math.max(8, Math.min(22, Math.round(leafCount)));
  const streakCount = windIntensity >= 0.65 ? 3 : 2;
  const activeRain = isRaining && !isCutsceneRunning;

  const stateRef = useRef({
    phospheneOpacity,
    activeRain,
    totalLeaves,
    streakCount,
    sakuraProgress,
    windIntensity
  });
  stateRef.current = {
    phospheneOpacity,
    activeRain,
    totalLeaves,
    streakCount,
    sakuraProgress,
    windIntensity
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const syncSize = () => {
      const parent = canvas.parentElement;
      const cw = parent?.clientWidth || 360;
      const ch = parent?.clientHeight || Math.round(cw * GARDEN_SCREENS);
      const targetW = Math.min(540, Math.max(240, Math.round(cw)));
      const aspect = ch / Math.max(1, cw);
      const targetH = Math.min(1160, Math.max(360, Math.round(targetW * aspect)));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    syncSize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    let seed = 0x9e3779b9;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const leaves = Array.from({ length: 22 }, (_, i) => ({
      x: rand(),
      y: rand(),
      speed: 0.042 + rand() * 0.028,
      flutterAmp: 0.008 + rand() * 0.012,
      flutterFreq: 1.4 + rand() * 1.8,
      phase: rand() * Math.PI * 2,
      spin: (i % 2 === 0 ? 1 : -1) * (0.9 + rand() * 1.3),
      scale: 0.78 + (i % 3) * 0.16,
      color: DRY_LEAF_PALETTE[i % DRY_LEAF_PALETTE.length]
    }));

    const streaks = Array.from({ length: 3 }, (_, i) => ({
      x: rand(),
      y: 0.14 + i * 0.31 + rand() * 0.06,
      speed: 0.11 + rand() * 0.05,
      len: 0.14 + rand() * 0.06
    }));

    const drops = Array.from({ length: 52 }, () => ({
      x: rand(),
      y: rand(),
      speed: 0.36 + rand() * 0.22,
      len: 10 + rand() * 11,
      alpha: 0.15 + rand() * 0.22,
      width: 0.7 + rand() * 0.5
    }));

    const phosphenes = Array.from({ length: 7 }, (_, i) => ({
      bx: 0.14 + ((i * 0.29) % 0.74),
      by: 0.10 + ((i * 0.17) % 0.80),
      rx: 0.08 + rand() * 0.07,
      ry: 0.04 + rand() * 0.05,
      freqX: 0.22 + rand() * 0.18,
      freqY: 0.18 + rand() * 0.16,
      phase: rand() * Math.PI * 2,
      scale: 0.9 + rand() * 0.75,
      isTeal: i % 2 === 1
    }));

    const sprites = getPhospheneSprites();
    const reducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    let rafId = 0;
    let lastDrawAt = 0;
    let prevTs = 0;
    let simSec = 0;

    const drawFrame = (dtSec: number) => {
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const st = stateRef.current;
      simSec += dtSec;

      ctx.clearRect(0, 0, w, h);

      // 1. Drifting indigo/teal phosphenes (zero mix-blend-mode readback!)
      if (st.phospheneOpacity > 0.01 && sprites) {
        ctx.save();
        for (const p of phosphenes) {
          const px = (p.bx + Math.sin(simSec * p.freqX + p.phase) * p.rx) * w;
          const py = (p.by + Math.cos(simSec * p.freqY + p.phase) * p.ry) * h;
          const orbSize = w * 0.34 * p.scale;
          ctx.globalAlpha = st.phospheneOpacity * 0.56;
          ctx.drawImage(
            p.isTeal ? sprites.teal : sprites.indigo,
            px - orbSize * 0.5,
            py - orbSize * 0.5,
            orbSize,
            orbSize
          );
        }
        ctx.restore();
      }

      // 2. Non-grid wind-slanted rain squalls (consistent East -> West angle)
      if (st.activeRain) {
        const windFactor = 0.75 + st.windIntensity * 0.55;
        ctx.save();
        ctx.lineCap = 'round';
        for (const d of drops) {
          if (dtSec > 0) {
            d.y += d.speed * windFactor * dtSec;
            d.x -= d.speed * 0.225 * windFactor * dtSec;
            if (d.y > 1.03) {
              d.y -= 1.06;
              d.x = (d.x + 1.15) % 1.0;
            }
            if (d.x < -0.04) d.x += 1.08;
          }
          const squall =
            0.36 +
            0.64 *
              (0.5 + 0.5 * Math.sin(simSec * 0.78 + d.x * 4.5 + d.y * 2.2)) *
              (0.65 + 0.35 * Math.sin(simSec * 1.23 - d.x * 2.9));
          const x0 = d.x * w;
          const y0 = d.y * h;
          ctx.strokeStyle = `rgba(186, 230, 253, ${(d.alpha * squall).toFixed(3)})`;
          ctx.lineWidth = d.width;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 - d.len * 0.225, y0 + d.len);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Wind streaks (East -> West)
      const windSpeedScale = 0.72 + st.windIntensity * 0.65;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < st.streakCount; i++) {
        const s = streaks[i];
        if (dtSec > 0) {
          s.x -= s.speed * windSpeedScale * dtSec;
          if (s.x < -0.24) s.x = 1.14;
        }
        const sx = s.x * w;
        const sy = s.y * h;
        const sl = s.len * w;
        const edgeFade = Math.max(0, Math.min(1, Math.sin(Math.max(0, Math.min(1, s.x)) * Math.PI)));
        ctx.strokeStyle = `rgba(186, 230, 253, ${(0.22 * edgeFade).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + sl * 0.45, sy - 4, sx + sl, sy + sl * 0.08);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Dry leaves & sakura petals (East -> West with organic flutter)
      if (!reducedMotion) {
        const activeLeaves = Math.min(leaves.length, st.totalLeaves);
        const leafSize = Math.max(5.5, w * 0.022);
        ctx.save();
        for (let i = 0; i < activeLeaves; i++) {
          const lf = leaves[i];
          if (dtSec > 0) {
            lf.x -= lf.speed * windSpeedScale * dtSec;
            lf.y += lf.speed * 0.22 * windSpeedScale * dtSec;
            if (lf.x < -0.08) {
              lf.x = 1.06;
              lf.y = ((lf.y + 0.78) % 0.92);
            }
            if (lf.y > 0.98) lf.y -= 0.95;
          }
          const flutterY = Math.sin(simSec * lf.flutterFreq + lf.phase) * lf.flutterAmp;
          const px = lf.x * w;
          const py = (lf.y + flutterY) * h;
          const fade = lf.x < 0.05 ? Math.max(0, lf.x / 0.05) : lf.x > 0.95 ? Math.max(0, (1.06 - lf.x) / 0.11) : 1;
          const isPetal = st.sakuraProgress >= 0.55 && i % 3 === 0;
          const sz = leafSize * lf.scale;

          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(simSec * lf.spin + lf.phase);
          ctx.globalAlpha = 0.72 * fade;
          if (isPetal) {
            ctx.fillStyle = '#fbcfe8';
            ctx.strokeStyle = 'rgba(157, 23, 77, 0.45)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.ellipse(0, 0, sz * 0.42, sz * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillStyle = lf.color;
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(-sz * 0.6, sz * 0.15);
            ctx.quadraticCurveTo(0, -sz * 0.45, sz * 0.65, -sz * 0.1);
            ctx.quadraticCurveTo(0, sz * 0.45, -sz * 0.6, sz * 0.15);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      }
    };

    drawFrame(0);
    if (reducedMotion) {
      return () => {
        ro?.disconnect();
      };
    }

    const tick = (ts: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (typeof document !== 'undefined' && document.hidden) {
        prevTs = ts;
        return;
      }
      if (lastDrawAt && ts - lastDrawAt < 30) return;
      const dt = prevTs ? Math.min(0.1, (ts - prevTs) / 1000) : 0.033;
      prevTs = ts;
      lastDrawAt = ts;
      drawFrame(dt);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      data-testid="ninja-phosphene-layer"
      data-opacity={phospheneOpacity.toFixed(2)}
      className="absolute inset-0 pointer-events-none overflow-hidden"
      style={{ zIndex: 185 }}
    >
      {activeRain && (
        <div
          data-testid="ninja-rain-layer"
          data-squall="true"
          className="absolute inset-0 pointer-events-none"
        />
      )}
      <canvas
        ref={canvasRef}
        data-testid="ninja-atmosphere-canvas"
        data-leaf-count={totalLeaves}
        data-is-raining={activeRain ? 'true' : 'false'}
        data-wind-intensity={windIntensity}
        className="w-full h-full block pointer-events-none"
      />
    </div>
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
