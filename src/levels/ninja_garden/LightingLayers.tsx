import React from 'react';
import type { Point2D } from '../../types/index.ts';
import { GARDEN_PROPS, GARDEN_SCREENS, LOW_COVER_PROPS } from './data.ts';
import { SWEEP_RADIUS, type BrazierLightPolygon } from './logic.ts';

export const GARDEN_WORLD_H = Math.round(GARDEN_SCREENS * 100);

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
  moonlightPointsStr,
  brazierPolygons,
  sweepPointsStr,
  heroPos,
  lightningActive,
  lightningIntensity = lightningActive ? 1 : 0
}: {
  moonlightPointsStr: string;
  brazierPolygons: readonly BrazierLightPolygon[];
  sweepPointsStr: string;
  heroPos: Point2D;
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
          <filter id="ng-moon-soft" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="0.55" />
          </filter>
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
          {sweepPointsStr && (
            <radialGradient
              id="ng-g-sweep-grad"
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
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
            {moonlightPointsStr && (
              <polygon
                points={moonlightPointsStr}
                fill={lightningActive ? '#000000' : '#181a24'}
                filter="url(#ng-moon-soft)"
              />
            )}
            {sweepPointsStr && (
              <polygon points={sweepPointsStr} fill="url(#ng-g-sweep-grad)" />
            )}
            {brazierPolygons.map(poly => (
              <polygon
                key={`gmask-${poly.id}`}
                points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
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
        : Number((0.72 + effectiveAdapt * 0.24).toFixed(2));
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
  sweepPointsStr,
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
  sweepPointsStr: string;
  brazierPolygons: readonly BrazierLightPolygon[];
}) {
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const { scotopicDesaturateOpacity } = computeDarkAdaptationVisuals({
    adaptRatio,
    heroInLight,
    restorationProgress,
    lightningIntensity: lStrength,
    mysticalAwakening
  });

  if (scotopicDesaturateOpacity <= 0.01) {
    return null;
  }

  return (
    <svg
      data-testid="ninja-scotopic-desaturate"
      viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 184, mixBlendMode: 'saturation' }}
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

        {sweepPointsStr && (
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
          <g
            style={{
              transform: `translate(${heroPos.x.toFixed(2)}px, ${(heroPos.y * GARDEN_SCREENS).toFixed(2)}px)`,
              transition: heroTransitionDurationMs > 0
                ? `transform ${heroTransitionDurationMs}ms ${heroTransitionEasing}`
                : undefined
            }}
          >
            <circle cx={0} cy={0} r={12} fill="url(#ng-sc-hero-cutout)" />
          </g>
          {sweepPointsStr && (
            <polygon points={sweepPointsStr} fill="url(#ng-sc-sweep-grad)" />
          )}
          {brazierPolygons.map(poly => (
            <polygon
              key={`sc-poly-${poly.id}`}
              points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
              fill={`url(#ng-sc-brazier-grad-${poly.id})`}
            />
          ))}
        </mask>
      </defs>

      <rect
        x="0"
        y="0"
        width="100"
        height={GARDEN_WORLD_H}
        fill="#808080"
        fillOpacity={scotopicDesaturateOpacity}
        mask="url(#ng-scotopic-mask)"
        style={{
          transition: lightningActive ? 'fill-opacity 40ms linear' : 'fill-opacity 900ms ease-out'
        }}
      />
    </svg>
  );
});

const PHOSPHENE_DRIFT_TILE_A =
  'url("data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="380" height="440" viewBox="0 0 380 440">' +
      '<defs>' +
        '<radialGradient id="pa1"><stop offset="0%" stop-color="#4f46e5" stop-opacity="0.14"/><stop offset="60%" stop-color="#3730a3" stop-opacity="0.06"/><stop offset="100%" stop-color="#1e1b4b" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="pa2"><stop offset="0%" stop-color="#0f172a" stop-opacity="0"/><stop offset="52%" stop-color="#14b8a6" stop-opacity="0.09"/><stop offset="76%" stop-color="#6366f1" stop-opacity="0.12"/><stop offset="100%" stop-color="#0f172a" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="pa3"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.11"/><stop offset="55%" stop-color="#312e81" stop-opacity="0.05"/><stop offset="100%" stop-color="#0f172a" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<ellipse cx="92" cy="84" rx="76" ry="54" transform="rotate(-18 92 84)" fill="url(#pa1)"/>' +
      '<ellipse cx="295" cy="176" rx="58" ry="82" transform="rotate(24 295 176)" fill="url(#pa2)"/>' +
      '<ellipse cx="145" cy="336" rx="88" ry="56" transform="rotate(11 145 336)" fill="url(#pa3)"/>' +
      '<path d="M220 295 Q275 262 328 318" fill="none" stroke="rgba(129,140,248,0.09)" stroke-width="16" stroke-linecap="round"/>' +
    '</svg>'
  ) +
  '")';

const PHOSPHENE_DRIFT_TILE_B =
  'url("data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="490" viewBox="0 0 420 490">' +
      '<defs>' +
        '<radialGradient id="pb1"><stop offset="0%" stop-color="#0f172a" stop-opacity="0"/><stop offset="54%" stop-color="#38bdf8" stop-opacity="0.08"/><stop offset="76%" stop-color="#818cf8" stop-opacity="0.11"/><stop offset="100%" stop-color="#0f172a" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="pb2"><stop offset="0%" stop-color="#4338ca" stop-opacity="0.13"/><stop offset="60%" stop-color="#1e1b4b" stop-opacity="0.05"/><stop offset="100%" stop-color="#0f172a" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<ellipse cx="286" cy="108" rx="84" ry="52" transform="rotate(14 286 108)" fill="url(#pb1)"/>' +
      '<ellipse cx="112" cy="242" rx="68" ry="90" transform="rotate(-22 112 242)" fill="url(#pb2)"/>' +
      '<ellipse cx="304" cy="396" rx="74" ry="58" transform="rotate(-10 304 396)" fill="url(#pb2)"/>' +
      '<path d="M52 104 Q118 68 176 116" fill="none" stroke="rgba(45,212,191,0.08)" stroke-width="14" stroke-linecap="round"/>' +
    '</svg>'
  ) +
  '")';

/**
 * GPU-composited counter-drifting phosphene rings & muted eigengrau wisps (`zIndex: 185`).
 * Runs outside SVG `<mask>` so peripheral motion acts as a gentle distractor without mobile flicker.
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
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const { phospheneOpacity } = computeDarkAdaptationVisuals({
    adaptRatio,
    heroInLight,
    restorationProgress,
    lightningIntensity: lStrength,
    mysticalAwakening
  });

  return (
    <div
      data-testid="ninja-phosphene-layer"
      data-opacity={phospheneOpacity.toFixed(2)}
      className="absolute inset-0 pointer-events-none overflow-hidden"
      style={{
        zIndex: 185,
        opacity: phospheneOpacity,
        transition: lightningActive ? 'opacity 60ms linear' : 'opacity 1100ms ease-out'
      }}
    >
      <div
        className="absolute inset-[-12%] animate-garden-phosphene-a pointer-events-none"
        style={{
          backgroundImage: PHOSPHENE_DRIFT_TILE_A,
          backgroundRepeat: 'repeat',
          backgroundSize: '380px 440px',
          mixBlendMode: 'screen'
        }}
      />
      <div
        className="absolute inset-[-12%] animate-garden-phosphene-b pointer-events-none"
        style={{
          backgroundImage: PHOSPHENE_DRIFT_TILE_B,
          backgroundRepeat: 'repeat',
          backgroundSize: '420px 490px',
          mixBlendMode: 'screen'
        }}
      />
    </div>
  );
});

/**
 * Plane 2: Atmospheric Eigengrau (#121318), Static Visual Snow Texture,
 * Phosphene Veil, Scotopic Clarity & Warm Tōrō Light Cones.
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
  moonlightPointsStr,
  sweepPointsStr,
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
  moonlightPointsStr: string;
  sweepPointsStr: string;
  brazierPolygons: readonly BrazierLightPolygon[];
}) {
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

  return (
    <svg
      viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
      preserveAspectRatio="none"
      className="w-full h-full pointer-events-none"
    >
      <defs>
        <pattern id="ng-noise-tile" width="38" height="38" patternUnits="userSpaceOnUse">
          <image href={snowTileUrl} width="38" height="38" preserveAspectRatio="none" />
        </pattern>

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

        {sweepPointsStr && (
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
          {moonlightPointsStr && (
            <polygon
              points={moonlightPointsStr}
              fill={moonlightMaskFill}
            />
          )}
          {/* Always-on close-proximity clear halo around Hero so feet & nearby objects are readable in pitch dark */}
          <g
            style={{
              transform: `translate(${heroPos.x.toFixed(2)}px, ${(heroPos.y * GARDEN_SCREENS).toFixed(2)}px)`,
              transition: heroTransitionDurationMs > 0
                ? `transform ${heroTransitionDurationMs}ms ${heroTransitionEasing}`
                : undefined
            }}
          >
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
          {sweepPointsStr && (
            <polygon points={sweepPointsStr} fill="url(#ng-v-sweep-mask-grad)" />
          )}
          {brazierPolygons.map(poly => (
            <polygon
              key={`mask-poly-${poly.id}`}
              points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
              fill={`url(#ng-v-mask-grad-${poly.id})`}
            />
          ))}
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
              ? 'fill-opacity 40ms linear'
              : mysticalAwakening
                ? 'fill-opacity 1500ms ease-out, fill 1200ms ease-out'
                : 'fill-opacity 1300ms ease-out'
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

      {sweepPointsStr && (
        <polygon
          points={sweepPointsStr}
          fill="url(#ng-sweep-beam)"
          opacity={0.75}
        />
      )}

      {brazierPolygons.map(poly => (
        <polygon
          key={`warm-cone-${poly.id}`}
          points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
          fill={`url(#ng-warm-cone-grad-${poly.id})`}
        />
      ))}
    </svg>
  );
});
