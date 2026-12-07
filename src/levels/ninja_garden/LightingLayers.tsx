import React from 'react';
import type { Point2D } from '../../types/index.ts';
import { GARDEN_PROPS, GARDEN_SCREENS, LOW_COVER_PROPS } from './data.ts';
import { SWEEP_RADIUS, type BrazierLightPolygon } from './logic.ts';

export const GARDEN_WORLD_H = Math.round(GARDEN_SCREENS * 100);

/**
 * Plane 1: Ground-Plane Cast Raycast Shadows + Prop Contact Anchors (`zIndex: 12`, below all props & characters).
 * Uses `GARDEN_WORLD_H` (`214`) so cast shadow polygons align 1:1 with `y * GARDEN_SCREENS`.
 */
export const GroundShadowLayer = React.memo(function GroundShadowLayer({
  moonlightPointsStr,
  brazierPolygons,
  sweepPointsStr,
  heroPos,
  lightningActive
}: {
  moonlightPointsStr: string;
  brazierPolygons: readonly BrazierLightPolygon[];
  sweepPointsStr: string;
  heroPos: Point2D;
  lightningActive: boolean;
}) {
  return (
    <div
      data-testid="ninja-ground-shadows-layer"
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 12 }}
    >
      <svg viewBox={`0 0 100 ${GARDEN_WORLD_H}`} preserveAspectRatio="none" className="w-full h-full pointer-events-none">
        <defs>
          <filter id="ng-penumbra-blur" x="-8%" y="-8%" width="116%" height="116%">
            <feGaussianBlur stdDeviation="0.48" />
          </filter>
          <radialGradient id="ng-ground-brazier-cut" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" />
            <stop offset="72%" stopColor="#262626" />
            <stop offset="100%" stopColor="#999999" />
          </radialGradient>
          {brazierPolygons.map(poly => (
            <clipPath key={`gclip-${poly.id}`} id={`ng-g-brazier-clip-${poly.id}`}>
              <polygon points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} />
            </clipPath>
          ))}
          <mask id="ng-ground-shadow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height={GARDEN_WORLD_H}>
            <g filter="url(#ng-penumbra-blur)">
              <rect x="0" y="0" width="100" height={GARDEN_WORLD_H} fill="#ffffff" />
              {moonlightPointsStr && (
                <polygon points={moonlightPointsStr} fill={lightningActive ? '#000000' : '#141414'} />
              )}
              {sweepPointsStr && (
                <clipPath id="ng-g-sweep-clip">
                  <polygon points={sweepPointsStr} />
                </clipPath>
              )}
              {sweepPointsStr && (
                <circle
                  cx={heroPos.x}
                  cy={heroPos.y * GARDEN_SCREENS}
                  r={SWEEP_RADIUS}
                  fill="#000000"
                  clipPath="url(#ng-g-sweep-clip)"
                />
              )}
              {brazierPolygons.map(poly => (
                <circle
                  key={`gmask-${poly.id}`}
                  cx={poly.x}
                  cy={poly.y * GARDEN_SCREENS}
                  r={poly.radius}
                  fill="url(#ng-ground-brazier-cut)"
                  clipPath={`url(#ng-g-brazier-clip-${poly.id})`}
                />
              ))}
            </g>
          </mask>
        </defs>

        <rect
          x="0"
          y="0"
          width="100"
          height={GARDEN_WORLD_H}
          fill="#040814"
          fillOpacity={lightningActive ? 0.12 : 0.78}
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
 * Plane 2: Atmospheric Eigengrau (#121318), Noisy Dazzle, Phosphene/CEV Waves, Scotopic Clarity & Tōrō Cones.
 */
export const AtmosphericVeilSvg = React.memo(function AtmosphericVeilSvg({
  adaptRatio,
  restorationProgress,
  heroInLight,
  heroPos,
  lightningActive,
  moonlightPointsStr,
  sweepPointsStr,
  brazierPolygons
}: {
  adaptRatio: number;
  restorationProgress: number;
  heroInLight: boolean;
  heroPos: Point2D;
  lightningActive: boolean;
  moonlightPointsStr: string;
  sweepPointsStr: string;
  brazierPolygons: readonly BrazierLightPolygon[];
}) {
  return (
    <svg
      viewBox={`0 0 100 ${GARDEN_WORLD_H}`}
      preserveAspectRatio="none"
      className="w-full h-full pointer-events-none"
    >
      <defs>
        <filter id="ng-nocturnal-noise" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" result="turb" />
          <feColorMatrix
            type="matrix"
            in="turb"
            values="0 0 0 0 0.24   0 0 0 0 0.28   0 0 0 0 0.44   0 0 0 0.72 0"
          />
        </filter>

        <filter id="ng-phosphene-blur" x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="0.55" />
        </filter>

        <pattern id="ng-phosphene-cev" width="32" height="32" patternUnits="userSpaceOnUse">
          <circle cx="11" cy="11" r="7.5" fill="none" stroke="#818cf8" strokeWidth="0.95" opacity="0.62" />
          <circle cx="11" cy="11" r="4.2" fill="none" stroke="#a5b4fc" strokeWidth="0.65" opacity="0.46" />
          <circle cx="24" cy="23" r="6.5" fill="none" stroke="#2dd4bf" strokeWidth="0.85" opacity="0.52" />
          <path d="M2 27 Q16 17 30 27" fill="none" stroke="#94a3b8" strokeWidth="0.7" opacity="0.44" />
        </pattern>

        <radialGradient id="ng-cutout-black" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" />
          <stop offset="68%" stopColor="#262626" />
          <stop offset="100%" stopColor="#6a6a6a" />
        </radialGradient>

        <radialGradient id="ng-warm-amber" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="ng-sweep-beam" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.46" />
          <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="ng-night-vision-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0a0a0e" />
          <stop offset="55%" stopColor="#282830" />
          <stop offset="100%" stopColor="#888890" stopOpacity="0" />
        </radialGradient>

        {brazierPolygons.map(poly => (
          <clipPath key={`clip-${poly.id}`} id={`ng-brazier-clip-${poly.id}`}>
            <polygon points={poly.points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')} />
          </clipPath>
        ))}

        {sweepPointsStr && (
          <clipPath id="ng-sweep-clip">
            <polygon points={sweepPointsStr} />
          </clipPath>
        )}

        <mask id="ng-shadow-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height={GARDEN_WORLD_H}>
          <rect x="0" y="0" width="100" height={GARDEN_WORLD_H} fill={adaptRatio > 0.5 ? '#c2c2cc' : '#ececf2'} />
          {moonlightPointsStr && (
            <polygon
              points={moonlightPointsStr}
              fill={adaptRatio >= 1 ? '#222230' : adaptRatio > 0 ? '#50505c' : '#80808c'}
              style={{ transition: 'fill 900ms ease-out' }}
            />
          )}
          {adaptRatio > 0.15 && (
            <circle
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
              r={24 + adaptRatio * 22}
              fill="url(#ng-night-vision-halo)"
            />
          )}
          {sweepPointsStr && (
            <circle
              cx={heroPos.x}
              cy={heroPos.y * GARDEN_SCREENS}
              r={SWEEP_RADIUS}
              fill="url(#ng-cutout-black)"
              clipPath="url(#ng-sweep-clip)"
            />
          )}
          {brazierPolygons.map(poly => (
            <circle
              key={`mask-circle-${poly.id}`}
              cx={poly.x}
              cy={poly.y * GARDEN_SCREENS}
              r={poly.radius}
              fill="url(#ng-cutout-black)"
              clipPath={`url(#ng-brazier-clip-${poly.id})`}
            />
          ))}
        </mask>
      </defs>

      <rect
        x="0"
        y="0"
        width="100"
        height={GARDEN_WORLD_H}
        fill="#121318"
        fillOpacity={
          lightningActive
            ? 0.08
            : heroInLight
              ? 0.89
              : Number(Math.max(0.56, 0.95 - adaptRatio * 0.36 - restorationProgress * 0.05).toFixed(2))
        }
        style={{ transition: lightningActive ? 'fill-opacity 60ms linear' : 'fill-opacity 900ms ease-out' }}
        mask="url(#ng-shadow-mask)"
      />

      <rect
        data-testid="ninja-phosphene-layer"
        className="animate-garden-phosphene"
        x="0"
        y="0"
        width="100"
        height={GARDEN_WORLD_H}
        fill="url(#ng-phosphene-cev)"
        filter="url(#ng-phosphene-blur)"
        fillOpacity={
          lightningActive
            ? 0.03
            : heroInLight
              ? 0.1
              : Number(Math.max(0.06, (1 - adaptRatio) * 0.88).toFixed(2))
        }
        mask="url(#ng-shadow-mask)"
      />

      <rect
        x="0"
        y="0"
        width="100"
        height={GARDEN_WORLD_H}
        filter="url(#ng-nocturnal-noise)"
        opacity={
          lightningActive
            ? 0.04
            : heroInLight
              ? 0.34
              : Number(Math.max(0.18, 0.94 - adaptRatio * 0.7).toFixed(2))
        }
        mask="url(#ng-shadow-mask)"
      />

      {adaptRatio >= 1 && (
        <circle
          cx={heroPos.x}
          cy={heroPos.y * GARDEN_SCREENS}
          r={28}
          fill="none"
          stroke="#7dd3fc"
          strokeWidth="0.28"
          strokeDasharray="1.8 1.6"
          opacity="0.32"
        />
      )}

      {sweepPointsStr && (
        <circle
          cx={heroPos.x}
          cy={heroPos.y * GARDEN_SCREENS}
          r={SWEEP_RADIUS}
          fill="url(#ng-sweep-beam)"
          clipPath="url(#ng-sweep-clip)"
        />
      )}

      {brazierPolygons.map(poly => (
        <circle
          key={`warm-cone-${poly.id}`}
          cx={poly.x}
          cy={poly.y * GARDEN_SCREENS}
          r={poly.radius}
          fill="url(#ng-warm-amber)"
          clipPath={`url(#ng-brazier-clip-${poly.id})`}
        />
      ))}
    </svg>
  );
});
