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
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(size, size);
        let seed = 0x51a7beef;
        for (let i = 0; i < img.data.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const v = (seed >>> 24) & 0xff;
          const bright = v > 155;
          img.data[i] = bright ? 128 : 48;
          img.data[i + 1] = bright ? 142 : 58;
          img.data[i + 2] = bright ? 196 : 98;
          img.data[i + 3] = Math.round((v / 255) * 140);
        }
        ctx.putImageData(img, 0, 0);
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
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' +
        '<rect x="2" y="3" width="2" height="2" fill="#818cf8" opacity="0.45"/>' +
        '<rect x="13" y="7" width="2" height="2" fill="#64748b" opacity="0.4"/>' +
        '<rect x="8" y="16" width="2" height="2" fill="#94a3b8" opacity="0.42"/>' +
        '<rect x="19" y="19" width="2" height="2" fill="#67e8f9" opacity="0.32"/>' +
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
  const shadowOpacity = Number((0.78 - lStrength * 0.66).toFixed(2));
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
              <polygon points={moonlightPointsStr} fill={lightningActive ? '#000000' : '#141414'} />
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

/**
 * True Scotopic Grayscale Saturation Filter outside lit Tōrōs when dark-adapted (`zIndex: 184`).
 */
export const ScotopicDesaturateLayer = React.memo(function ScotopicDesaturateLayer({
  adaptRatio,
  brazierPolygons,
  sweepPointsStr,
  heroPos
}: {
  adaptRatio: number;
  brazierPolygons: readonly BrazierLightPolygon[];
  sweepPointsStr: string;
  heroPos: Point2D;
}) {
  return (
    <svg
      data-testid="ninja-scotopic-desaturate"
      viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 184, mixBlendMode: 'saturation', transition: 'opacity 750ms ease-out' }}
    >
      <defs>
        <radialGradient id="ng-scotopic-cutout" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" />
          <stop offset="68%" stopColor="#262626" />
          <stop offset="100%" stopColor="#ffffff" />
        </radialGradient>
        {brazierPolygons.map(poly => (
          <clipPath key={`sc-clip-${poly.id}`} id={`ng-sc-brazier-${poly.id}`}>
            <polygon points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} />
          </clipPath>
        ))}
        {sweepPointsStr && (
          <clipPath id="ng-sc-sweep-clip">
            <polygon points={sweepPointsStr} />
          </clipPath>
        )}
        <mask id="ng-scotopic-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height={GARDEN_WORLD_H}>
          <rect x="0" y="0" width="100" height={GARDEN_WORLD_H} fill="#ffffff" />
          <circle
            cx={heroPos.x}
            cy={heroPos.y * GARDEN_SCREENS}
            r={13}
            fill="url(#ng-scotopic-cutout)"
          />
          {sweepPointsStr && (
            <circle
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
              r={SWEEP_RADIUS}
              fill="url(#ng-scotopic-cutout)"
              clipPath="url(#ng-sc-sweep-clip)"
            />
          )}
          {brazierPolygons.map(poly => (
            <circle
              key={`sc-mask-${poly.id}`}
              cx={poly.x}
              cy={poly.y * GARDEN_SCREENS}
              r={poly.radius}
              fill="url(#ng-scotopic-cutout)"
              clipPath={`url(#ng-sc-brazier-${poly.id})`}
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
        fillOpacity={Number((adaptRatio * 0.95).toFixed(2))}
        mask="url(#ng-scotopic-mask)"
      />
    </svg>
  );
});

/**
 * Plane 2: Atmospheric Eigengrau (#121318), Live Animated Visual Snow (zero live feTurbulence!),
 * Counter-Drifting Dual Phosphene Clouds/Rings, Scotopic Clarity & Warm Tōrō Light Cones.
 */
export const AtmosphericVeilSvg = React.memo(function AtmosphericVeilSvg({
  adaptRatio,
  restorationProgress,
  heroInLight,
  heroPos,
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
  lightningActive: boolean;
  lightningIntensity?: number;
  mysticalAwakening?: boolean;
  moonlightPointsStr: string;
  sweepPointsStr: string;
  brazierPolygons: readonly BrazierLightPolygon[];
}) {
  const snowTileUrl = getPrebakedVisualSnowUrl();
  const lStrength = lightningActive ? Math.max(0.18, lightningIntensity) : 0;
  const phospheneOpacity = mysticalAwakening
    ? 0
    : lStrength > 0.25
      ? 0.03
      : heroInLight
        ? 0.14
        : Number(Math.max(0.08, (1 - adaptRatio) * 0.92).toFixed(2));
  const noiseOpacity = mysticalAwakening
    ? 0
    : lStrength > 0.25
      ? 0.04
      : heroInLight
        ? 0.36
        : Number(Math.max(0.18, 0.92 - adaptRatio * 0.68).toFixed(2));
  const baseDarkOpacity = heroInLight
    ? 0.89
    : Math.max(0.56, 0.95 - adaptRatio * 0.36 - restorationProgress * 0.05);
  const veilFillOpacity = mysticalAwakening
    ? 0.12
    : Number(Math.max(0.08, baseDarkOpacity * (1 - lStrength * 0.9)).toFixed(2));

  return (
    <svg
      viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
      preserveAspectRatio="none"
      className="w-full h-full pointer-events-none"
    >
      <defs>
        <pattern id="ng-noise-tile" width="22" height="22" patternUnits="userSpaceOnUse">
          <image href={snowTileUrl} width="22" height="22" preserveAspectRatio="none" />
        </pattern>

        <radialGradient id="ng-phosphene-indigo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.45" />
          <stop offset="42%" stopColor="#6366f1" stopOpacity="0.22" />
          <stop offset="70%" stopColor="#2dd4bf" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#312e81" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="ng-phosphene-ring" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0f172a" stopOpacity="0" />
          <stop offset="48%" stopColor="#2dd4bf" stopOpacity="0.28" />
          <stop offset="68%" stopColor="#a5b4fc" stopOpacity="0.34" />
          <stop offset="86%" stopColor="#38bdf8" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>

        <pattern id="ng-phosphene-pattern-a" width="44" height="44" patternUnits="userSpaceOnUse">
          <circle cx="16" cy="18" r="14" fill="url(#ng-phosphene-indigo)" />
          <circle cx="34" cy="34" r="11" fill="url(#ng-phosphene-ring)" />
        </pattern>

        <pattern id="ng-phosphene-pattern-b" width="52" height="52" patternUnits="userSpaceOnUse">
          <circle cx="28" cy="18" r="16" fill="url(#ng-phosphene-ring)" />
          <circle cx="14" cy="40" r="13" fill="url(#ng-phosphene-indigo)" />
        </pattern>

        <radialGradient id="ng-cutout-black" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" />
          <stop offset="68%" stopColor="#262626" />
          <stop offset="100%" stopColor="#6a6a6a" />
        </radialGradient>

        <radialGradient id="ng-warm-amber" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={mysticalAwakening ? '#a5f3fc' : '#fde68a'} stopOpacity={mysticalAwakening ? '0.46' : '0.34'} />
          <stop offset="55%" stopColor={mysticalAwakening ? '#2dd4bf' : '#f59e0b'} stopOpacity={mysticalAwakening ? '0.24' : '0.14'} />
          <stop offset="100%" stopColor={mysticalAwakening ? '#6366f1' : '#f59e0b'} stopOpacity="0" />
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
          <rect x="0" y="0" width="100" height={GARDEN_WORLD_H} fill={adaptRatio > 0.5 ? '#c2c2cc' : '#ececf2'} />
          {moonlightPointsStr && (
            <polygon
              points={moonlightPointsStr}
              fill={adaptRatio >= 1 ? '#222230' : adaptRatio > 0 ? '#50505c' : '#80808c'}
            />
          )}
          {/* Always-on close-proximity clear halo around Hero so feet & nearby objects are readable in pitch dark */}
          <circle
            data-testid="ninja-close-proximity-halo"
            cx={heroPos.x}
            cy={heroPos.y * GARDEN_SCREENS}
            r={16 + adaptRatio * 14}
            fill="url(#ng-close-proximity-halo)"
          />
          {adaptRatio > 0.15 && (
            <circle
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
              r={24 + adaptRatio * 22}
              fill="url(#ng-night-vision-halo)"
            />
          )}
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
                : 'fill-opacity 900ms ease-out'
          }}
        />

        <g data-testid="ninja-phosphene-layer" opacity={phospheneOpacity}>
          <rect
            x="0"
            y="0"
            width="100"
            height={GARDEN_WORLD_H}
            fill="url(#ng-phosphene-pattern-a)"
          />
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
