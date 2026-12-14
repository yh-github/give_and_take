import type { ReactNode } from 'react';
import type { ReflectionLightTint } from './logic.ts';
import {
  getSpriteEyeAnchor,
  projectContainRect,
  resolveProjectedEyes,
  type ProjectedEyeSocket,
  type SpriteEyeAnchorSpec
} from './eyeAnchors.ts';

export type EyeStyleId = 'glint' | 'googly';

export const NINJA_EYE_STYLE_STORAGE_KEY = 'give_and_take_ninja_eye_style';

export function readSavedNinjaEyeStyle(): EyeStyleId {
  try {
    if (typeof localStorage === 'undefined') return 'glint';
    return localStorage.getItem(NINJA_EYE_STYLE_STORAGE_KEY) === 'googly' ? 'googly' : 'glint';
  } catch {
    return 'glint';
  }
}

export function writeSavedNinjaEyeStyle(style: EyeStyleId): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(NINJA_EYE_STYLE_STORAGE_KEY, style);
  } catch {
    // Ignore storage errors (private mode / sandboxed environments)
  }
}

export function toggleNinjaEyeStyle(current: EyeStyleId): EyeStyleId {
  return current === 'glint' ? 'googly' : 'glint';
}

export interface EyeVisibilityState {
  glintStrength: number;
  bodyOpacity: number;
  isLit: boolean;
  isBlinking: boolean;
  isMoving?: boolean;
  tint: ReflectionLightTint | null;
  lookDir?: { dx: number; dy: number };
  phaseMs?: number;
}

export interface EyeStyleRenderArgs {
  eyes: readonly ProjectedEyeSocket[];
  spec: SpriteEyeAnchorSpec;
  state: EyeVisibilityState;
  flipX: boolean;
}

export type EyeStyleRenderer = (args: EyeStyleRenderArgs) => ReactNode;

export interface GooglyEyeGeom {
  cx: number;
  cy: number;
  scleraR: number;
  pupilCx: number;
  pupilCy: number;
  pupilR: number;
  shineCx: number;
  shineCy: number;
  shineR: number;
}

/**
 * Computes clamped cartoon googly-eye radii and world-space pupil tracking offsets
 * so neighboring eyeballs never collide and gaze stays upright under `flipX`.
 */
export function computeGooglyEyeLayout(
  eyes: readonly ProjectedEyeSocket[],
  lookDir?: { dx: number; dy: number },
  phaseMs = 0
): GooglyEyeGeom[] {
  if (eyes.length === 0) return [];

  const radii = eyes.map((e) => Math.max(e.rx, e.ry) * 1.45);
  if (eyes.length >= 2) {
    for (let i = 0; i < eyes.length; i++) {
      for (let j = i + 1; j < eyes.length; j++) {
        const dist = Math.hypot(eyes[j].cx - eyes[i].cx, eyes[j].cy - eyes[i].cy);
        const maxPairSum = dist * 0.92;
        const curSum = radii[i] + radii[j];
        if (curSum > maxPairSum && curSum > 1e-6) {
          const factor = maxPairSum / curSum;
          radii[i] *= factor;
          radii[j] *= factor;
        }
      }
    }
  }

  const rawDx = lookDir?.dx ?? 0;
  const rawDy = lookDir?.dy ?? 0;
  const mag = Math.hypot(rawDx, rawDy);
  const nx = mag > 1e-4 ? rawDx / Math.max(1, mag) : 0;
  const ny = mag > 1e-4 ? rawDy / Math.max(1, mag) : 0;

  return eyes.map((eye, idx) => {
    const scleraR = Math.max(2, radii[idx]);
    const wobbleAngle = (phaseMs / 240) + idx * 1.7;
    const wobbleX = Math.cos(wobbleAngle) * 0.12;
    const wobbleY = Math.sin(wobbleAngle * 1.3) * 0.12;
    let gx = nx * 0.85 + wobbleX;
    let gy = ny * 0.85 + wobbleY;
    const gMag = Math.hypot(gx, gy);
    if (gMag > 1) {
      gx /= gMag;
      gy /= gMag;
    }
    const maxOffset = scleraR * 0.36;
    const pupilR = scleraR * 0.46;
    const pupilCx = eye.cx + gx * maxOffset;
    const pupilCy = eye.cy + gy * maxOffset;
    const shineR = Math.max(1, pupilR * 0.32);
    const shineCx = pupilCx - pupilR * 0.34;
    const shineCy = pupilCy - pupilR * 0.34;

    return {
      cx: eye.cx,
      cy: eye.cy,
      scleraR,
      pupilCx,
      pupilCy,
      pupilR,
      shineCx,
      shineCy,
      shineR
    };
  });
}

function resolveGlintPalette(tint: ReflectionLightTint | null) {
  if (tint === 'amber') {
    return {
      core: '#fef9c3',
      midAura: 'rgba(251, 191, 36, 0.56)',
      outerHalo: 'rgba(251, 191, 36, 0.22)'
    };
  }
  if (tint === 'moon' || tint === 'lightning') {
    return {
      core: '#f0f9ff',
      midAura: 'rgba(125, 211, 252, 0.56)',
      outerHalo: 'rgba(186, 230, 253, 0.22)'
    };
  }
  return {
    core: '#ffffff',
    midAura: 'rgba(125, 211, 252, 0.52)',
    outerHalo: 'rgba(186, 230, 253, 0.20)'
  };
}

/**
 * Default nocturnal eye-glare renderer using layered lightweight SVG primitives
 * (no per-entity `<feGaussianBlur>` filters for mobile Safari/Chrome performance).
 */
export const GlintEyeRenderer: EyeStyleRenderer = ({ eyes, state }) => {
  if (state.glintStrength <= 0.02 || eyes.length === 0) return null;

  const palette = resolveGlintPalette(state.tint);

  return (
    <g opacity={state.glintStrength}>
      {eyes.map((eye, idx) => {
        const isRoundEye = eye.ry >= eye.rx * 0.85;
        const slitRx = eye.rx * 0.92;
        const slitRy = isRoundEye ? eye.ry * 0.65 : Math.max(2.5, eye.ry * 0.88);
        const catchR = Math.max(1.4, Math.min(slitRx, slitRy) * 0.28);
        const catchCx = slitRx * 0.16;
        const catchCy = -slitRy * 0.18;

        return (
          <g key={idx} transform={`translate(${eye.cx.toFixed(2)} ${eye.cy.toFixed(2)}) rotate(${eye.tiltDeg.toFixed(2)})`}>
            <ellipse
              cx={0}
              cy={0}
              rx={(slitRx * 1.65).toFixed(2)}
              ry={(slitRy * 1.95).toFixed(2)}
              fill={palette.outerHalo}
            />
            <ellipse
              cx={0}
              cy={0}
              rx={(slitRx * 1.28).toFixed(2)}
              ry={(slitRy * 1.42).toFixed(2)}
              fill={palette.midAura}
            />
            <path
              d={`M ${(-slitRx).toFixed(2)} 0 Q 0 ${(-slitRy).toFixed(2)} ${slitRx.toFixed(2)} 0 Q 0 ${slitRy.toFixed(2)} ${(-slitRx).toFixed(2)} 0 Z`}
              fill={palette.core}
            />
            <circle
              cx={catchCx.toFixed(2)}
              cy={catchCy.toFixed(2)}
              r={catchR.toFixed(2)}
              fill="#ffffff"
            />
          </g>
        );
      })}
    </g>
  );
};

/**
 * Cartoonish googly-eye renderer honoring the same stealth visibility contract in darkness
 * while staying readable on directly illuminated sprites and small phone viewports.
 */
export const GooglyEyeRenderer: EyeStyleRenderer = ({ eyes, state }) => {
  const effectiveOpacity = state.isLit
    ? Math.max(state.glintStrength, state.bodyOpacity > 0.05 ? 0.96 : 0)
    : state.glintStrength;

  if (effectiveOpacity <= 0.02 || eyes.length === 0) return null;

  const layout = computeGooglyEyeLayout(eyes, state.lookDir, state.phaseMs ?? 0);
  const rimHalo = state.tint === 'amber'
    ? 'rgba(251, 191, 36, 0.34)'
    : 'rgba(186, 230, 253, 0.30)';

  return (
    <g opacity={effectiveOpacity}>
      {layout.map((g, idx) => (
        <g key={idx}>
          {!state.isLit && (
            <circle
              cx={g.cx.toFixed(2)}
              cy={g.cy.toFixed(2)}
              r={(g.scleraR * 1.24).toFixed(2)}
              fill={rimHalo}
            />
          )}
          <circle
            cx={g.cx.toFixed(2)}
            cy={g.cy.toFixed(2)}
            r={g.scleraR.toFixed(2)}
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth={Math.max(2, g.scleraR * 0.14).toFixed(2)}
          />
          <circle
            cx={g.pupilCx.toFixed(2)}
            cy={g.pupilCy.toFixed(2)}
            r={g.pupilR.toFixed(2)}
            fill="#090d16"
          />
          <circle
            cx={g.shineCx.toFixed(2)}
            cy={g.shineCy.toFixed(2)}
            r={g.shineR.toFixed(2)}
            fill="#ffffff"
          />
        </g>
      ))}
    </g>
  );
};

export const EYE_STYLE_RENDERERS: Readonly<Record<EyeStyleId, EyeStyleRenderer>> = {
  glint: GlintEyeRenderer,
  googly: GooglyEyeRenderer
};

export function resolveEyeStyleRenderer(
  eyeStyle: EyeStyleId,
  customRenderers?: Partial<Record<string, EyeStyleRenderer>>
): EyeStyleRenderer {
  if (customRenderers && customRenderers[eyeStyle]) {
    return customRenderers[eyeStyle]!;
  }
  return EYE_STYLE_RENDERERS[eyeStyle] || EYE_STYLE_RENDERERS.glint;
}

export interface SpriteEyeOverlayProps {
  spriteFile: string;
  boxWidthCqw: number;
  boxHeightCqw: number;
  flipX?: boolean;
  eyeStyle?: EyeStyleId;
  state: EyeVisibilityState;
  debugOverlay?: boolean;
  customRenderers?: Partial<Record<string, EyeStyleRenderer>>;
}

/**
 * Projects anchored PNG eye sockets onto an `object-contain` container box and delegates
 * rendering to the active eye-style renderer without CSS `scaleX(-1)` distortion.
 */
export function SpriteEyeOverlay({
  spriteFile,
  boxWidthCqw,
  boxHeightCqw,
  flipX = false,
  eyeStyle = 'glint',
  state,
  debugOverlay = false,
  customRenderers
}: SpriteEyeOverlayProps) {
  const spec = getSpriteEyeAnchor(spriteFile);
  if (!spec || spec.enabled === false) return null;

  const rect = projectContainRect(spec.nativeWidth, spec.nativeHeight, boxWidthCqw, boxHeightCqw);
  const projectedEyes = resolveProjectedEyes(spec, flipX);
  const renderer = resolveEyeStyleRenderer(eyeStyle, customRenderers);
  const renderedContent = renderer({ eyes: projectedEyes, spec, state, flipX });

  if (!renderedContent && !debugOverlay) return null;

  return (
    <svg
      data-testid="sprite-eye-overlay"
      data-sprite-file={spec.spriteFile}
      data-eye-style={eyeStyle}
      data-flip-x={flipX ? 'true' : 'false'}
      viewBox={`0 0 ${spec.nativeWidth} ${spec.nativeHeight}`}
      preserveAspectRatio="none"
      className="absolute pointer-events-none overflow-visible"
      style={{
        left: `${rect.leftPct.toFixed(4)}%`,
        top: `${rect.topPct.toFixed(4)}%`,
        width: `${rect.widthPct.toFixed(4)}%`,
        height: `${rect.heightPct.toFixed(4)}%`
      }}
      aria-hidden="true"
    >
      {renderedContent}
      {debugOverlay && (
        <g data-testid="eye-debug-crosshairs">
          <rect
            x={0.5}
            y={0.5}
            width={spec.nativeWidth - 1}
            height={spec.nativeHeight - 1}
            fill="none"
            stroke="#22d3ee"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            opacity={0.7}
          />
          {projectedEyes.map((eye, idx) => (
            <g key={`dbg-${idx}`} transform={`translate(${eye.cx.toFixed(2)} ${eye.cy.toFixed(2)}) rotate(${eye.tiltDeg.toFixed(2)})`}>
              <ellipse
                cx={0}
                cy={0}
                rx={eye.rx.toFixed(2)}
                ry={eye.ry.toFixed(2)}
                fill="none"
                stroke="#f472b6"
                strokeWidth={1.5}
              />
              <line x1={-eye.rx * 1.4} y1={0} x2={eye.rx * 1.4} y2={0} stroke="#22d3ee" strokeWidth={1.2} />
              <line x1={0} y1={-eye.ry * 1.6} x2={0} y2={eye.ry * 1.6} stroke="#22d3ee" strokeWidth={1.2} />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
