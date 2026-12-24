import React, { useEffect, useMemo, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import type { Point2D } from '../../types/index.ts';
import { GARDEN_PROPS, GARDEN_SCREENS, LOW_COVER_PROPS, MOONLIGHT_ORIGIN, MOONLIGHT_RADIUS } from './data.ts';
import { SWEEP_RADIUS, type BrazierLightPolygon } from './logic.ts';
import { drawnBrazier, usePropGlowTiles, usePropShadeTiles, type PropTile, type SheetFalloff } from './propLight.ts';
import {
  computeEffectivePhospheneOpacity,
  computePhospheneDrift,
  getPhospheneLayerSpecs,
  getPhospheneTileUrl,
  usePhospheneSettings
} from './phospheneControls.tsx';

export const GARDEN_WORLD_H = Math.round(GARDEN_SCREENS * 100);

export function isMobileGraphicsDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return false;
  try {
    if (window.matchMedia?.('(pointer: coarse)')?.matches) return true;
    return typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.innerWidth <= 1024;
  } catch {
    return false;
  }
}

let cachedGrainDataUrl: string | null = null;

function getPrebakedVisualSnowUrl(): string {
  if (cachedGrainDataUrl) return cachedGrainDataUrl;
  if (typeof document !== 'undefined') {
    try {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        let seed = 0x51a7beef;
        const nextRand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        const tones: readonly [number, number, number, number][] = [
          [30, 35, 56, 0.14],
          [22, 26, 44, 0.16],
          [42, 46, 74, 0.11],
          [26, 42, 54, 0.10]
        ];
        for (let p = 0; p < 36; p++) {
          const cx = nextRand() * size;
          const cy = nextRand() * size;
          const r = 10 + nextRand() * 18;
          const [cr, cg, cb, alpha] = tones[p % tones.length];
          for (const ox of [-size, 0, size]) {
            for (const oy of [-size, 0, size]) {
              const gx = cx + ox;
              const gy = cy + oy;
              if (gx + r < 0 || gx - r > size || gy + r < 0 || gy - r > size) continue;
              const grad = ctx.createRadialGradient(gx, gy, r * 0.1, gx, gy, r);
              grad.addColorStop(0, `rgba(${cr},${cg},${cb},${alpha})`);
              grad.addColorStop(0.55, `rgba(${cr},${cg},${cb},${(alpha * 0.45).toFixed(3)})`);
              grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(gx, gy, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        cachedGrainDataUrl = canvas.toDataURL('image/png');
        return cachedGrainDataUrl;
      }
    } catch {
      // Fallback below for non-canvas environments
    }
  }
  cachedGrainDataUrl =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44">' +
        '<defs>' +
          '<radialGradient id="g1"><stop offset="0%" stop-color="#2e3556" stop-opacity="0.16"/><stop offset="100%" stop-color="#2e3556" stop-opacity="0"/></radialGradient>' +
          '<radialGradient id="g2"><stop offset="0%" stop-color="#1f2a42" stop-opacity="0.14"/><stop offset="100%" stop-color="#1f2a42" stop-opacity="0"/></radialGradient>' +
        '</defs>' +
        '<circle cx="15" cy="17" r="16" fill="url(#g1)"/>' +
        '<circle cx="32" cy="31" r="14" fill="url(#g2)"/>' +
      '</svg>'
    );
  return cachedGrainDataUrl;
}

/**
 * Plane 1: Ground-Plane Cast Raycast Shadows + Prop Contact Anchors (`zIndex: 12`, below all props & characters).
 * Uses `GARDEN_WORLD_H` (`214`) so cast shadow polygons align 1:1 with `y * GARDEN_SCREENS`.
 */
export const GroundShadowLayer = React.memo(function GroundShadowLayer({
  moonlightPath,
  brazierPolygons,
  sweepPath,
  sweepOrigin,
  lightningActive,
  lightningIntensity = lightningActive ? 1 : 0
}: {
  moonlightPath: string;
  brazierPolygons: readonly BrazierLightPolygon[];
  sweepPath: string;
  /** Centre of the active light sweep; null otherwise, so walking does not repaint the shadows. */
  sweepOrigin: Point2D | null;
  lightningActive: boolean;
  lightningIntensity?: number;
}) {
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const shadowOpacity = Number((0.64 - lStrength * 0.54).toFixed(2));
  return (
    <div
      data-testid="ninja-ground-shadows-layer"
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 12 }}
    >
      <svg viewBox={`0 0 100 ${GARDEN_WORLD_H}`} preserveAspectRatio="none" className="w-full h-full pointer-events-none">
        <defs>
          {brazierPolygons.map(poly => (
            <radialGradient
              key={`ggrad-${poly.id}`}
              id={`ng-g-grad-${poly.id}`}
              cx={poly.x}
              cy={poly.y * GARDEN_SCREENS}
              r={poly.radius}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#000000" stopOpacity="1" />
              <stop offset="68%" stopColor="#000000" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
            </radialGradient>
          ))}
          {sweepPath && sweepOrigin && (
            <radialGradient
              id="ng-g-sweep-grad"
              cx={sweepOrigin.x}
              cy={sweepOrigin.y * GARDEN_SCREENS}
              r={SWEEP_RADIUS}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#000000" stopOpacity="1" />
              <stop offset="72%" stopColor="#000000" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
          )}
          <mask id="ng-ground-shadow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height={GARDEN_WORLD_H}>
            <rect x="0" y="0" width="100" height={GARDEN_WORLD_H} fill="#ffffff" />
            {moonlightPath && (
              <path
                d={moonlightPath}
                fill={lightningActive ? '#000000' : '#181a24'}
                stroke={lightningActive ? '#000000' : '#181a24'}
                strokeWidth="1.6"
                strokeOpacity="0.42"
                strokeLinejoin="round"
              />
            )}
            {sweepPath && (
              <path d={sweepPath} fill="url(#ng-g-sweep-grad)" />
            )}
            {brazierPolygons.map(poly => (
              <path
                key={`gmask-${poly.id}`}
                d={drawnBrazier(poly).path}
                fill={`url(#ng-g-grad-${poly.id})`}
              />
            ))}
          </mask>
        </defs>

        <rect
          x="0"
          y="0"
          width="100"
          height={GARDEN_WORLD_H}
          fill="#040814"
          fillOpacity={shadowOpacity}
          mask="url(#ng-ground-shadow-mask)"
        />

        {GARDEN_PROPS.map(prop => (
          <ellipse
            key={`base-shadow-${prop.id}`}
            cx={prop.x + 0.6}
            cy={prop.y * GARDEN_SCREENS + (prop.blocker.offsetYCqw ?? 0) + prop.blocker.hCqw * 0.34}
            rx={prop.blocker.wCqw * 0.85}
            ry={2.6}
            fill="#040814"
            opacity="0.48"
          />
        ))}
        {LOW_COVER_PROPS.map(cover => (
          <ellipse
            key={`base-low-shadow-${cover.id}`}
            cx={cover.x + 0.5}
            cy={cover.y * GARDEN_SCREENS + 1.4}
            rx={cover.kind === 'boulder' ? 6.2 : 4.8}
            ry={2.1}
            fill="#040814"
            opacity="0.42"
          />
        ))}
      </svg>
    </div>
  );
});

export interface DarkAdaptationVisuals {
  effectiveAdapt: number;
  phospheneOpacity: number;
  noiseOpacity: number;
  baseDarkOpacity: number;
  veilFillOpacity: number;
  scotopicDesaturateOpacity: number;
  shadowMaskFill: string;
  moonlightMaskFill: string;
  closeHaloRadius: number;
  nightVisionHaloRadius: number;
  nightVisionHaloOpacity: number;
}

/**
 * Computes progressive biological dark-adaptation parameters using a convex
 * curve so partial adaptation (`1/4`..`3/4`) keeps meaningful darkness, snow,
 * and phosphenes, while full `4/4` scotopic adaptation stays grayscale and
 * locally range-bounded rather than lighting up the whole garden like day.
 */
export function computeDarkAdaptationVisuals({
  adaptRatio,
  heroInLight,
  restorationProgress,
  lightningIntensity = 0,
  mysticalAwakening = false
}: {
  adaptRatio: number;
  heroInLight: boolean;
  restorationProgress: number;
  lightningIntensity?: number;
  mysticalAwakening?: boolean;
}): DarkAdaptationVisuals {
  const clamped = Math.max(0, Math.min(1, adaptRatio));
  const effectiveAdapt = Math.pow(clamped, 1.85);
  const lStrength = lightningIntensity;
  const phospheneOpacity = mysticalAwakening
    ? 0
    : lStrength > 0.25
      ? 0.03
      : heroInLight
        ? 0.22
        : Number(Math.max(0.14, 0.78 - effectiveAdapt * 0.64).toFixed(2));
  const noiseOpacity = mysticalAwakening
    ? 0
    : lStrength > 0.25
      ? 0.04
      : heroInLight
        ? 0.28
        : Number(Math.max(0.08, (1 - effectiveAdapt) * 0.64).toFixed(2));
  const baseDarkOpacity = heroInLight
    ? 0.95
    : Math.max(0.76, 0.97 - effectiveAdapt * 0.19 - restorationProgress * 0.02);
  const veilFillOpacity = mysticalAwakening
    ? 0.12
    : Number(Math.max(0.08, baseDarkOpacity * (1 - lStrength * 0.9)).toFixed(2));
  const scotopicDesaturateOpacity = mysticalAwakening
    ? 0
    : lStrength > 0.25
      ? 0.15
      : heroInLight
        ? 0.58
        : 1;
  const shadowMaskFill = clamped >= 1
    ? '#d2d4dc'
    : clamped >= 0.75
      ? '#e2e4ec'
      : clamped >= 0.5
        ? '#eceef4'
        : '#f8f8fc';
  const moonlightMaskFill = clamped >= 1
    ? '#585866'
    : clamped >= 0.75
      ? '#727282'
      : clamped >= 0.5
        ? '#888898'
        : '#a0a0b0';
  const closeHaloRadius = Number((12 + effectiveAdapt * 10).toFixed(2));
  const nightVisionHaloRadius = clamped >= 0.5 ? Number((20 + effectiveAdapt * 24).toFixed(2)) : 0;
  const nightVisionHaloOpacity = clamped >= 0.5 ? Number(Math.min(0.95, 0.22 + effectiveAdapt * 0.73).toFixed(2)) : 0;

  return {
    effectiveAdapt,
    phospheneOpacity,
    noiseOpacity,
    baseDarkOpacity,
    veilFillOpacity,
    scotopicDesaturateOpacity,
    shadowMaskFill,
    moonlightMaskFill,
    closeHaloRadius,
    nightVisionHaloRadius,
    nightVisionHaloOpacity
  };
}

export interface HaloCutout {
  /** Circle radius in garden units. */
  radius: number;
  opacity: number;
  /** `[offset 0..1, alpha 0..1]` gradient stops, matching the SVG gradient it stands in for. */
  stops: ReadonlyArray<readonly [number, number]>;
}

const SCOTOPIC_HERO_RADIUS = 12;
const SCOTOPIC_HERO_STOPS: HaloCutout['stops'] = [[0, 1], [0.6, 0.85], [1, 0]];
const CLOSE_HALO_STOPS: HaloCutout['stops'] = [[0, 1], [0.48, 0.88], [0.82, 0.45], [1, 0]];
const NIGHT_VISION_STOPS: HaloCutout['stops'] = [[0, 0.86], [0.55, 0.5], [1, 0]];
const HALO_MASK_SAMPLES = 40;

/** Must match the gradients of the sheets below. */
const VEIL_FALLOFF: SheetFalloff = { brazier: [[0, 1], [0.68, 0.85], [1, 0.42]], sweep: [[0, 1], [0.68, 0.85], [1, 0.2]] };
const SCOTOPIC_FALLOFF: SheetFalloff = { brazier: [[0, 1], [0.7, 0.88], [1, 0.2]], sweep: [[0, 1], [0.7, 0.88], [1, 0.2]] };

const PropTiles = ({ tiles }: { tiles: readonly PropTile[] }) => (
  <>
    {tiles.map(t => (
      <image key={t.id} href={t.href} x={t.x} y={t.y} width={t.width} height={t.height} preserveAspectRatio="none" />
    ))}
  </>
);

function heroHaloTransform(heroPos: Point2D): string {
  return `translate(${heroPos.x.toFixed(2)} ${(heroPos.y * GARDEN_SCREENS).toFixed(2)})`;
}

function cutoutAlphaAt(cutout: HaloCutout, dist: number): number {
  const t = cutout.radius > 0 ? dist / cutout.radius : 1;
  if (t >= 1) return 0;
  const { stops } = cutout;
  let i = 1;
  while (i < stops.length - 1 && t > stops[i][0]) i++;
  const [t0, a0] = stops[i - 1];
  const [t1, a1] = stops[i];
  return (a0 + ((a1 - a0) * (t - t0)) / Math.max(1e-6, t1 - t0)) * cutout.opacity;
}

/**
 * CSS `mask-image` that removes the same amount of darkness around the hero as painting the given
 * black circles into the SVG luminance mask does: every circle keeps `1 - alpha` of what is below,
 * so stacked circles multiply. Sized in % of a box twice the garden's width and height.
 */
export function buildHaloMaskImage(cutouts: readonly HaloCutout[]): string {
  const active = cutouts.filter(c => c.radius > 0 && c.opacity > 0);
  const outer = active.reduce((max, c) => Math.max(max, c.radius), 0);
  if (outer <= 0) return 'none';
  const stops: string[] = [];
  for (let i = 0; i <= HALO_MASK_SAMPLES; i++) {
    const t = i / HALO_MASK_SAMPLES;
    const keep = active.reduce((acc, c) => acc * (1 - cutoutAlphaAt(c, outer * t)), 1);
    stops.push(`rgba(0,0,0,${keep.toFixed(4)}) ${(t * 100).toFixed(2)}%`);
  }
  const rx = outer / 2;
  const ry = (outer / GARDEN_WORLD_H) * 50;
  return `radial-gradient(${rx.toFixed(3)}% ${ry.toFixed(3)}% at 50% 50%, ${stops.join(', ')})`;
}

const SCOTOPIC_HALO_MASK = buildHaloMaskImage([
  { radius: SCOTOPIC_HERO_RADIUS, opacity: 1, stops: SCOTOPIC_HERO_STOPS }
]);

/**
 * How long after a walk the halo stays on its own moving layers. Covers the end of the transition,
 * and lets taps in quick succession reuse the layers instead of rebuilding them for every walk.
 */
const HALO_LAYER_HOLD_MS = 2500;

/** Above this many shades a stepped fade would repaint about as often as a smooth one. */
const MAX_FADE_STEPS = 60;

const fadeEasingCache = new Map<number, string>();

/** Time (0..1) at which CSS `ease-out`, cubic-bezier(0, 0, 0.58, 1), reaches `progress`. */
function easeOutTimeAt(progress: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const s = (lo + hi) / 2;
    if (3 * (1 - s) * s * s + s * s * s < progress) lo = s;
    else hi = s;
  }
  const s = (lo + hi) / 2;
  return 3 * (1 - s) * s * s * 0.58 + s * s * s;
}

/**
 * `ease-out` for an opacity fade of size `delta`, advancing one 8-bit shade at a time. Each change of
 * the veil's opacity repaints the whole garden, and frames that differ by less than one shade look the
 * same, so only the visible ones are painted. The steps stay within half a shade of the smooth curve.
 */
export function shadeStepEaseOut(delta: number): string {
  const steps = Math.max(1, Math.ceil(Math.abs(delta) * 255));
  if (steps > MAX_FADE_STEPS) return 'ease-out';
  let easing = fadeEasingCache.get(steps);
  if (!easing) {
    const parts: string[] = [];
    let from = 0;
    for (let k = 0; k <= steps; k++) {
      const to = k === steps ? 1 : easeOutTimeAt((k + 0.5) / steps);
      parts.push(`${(k / steps).toFixed(4)} ${(from * 100).toFixed(2)}% ${(to * 100).toFixed(2)}%`);
      from = to;
    }
    easing = `linear(${parts.join(', ')})`;
    fadeEasingCache.set(steps, easing);
  }
  return easing;
}

/** Easing for the veil's current fade; plain `ease-out` where `linear()` easing is not supported. */
function useVeilFadeEasing(veilOpacity: number): string {
  const [targets, setTargets] = useState([veilOpacity, veilOpacity, veilOpacity]);
  if (targets[0] !== veilOpacity) setTargets([veilOpacity, targets[0], targets[1]]);
  // A fade interrupted by a new one starts somewhere between the two targets before it.
  const delta = Math.max(Math.abs(veilOpacity - targets[1]), Math.abs(veilOpacity - targets[2]));
  return useMemo(() => {
    const easing = shadeStepEaseOut(delta);
    const supported =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('transition-timing-function', easing);
    return supported ? easing : 'ease-out';
  }, [delta]);
}

/** True from the render that moves the hero until shortly after that move's transition has finished. */
function useHeroGliding(heroPos: Point2D, durationMs: number): boolean {
  const posKey = `${heroPos.x},${heroPos.y}`;
  const [glide, setGlide] = useState({ posKey, active: false });
  if (glide.posKey !== posKey) {
    setGlide({ posKey, active: durationMs > 0 });
  }
  useEffect(() => {
    if (!glide.active) return;
    const timer = window.setTimeout(
      () => setGlide(prev => (prev.posKey === glide.posKey ? { ...prev, active: false } : prev)),
      durationMs + HALO_LAYER_HOLD_MS
    );
    return () => window.clearTimeout(timer);
  }, [glide, durationMs]);
  return glide.active;
}

/**
 * Full-garden darkness layer with a see-through halo that follows the hero.
 *
 * Moving a circle inside an SVG `<mask>` repaints the whole garden on every frame of a walk. While
 * the hero glides, the halo is cut by a CSS mask on a box that moves with the hero instead, and the
 * darkness inside that box is moved back by the same amount so it stays put. Both are plain
 * transform transitions, which the compositor runs without repainting anything. At rest the halo is
 * part of the SVG mask again, so a still garden costs no extra compositing.
 */
function HeroHaloLayer({
  heroPos,
  durationMs,
  easing,
  gliding,
  maskImage,
  style,
  areaRef,
  children
}: {
  heroPos: Point2D;
  durationMs: number;
  easing: string;
  gliding: boolean;
  maskImage: string;
  style?: CSSProperties;
  areaRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const transition = gliding ? `transform ${durationMs}ms ${easing}` : 'none';
  return (
    <div ref={areaRef} className="absolute inset-0 pointer-events-none overflow-hidden" style={style}>
      <div
        className="absolute pointer-events-none"
        data-halo-gliding={gliding ? 'true' : 'false'}
        style={{
          left: '-100%',
          top: '-100%',
          width: '200%',
          height: '200%',
          transform: `translate(${heroPos.x / 2}%, ${heroPos.y / 2}%)`,
          transition,
          ...(gliding ? { willChange: 'transform', WebkitMaskImage: maskImage, maskImage } : {})
        }}
      >
        <div
          className="absolute pointer-events-none"
          style={{
            left: '50%',
            top: '50%',
            width: '50%',
            height: '50%',
            transform: `translate(${-heroPos.x}%, ${-heroPos.y}%)`,
            transition,
            ...(gliding ? { willChange: 'transform' } : {})
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Mobile-safe Scotopic Grayscale Rod-Vision (`mixBlendMode: 'saturation'`, `zIndex: 184`).
 * Drains color outside lit Tōrō lantern cones, Quick Light Sweep, and Hero's close circle
 * while leaving shiny reflections (`zIndex: 192`) and eye glints (`zIndex: 204`) vivid above.
 * Uses direct polygon gradient fills (zero `<clipPath>` inside `<mask>`) to avoid mobile flicker.
 */
export const ScotopicDesaturateLayer = React.memo(function ScotopicDesaturateLayer({
  adaptRatio,
  restorationProgress,
  heroInLight,
  heroPos,
  heroTransitionDurationMs = 0,
  heroTransitionEasing = 'ease-out',
  lightningActive,
  lightningIntensity = lightningActive ? 1 : 0,
  mysticalAwakening = false,
  sweepPath,
  sweepPolygon = null,
  brazierPolygons
}: {
  adaptRatio: number;
  restorationProgress: number;
  heroInLight: boolean;
  heroPos: Point2D;
  heroTransitionDurationMs?: number;
  heroTransitionEasing?: string;
  lightningActive: boolean;
  lightningIntensity?: number;
  mysticalAwakening?: boolean;
  sweepPath: string;
  sweepPolygon?: readonly Point2D[] | null;
  brazierPolygons: readonly BrazierLightPolygon[];
}) {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const gliding = useHeroGliding(heroPos, heroTransitionDurationMs);
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const { scotopicDesaturateOpacity } = computeDarkAdaptationVisuals({
    adaptRatio,
    heroInLight,
    restorationProgress,
    lightningIntensity: lStrength,
    mysticalAwakening
  });

  const propTiles = usePropShadeTiles({
    area,
    brazierPolygons,
    sweepPolygon,
    sweepOrigin: sweepPolygon ? heroPos : null,
    falloff: SCOTOPIC_FALLOFF,
    shadowFill: '#ffffff'
  });

  if (scotopicDesaturateOpacity <= 0.01) {
    return null;
  }

  const mobileSafe = isMobileGraphicsDevice();

  return (
    <HeroHaloLayer
      heroPos={heroPos}
      durationMs={heroTransitionDurationMs}
      easing={heroTransitionEasing}
      gliding={gliding}
      maskImage={SCOTOPIC_HALO_MASK}
      areaRef={setArea}
      style={{
        zIndex: 184,
        // The fill is a single flat colour, so fading the whole layer looks the same as fading the fill
        // and needs no repaint.
        opacity: mobileSafe ? Number((scotopicDesaturateOpacity * 0.28).toFixed(2)) : scotopicDesaturateOpacity,
        transition: lightningActive ? 'none' : 'opacity 900ms ease-out',
        ...(mobileSafe ? {} : { mixBlendMode: 'saturation' as const })
      }}
    >
      <svg
        data-testid="ninja-scotopic-desaturate"
        data-scotopic-mode={mobileSafe ? 'mobile-tint' : 'saturation'}
        viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <radialGradient id="ng-sc-hero-cutout" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" stopOpacity="1" />
            <stop offset="60%" stopColor="#000000" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>

          {brazierPolygons.map(poly => (
            <radialGradient
              key={`scgrad-${poly.id}`}
              id={`ng-sc-brazier-grad-${poly.id}`}
              cx={poly.x}
              cy={poly.y * GARDEN_SCREENS}
              r={poly.radius}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#000000" stopOpacity="1" />
              <stop offset="70%" stopColor="#000000" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
            </radialGradient>
          ))}

          {sweepPath && (
            <radialGradient
              id="ng-sc-sweep-grad"
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
              r={SWEEP_RADIUS}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#000000" stopOpacity="1" />
              <stop offset="70%" stopColor="#000000" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
            </radialGradient>
          )}

          <mask id="ng-scotopic-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height={GARDEN_WORLD_H}>
            <rect x="0" y="0" width="100" height={GARDEN_WORLD_H} fill="#ffffff" />
            {sweepPath && (
              <path d={sweepPath} fill="url(#ng-sc-sweep-grad)" />
            )}
            {brazierPolygons.map(poly => (
              <path
                key={`sc-poly-${poly.id}`}
                d={drawnBrazier(poly).path}
                fill={`url(#ng-sc-brazier-grad-${poly.id})`}
              />
            ))}
            <PropTiles tiles={propTiles} />
            {!gliding && (
              <g transform={heroHaloTransform(heroPos)}>
                <circle cx={0} cy={0} r={SCOTOPIC_HERO_RADIUS} fill="url(#ng-sc-hero-cutout)" />
              </g>
            )}
          </mask>
        </defs>

        <rect
          x="0"
          y="0"
          width="100"
          height={GARDEN_WORLD_H}
          fill={mobileSafe ? '#1b2232' : '#808080'}
          mask="url(#ng-scotopic-mask)"
        />
      </svg>
    </HeroHaloLayer>
  );
});

/**
 * Lightweight phosphene veil (`zIndex: 185`) driven by live Phosphene Settings.
 * Defaults use normal alpha compositing (zero `mix-blend-mode` readback and zero
 * 30fps canvas uploads so mobile GPUs never flicker).
 */
export const DriftingPhospheneLayer = React.memo(function DriftingPhospheneLayer({
  adaptRatio,
  restorationProgress,
  heroInLight,
  lightningActive,
  lightningIntensity = lightningActive ? 1 : 0,
  mysticalAwakening = false
}: {
  adaptRatio: number;
  restorationProgress: number;
  heroInLight: boolean;
  lightningActive: boolean;
  lightningIntensity?: number;
  mysticalAwakening?: boolean;
}) {
  const [phospheneSettings] = usePhospheneSettings();
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const { phospheneOpacity: baseOpacity, effectiveAdapt } = computeDarkAdaptationVisuals({
    adaptRatio,
    heroInLight,
    restorationProgress,
    lightningIntensity: lStrength,
    mysticalAwakening
  });
  const phospheneOpacity = computeEffectivePhospheneOpacity(
    baseOpacity,
    phospheneSettings,
    effectiveAdapt,
    heroInLight,
    lStrength,
    mysticalAwakening
  );
  const layerSpecs = useMemo(() => getPhospheneLayerSpecs(phospheneSettings), [phospheneSettings]);
  const layerRenderData = useMemo(
    () =>
      layerSpecs.map((spec) => ({
        spec,
        url: getPhospheneTileUrl(phospheneSettings, spec.index, layerSpecs.length),
        drift: computePhospheneDrift(phospheneSettings, spec.angleDeg, spec.speedMult)
      })),
    [phospheneSettings, layerSpecs]
  );
  const hasPulse = phospheneSettings.pulseAmount > 0 && phospheneOpacity > 0.01;
  const hasAnyDrift = layerRenderData.some((l) => l.drift !== null);
  const tilePx = phospheneSettings.tileSize;
  const pulseAnimName = hasPulse ? `ng-phosphene-pulse-${Math.round(phospheneSettings.pulseAmount * 100)}` : '';
  const pulseMin = Math.max(0.05, 1 - phospheneSettings.pulseAmount);

  const outerStyle: React.CSSProperties = {
    zIndex: 185,
    opacity: phospheneOpacity,
    transition: lightningActive ? 'none' : 'opacity 1100ms ease-out',
    ...(phospheneSettings.blendMode !== 'normal'
      ? { mixBlendMode: phospheneSettings.blendMode as React.CSSProperties['mixBlendMode'] }
      : {})
  };

  if (layerRenderData.length === 1 && !hasAnyDrift && !hasPulse) {
    return (
      <div
        data-testid="ninja-phosphene-layer"
        data-opacity={phospheneOpacity.toFixed(2)}
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={{
          ...outerStyle,
          backgroundImage: `url("${layerRenderData[0].url}")`,
          backgroundRepeat: 'repeat',
          backgroundSize: `${tilePx}px ${tilePx}px`
        }}
      />
    );
  }

  const keyframeCss = [
    ...layerRenderData.map(({ spec, drift }) => {
      if (!drift) return '';
      const name = `ng-phosphene-drift-${spec.index}-${drift.dx}-${drift.dy}`.replace(/-/g, 'm');
      return `@keyframes ${name} { from { transform: translate3d(0px, 0px, 0); } to { transform: translate3d(${drift.dx}px, ${drift.dy}px, 0); } }`;
    }),
    hasPulse
      ? `@keyframes ${pulseAnimName} { 0%, 100% { opacity: 1; } 50% { opacity: ${pulseMin.toFixed(2)}; } }`
      : ''
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div
      data-testid="ninja-phosphene-layer"
      data-opacity={phospheneOpacity.toFixed(2)}
      className="absolute inset-0 pointer-events-none overflow-hidden"
      style={outerStyle}
    >
      {keyframeCss && <style>{keyframeCss}</style>}
      {layerRenderData.map(({ spec, url, drift }) => {
        const padPx = drift ? Math.max(Math.abs(drift.dx), Math.abs(drift.dy)) : 0;
        const driftAnimName = drift
          ? `ng-phosphene-drift-${spec.index}-${drift.dx}-${drift.dy}`.replace(/-/g, 'm')
          : '';
        const animations = [
          drift ? `${driftAnimName} ${drift.durationSec.toFixed(2)}s linear infinite` : '',
          hasPulse
            ? `${pulseAnimName} ${phospheneSettings.pulseSpeedSec.toFixed(2)}s ease-in-out ${spec.pulseDelaySec.toFixed(2)}s infinite`
            : ''
        ].filter(Boolean);
        return (
          <div
            key={spec.index}
            style={{
              position: 'absolute',
              inset: `-${padPx}px`,
              backgroundImage: `url("${url}")`,
              backgroundRepeat: 'repeat',
              backgroundSize: `${tilePx}px ${tilePx}px`,
              willChange: drift ? 'transform' : undefined,
              animation: animations.length > 0 ? animations.join(', ') : undefined
            }}
          />
        );
      })}
    </div>
  );
});

/**
 * Plane 2: Atmospheric Eigengrau (#121318), Static Visual Snow Texture,
 * Scotopic Clarity & Warm Tōrō Light Cones.
 */
export const AtmosphericVeilSvg = React.memo(function AtmosphericVeilSvg({
  adaptRatio,
  restorationProgress,
  heroInLight,
  heroPos,
  heroTransitionDurationMs = 0,
  heroTransitionEasing = 'ease-out',
  lightningActive,
  lightningIntensity = lightningActive ? 1 : 0,
  mysticalAwakening = false,
  moonlightPath,
  moonlightPolygon = null,
  sweepPath,
  sweepPolygon = null,
  brazierPolygons
}: {
  adaptRatio: number;
  restorationProgress: number;
  heroInLight: boolean;
  heroPos: Point2D;
  heroTransitionDurationMs?: number;
  heroTransitionEasing?: string;
  lightningActive: boolean;
  lightningIntensity?: number;
  mysticalAwakening?: boolean;
  moonlightPath: string;
  moonlightPolygon?: readonly Point2D[] | null;
  sweepPath: string;
  sweepPolygon?: readonly Point2D[] | null;
  brazierPolygons: readonly BrazierLightPolygon[];
}) {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const gliding = useHeroGliding(heroPos, heroTransitionDurationMs);
  const snowTileUrl = getPrebakedVisualSnowUrl();
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const {
    noiseOpacity,
    veilFillOpacity,
    shadowMaskFill,
    moonlightMaskFill,
    closeHaloRadius,
    nightVisionHaloRadius,
    nightVisionHaloOpacity
  } = computeDarkAdaptationVisuals({
    adaptRatio,
    heroInLight,
    restorationProgress,
    lightningIntensity: lStrength,
    mysticalAwakening
  });
  const propTiles = usePropShadeTiles({
    area,
    brazierPolygons,
    sweepPolygon,
    sweepOrigin: sweepPolygon ? heroPos : null,
    falloff: VEIL_FALLOFF,
    shadowFill: shadowMaskFill,
    moon: moonlightPolygon
      ? { polygon: moonlightPolygon, origin: MOONLIGHT_ORIGIN, radius: MOONLIGHT_RADIUS, fill: moonlightMaskFill }
      : null
  });
  const glowTiles = usePropGlowTiles(area, brazierPolygons, mysticalAwakening ? '45,212,191' : '245,158,11');
  const veilFadeEasing = useVeilFadeEasing(veilFillOpacity);
  const haloMaskImage = useMemo(
    () => buildHaloMaskImage([
      { radius: closeHaloRadius, opacity: 1, stops: CLOSE_HALO_STOPS },
      { radius: nightVisionHaloRadius, opacity: nightVisionHaloOpacity, stops: NIGHT_VISION_STOPS }
    ]),
    [closeHaloRadius, nightVisionHaloRadius, nightVisionHaloOpacity]
  );

  return (
    <>
      <HeroHaloLayer
        heroPos={heroPos}
        durationMs={heroTransitionDurationMs}
        easing={heroTransitionEasing}
        gliding={gliding}
        maskImage={haloMaskImage}
        areaRef={setArea}
      >
        <svg
          viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
          preserveAspectRatio="none"
          className="w-full h-full pointer-events-none"
        >
          <defs>
            <pattern id="ng-noise-tile" width="38" height="38" patternUnits="userSpaceOnUse">
              <image href={snowTileUrl} width="38" height="38" preserveAspectRatio="none" />
            </pattern>

            <radialGradient id="ng-night-vision-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#000000" stopOpacity="0.86" />
              <stop offset="55%" stopColor="#000000" stopOpacity="0.50" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="ng-close-proximity-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#000000" stopOpacity="1" />
              <stop offset="48%" stopColor="#000000" stopOpacity="0.88" />
              <stop offset="82%" stopColor="#000000" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            {brazierPolygons.map(poly => (
              <radialGradient
                key={`vgrad-${poly.id}`}
                id={`ng-v-mask-grad-${poly.id}`}
                cx={poly.x}
                cy={poly.y * GARDEN_SCREENS}
                r={poly.radius}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#000000" stopOpacity="1" />
                <stop offset="68%" stopColor="#000000" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.42" />
              </radialGradient>
            ))}

            {sweepPath && (
              <radialGradient
                id="ng-v-sweep-mask-grad"
                cx={heroPos.x}
                cy={heroPos.y * GARDEN_SCREENS}
                r={SWEEP_RADIUS}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#000000" stopOpacity="1" />
                <stop offset="68%" stopColor="#000000" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.2" />
              </radialGradient>
            )}

            <mask id="ng-shadow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height={GARDEN_WORLD_H}>
              <rect x="0" y="0" width="100" height={GARDEN_WORLD_H} fill={shadowMaskFill} />
              {moonlightPath && (
                <path
                  d={moonlightPath}
                  fill={moonlightMaskFill}
                />
              )}
              {sweepPath && (
                <path d={sweepPath} fill="url(#ng-v-sweep-mask-grad)" />
              )}
              {brazierPolygons.map(poly => (
                <path
                  key={`mask-poly-${poly.id}`}
                  d={drawnBrazier(poly).path}
                  fill={`url(#ng-v-mask-grad-${poly.id})`}
                />
              ))}
              <PropTiles tiles={propTiles} />
              {/* Always-on close-proximity clear halo around Hero so feet & nearby objects are readable in pitch dark */}
              <g transform={heroHaloTransform(heroPos)} visibility={gliding ? 'hidden' : undefined}>
                <circle
                  data-testid="ninja-close-proximity-halo"
                  cx={0}
                  cy={0}
                  r={closeHaloRadius}
                  fill="url(#ng-close-proximity-halo)"
                />
                {nightVisionHaloRadius > 0 && (
                  <circle
                    data-testid="ninja-night-vision-halo"
                    cx={0}
                    cy={0}
                    r={nightVisionHaloRadius}
                    opacity={nightVisionHaloOpacity}
                    fill="url(#ng-night-vision-halo)"
                  />
                )}
              </g>
            </mask>
          </defs>

          {/* Single-pass masked darkness + static atmospheric grain & phosphene texture (mobile-safe) */}
          <g mask="url(#ng-shadow-mask)">
            <rect
              x="0"
              y="0"
              width="100"
              height={GARDEN_WORLD_H}
              fill={mysticalAwakening ? '#132a3e' : '#0d0f15'}
              fillOpacity={veilFillOpacity}
              style={{
                transition: lightningActive
                  ? 'none'
                  : mysticalAwakening
                    ? 'fill-opacity 1500ms ease-out, fill 1200ms ease-out'
                    : `fill-opacity 1300ms ${veilFadeEasing}`
              }}
            />

            <g id="ng-nocturnal-noise" opacity={noiseOpacity}>
              <rect
                x="0"
                y="0"
                width="100"
                height={GARDEN_WORLD_H}
                fill="url(#ng-noise-tile)"
              />
            </g>
          </g>
        </svg>
      </HeroHaloLayer>

      <svg
        viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <radialGradient id="ng-mystical-awakening" cx="50%" cy="10%" r="85%">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.42" />
            <stop offset="38%" stopColor="#2dd4bf" stopOpacity="0.24" />
            <stop offset="72%" stopColor="#fde68a" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#312e81" stopOpacity="0.1" />
          </radialGradient>

          <radialGradient id="ng-sweep-beam" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.46" />
            <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>

          {brazierPolygons.map(poly => (
            <radialGradient
              key={`wgrad-${poly.id}`}
              id={`ng-warm-cone-grad-${poly.id}`}
              cx={poly.x}
              cy={poly.y * GARDEN_SCREENS}
              r={poly.radius}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={mysticalAwakening ? '#a5f3fc' : '#fde68a'} stopOpacity={mysticalAwakening ? '0.46' : '0.34'} />
              <stop offset="55%" stopColor={mysticalAwakening ? '#2dd4bf' : '#f59e0b'} stopOpacity={mysticalAwakening ? '0.24' : '0.14'} />
              <stop offset="100%" stopColor={mysticalAwakening ? '#6366f1' : '#f59e0b'} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>

        {mysticalAwakening && (
          <rect
            data-testid="ninja-mystical-awakening"
            x="0"
            y="0"
            width="100"
            height={GARDEN_WORLD_H}
            fill="url(#ng-mystical-awakening)"
            style={{ transition: 'opacity 1400ms ease-out' }}
          />
        )}

        {sweepPath && (
          <path
            d={sweepPath}
            fill="url(#ng-sweep-beam)"
            opacity={0.75}
          />
        )}

        {brazierPolygons.map(poly => (
          <path
            key={`warm-cone-${poly.id}`}
            d={drawnBrazier(poly).path}
            fill={`url(#ng-warm-cone-grad-${poly.id})`}
          />
        ))}
        <PropTiles tiles={glowTiles} />
      </svg>
    </>
  );
});
