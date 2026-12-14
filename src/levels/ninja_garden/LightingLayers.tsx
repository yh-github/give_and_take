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
      const size = 160;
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
          [108, 122, 224, 0.36],
          [74, 92, 186, 0.30],
          [45, 188, 184, 0.24],
          [146, 118, 232, 0.28]
        ];
        for (let p = 0; p < 28; p++) {
          const cx = nextRand() * size;
          const cy = nextRand() * size;
          const r = 22 + nextRand() * 34;
          const [cr, cg, cb, alpha] = tones[p % tones.length];
          for (const ox of [-size, 0, size]) {
            for (const oy of [-size, 0, size]) {
              const gx = cx + ox;
              const gy = cy + oy;
              if (gx + r < 0 || gx - r > size || gy + r < 0 || gy - r > size) continue;
              const grad = ctx.createRadialGradient(gx, gy, r * 0.08, gx, gy, r);
              grad.addColorStop(0, `rgba(${cr},${cg},${cb},${alpha})`);
              grad.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(alpha * 0.48).toFixed(3)})`);
              grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(gx, gy, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        // Subtle curved organic eigengrau wisps
        ctx.lineCap = 'round';
        for (let w = 0; w < 8; w++) {
          const sx = nextRand() * size;
          const sy = nextRand() * size;
          const rad = 16 + nextRand() * 20;
          const a0 = nextRand() * Math.PI * 2;
          const a1 = a0 + 0.9 + nextRand() * 1.1;
          ctx.strokeStyle = w % 2 === 0 ? 'rgba(138, 152, 240, 0.14)' : 'rgba(94, 212, 206, 0.12)';
          ctx.lineWidth = 4 + nextRand() * 4;
          for (const ox of [-size, 0, size]) {
            for (const oy of [-size, 0, size]) {
              ctx.beginPath();
              ctx.arc(sx + ox, sy + oy, rad, a0, a1);
              ctx.stroke();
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
      '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56">' +
        '<defs>' +
          '<radialGradient id="g1"><stop offset="0%" stop-color="#6c7ae0" stop-opacity="0.34"/><stop offset="100%" stop-color="#6c7ae0" stop-opacity="0"/></radialGradient>' +
          '<radialGradient id="g2"><stop offset="0%" stop-color="#2dbcb8" stop-opacity="0.24"/><stop offset="100%" stop-color="#2dbcb8" stop-opacity="0"/></radialGradient>' +
        '</defs>' +
        '<circle cx="18" cy="20" r="22" fill="url(#g1)"/>' +
        '<circle cx="42" cy="40" r="20" fill="url(#g2)"/>' +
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
  shadowMaskFill: string;
  moonlightMaskFill: string;
  closeHaloRadius: number;
  nightVisionHaloRadius: number;
  nightVisionHaloOpacity: number;
}

/**
 * Computes progressive biological dark-adaptation parameters using a convex
 * curve so partial adaptation (`1/4`..`3/4`) keeps meaningful darkness, snow,
 * and phosphenes until full `4/4` scotopic adaptation completes.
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
        ? 0.28
        : Number(Math.max(0.06, (1 - effectiveAdapt) * 0.94).toFixed(2));
  const noiseOpacity = mysticalAwakening
    ? 0
    : lStrength > 0.25
      ? 0.04
      : heroInLight
        ? 0.42
        : Number(Math.max(0.10, (1 - effectiveAdapt) * 0.88).toFixed(2));
  const baseDarkOpacity = heroInLight
    ? 0.94
    : Math.max(0.56, 0.97 - effectiveAdapt * 0.39 - restorationProgress * 0.04);
  const veilFillOpacity = mysticalAwakening
    ? 0.12
    : Number(Math.max(0.08, baseDarkOpacity * (1 - lStrength * 0.9)).toFixed(2));
  const shadowMaskFill = clamped >= 1
    ? '#b8b8c4'
    : clamped >= 0.75
      ? '#d6d8e2'
      : clamped >= 0.5
        ? '#e6e8f0'
        : '#f6f6fa';
  const moonlightMaskFill = clamped >= 1
    ? '#222230'
    : clamped >= 0.75
      ? '#484858'
      : clamped >= 0.5
        ? '#666678'
        : '#8e8e9e';
  const closeHaloRadius = Number((13 + effectiveAdapt * 15).toFixed(2));
  const nightVisionHaloRadius = clamped >= 0.5 ? Number((18 + effectiveAdapt * 26).toFixed(2)) : 0;
  const nightVisionHaloOpacity = clamped >= 0.5 ? Number(Math.min(1, effectiveAdapt * 1.05).toFixed(2)) : 0;

  return {
    effectiveAdapt,
    phospheneOpacity,
    noiseOpacity,
    baseDarkOpacity,
    veilFillOpacity,
    shadowMaskFill,
    moonlightMaskFill,
    closeHaloRadius,
    nightVisionHaloRadius,
    nightVisionHaloOpacity
  };
}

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
    phospheneOpacity,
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
        <pattern id="ng-noise-tile" width="56" height="56" patternUnits="userSpaceOnUse">
          <image href={snowTileUrl} width="56" height="56" preserveAspectRatio="none" />
        </pattern>

        <radialGradient id="ng-phosphene-indigo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.54" />
          <stop offset="46%" stopColor="#4f46e5" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="ng-phosphene-violet" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.46" />
          <stop offset="50%" stopColor="#4338ca" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="ng-phosphene-ring" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1e1b4b" stopOpacity="0.06" />
          <stop offset="44%" stopColor="#2dd4bf" stopOpacity="0.34" />
          <stop offset="68%" stopColor="#a5b4fc" stopOpacity="0.44" />
          <stop offset="86%" stopColor="#38bdf8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="ng-phosphene-teal" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5eead4" stopOpacity="0.42" />
          <stop offset="52%" stopColor="#38bdf8" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>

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
          <stop offset="0%" stopColor="#000000" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#000000" stopOpacity="0.62" />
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
          fill={mysticalAwakening ? '#132a3e' : '#121318'}
          fillOpacity={veilFillOpacity}
          style={{
            transition: lightningActive
              ? 'fill-opacity 40ms linear'
              : mysticalAwakening
                ? 'fill-opacity 1500ms ease-out, fill 1200ms ease-out'
                : 'fill-opacity 1300ms ease-out'
          }}
        />

        <g data-testid="ninja-phosphene-layer" opacity={phospheneOpacity}>
          <ellipse cx="18" cy="24" rx="28" ry="34" fill="url(#ng-phosphene-indigo)" />
          <ellipse cx="76" cy="30" rx="26" ry="30" fill="url(#ng-phosphene-ring)" />
          <ellipse cx="42" cy="58" rx="34" ry="38" fill="url(#ng-phosphene-violet)" />
          <ellipse cx="80" cy="82" rx="36" ry="44" fill="url(#ng-phosphene-indigo)" />
          <ellipse cx="22" cy="96" rx="24" ry="32" fill="url(#ng-phosphene-teal)" />
          <ellipse cx="58" cy="118" rx="32" ry="36" fill="url(#ng-phosphene-ring)" />
          <ellipse cx="24" cy="146" rx="38" ry="44" fill="url(#ng-phosphene-violet)" />
          <ellipse cx="78" cy="160" rx="34" ry="42" fill="url(#ng-phosphene-indigo)" />
          <ellipse cx="48" cy="184" rx="28" ry="34" fill="url(#ng-phosphene-teal)" />
          <ellipse cx="74" cy="202" rx="24" ry="28" fill="url(#ng-phosphene-ring)" />
        </g>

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
