import type { HidingSpotSpec } from './data.ts';
import type { ReflectionLightTint } from './logic.ts';

export type NinjaPeekState = 'ducked' | 'hidden' | 'peeking' | 'exposed_light';
export type EyePerspectiveProfile = 'front' | 'three_quarter' | 'side_single';

export interface NinjaPoseLightContext {
  inMoonlight?: boolean;
  isDarkAdapted?: boolean;
  nearHero?: boolean;
  lightningActive?: boolean;
  reflectionLit?: boolean;
  reflectionTint?: ReflectionLightTint | null;
}

export interface NinjaVisualPose {
  spriteSrc: string;
  bodyOpacity: number;
  imgFilter: string;
  rotationDeg: number;
  scaleX?: number;
  slideXPct: number;
  slideYPct: number;
  spriteSize: string;
  eyeLeftPct: number;
  eyeTopPct: number;
  eyeAngleDeg: number;
  eyeWidthCqw: number;
  eyeProfile: EyePerspectiveProfile;
}

function buildCoverShadowFilter(ctx?: NinjaPoseLightContext, baseScale = 1): string {
  if (ctx?.lightningActive) {
    return 'brightness(0.96) saturate(0.85) contrast(1.06)';
  }
  const warmRim =
    ctx?.reflectionLit && ctx.reflectionTint === 'amber'
      ? ' drop-shadow(0 0 3px rgba(251,191,36,0.34))'
      : ctx?.reflectionLit && (ctx.reflectionTint === 'sweep' || ctx.reflectionTint === 'moon')
        ? ' drop-shadow(0 0 3px rgba(186,230,253,0.32))'
        : '';

  if (ctx?.isDarkAdapted || ctx?.nearHero) {
    const b = (0.48 * baseScale).toFixed(2);
    return `brightness(${b}) saturate(0.46) contrast(1.08)${warmRim}`;
  }
  if (ctx?.inMoonlight) {
    const b = (0.39 * baseScale).toFixed(2);
    return `brightness(${b}) saturate(0.40) contrast(1.04)${warmRim}`;
  }
  const b = (0.26 * baseScale).toFixed(2);
  return `brightness(${b}) saturate(0.30) contrast(0.96)${warmRim}`;
}

function buildGroundShadowFilter(ctx?: NinjaPoseLightContext): string {
  if (ctx?.lightningActive) {
    return 'brightness(0.68) saturate(0.55) contrast(1.15) drop-shadow(0 2px 6px rgba(2,6,23,0.9))';
  }
  const warmRim =
    ctx?.reflectionLit && ctx.reflectionTint === 'amber'
      ? ' drop-shadow(0 0 3px rgba(251,191,36,0.28))'
      : '';

  if (ctx?.isDarkAdapted || ctx?.nearHero) {
    return `brightness(0.15) saturate(0.30) contrast(1.22) drop-shadow(0 2px 5px rgba(2,6,23,0.85))${warmRim}`;
  }
  // Exact dark shadow-matched crouch silhouette (cannot be bypassed by monitor brightness)
  return `brightness(0.06) saturate(0.22) contrast(1.28) drop-shadow(0 1px 4px rgba(2,6,23,0.92))${warmRim}`;
}

/**
 * Computes sprite variant, peek offset, shadow/light interaction filter, and pixel-aligned eye-slit anchor.
 */
export function resolveNinjaVisualPose(
  spot: HidingSpotSpec,
  peekState: NinjaPeekState,
  peekProgress: number,
  isRevealing: boolean,
  lightCtx?: NinjaPoseLightContext,
  ninjaIndex = 0
): NinjaVisualPose {
  if (isRevealing) {
    return {
      spriteSrc: './sprites/ninja_revealed.png',
      bodyOpacity: 1,
      imgFilter: 'drop-shadow(0 0 12px rgba(251,191,36,0.7))',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -8,
      spriteSize: '10.6cqw',
      eyeLeftPct: 62,
      eyeTopPct: 40,
      eyeAngleDeg: 0,
      eyeWidthCqw: 2.6,
      eyeProfile: 'three_quarter'
    };
  }

  if (peekState === 'exposed_light') {
    return {
      spriteSrc: './sprites/ninja_revealed.png',
      bodyOpacity: 1,
      imgFilter: 'brightness(1.08) drop-shadow(0 0 10px rgba(251,191,36,0.8))',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -4,
      spriteSize: '10.2cqw',
      eyeLeftPct: 62,
      eyeTopPct: 40,
      eyeAngleDeg: 0,
      eyeWidthCqw: 2.6,
      eyeProfile: 'three_quarter'
    };
  }

  if (peekState === 'ducked' || peekState === 'hidden') {
    const isShadowSpot = spot.kind === 'shadow';
    return {
      spriteSrc: isShadowSpot ? './sprites/ninja_crouch_shadow.png' : './sprites/ninja_peek_over.png',
      bodyOpacity: 0,
      imgFilter: 'none',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: 0,
      spriteSize: '9.4cqw',
      eyeLeftPct: isShadowSpot ? 62.7 : 49.9,
      eyeTopPct: isShadowSpot ? 37.3 : 58.5,
      eyeAngleDeg: isShadowSpot ? -2 : 0,
      eyeWidthCqw: isShadowSpot ? 2.1 : 3.0,
      eyeProfile: isShadowSpot ? 'three_quarter' : 'front'
    };
  }

  const slideOut = 0.35 + 0.65 * peekProgress;
  // Subtle organic breathing/head-tilt micro-motion while peeking
  const microTilt = Math.round((peekProgress - 0.5) * 3.5);
  const scaleVar = 0.96 + (ninjaIndex % 3) * 0.03;

  if (spot.method === 'edge_peek') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_edge_peek.png',
      bodyOpacity: 0.96,
      imgFilter: buildCoverShadowFilter(lightCtx, 1.0),
      rotationDeg: dirX * microTilt,
      scaleX: dirX,
      slideXPct: dirX * (20 * slideOut),
      slideYPct: 0,
      spriteSize: `${(10.2 * scaleVar).toFixed(2)}cqw`,
      eyeLeftPct: 75.9,
      eyeTopPct: 37.2,
      eyeAngleDeg: -8,
      eyeWidthCqw: 2.15,
      eyeProfile: 'three_quarter'
    };
  }

  if (spot.method === 'top_peek') {
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.96,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.98),
      rotationDeg: microTilt,
      slideXPct: 0,
      slideYPct: -24 * slideOut,
      spriteSize: `${(9.0 * scaleVar).toFixed(2)}cqw`,
      eyeLeftPct: 49.9,
      eyeTopPct: 58.5,
      eyeAngleDeg: 0,
      eyeWidthCqw: 2.85,
      eyeProfile: 'front'
    };
  }

  if (spot.method === 'pond_reed') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_crouch_shadow.png',
      bodyOpacity: 0.94,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.88),
      rotationDeg: dirX * microTilt,
      scaleX: dirX,
      slideXPct: dirX * (6 * slideOut),
      slideYPct: -10 * slideOut,
      spriteSize: `${(8.6 * scaleVar).toFixed(2)}cqw`,
      eyeLeftPct: 62.7,
      eyeTopPct: 37.3,
      eyeAngleDeg: -2,
      eyeWidthCqw: 2.05,
      eyeProfile: 'three_quarter'
    };
  }

  if (spot.method === 'canopy_perch') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_canopy_perch.png',
      bodyOpacity: 0.94,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.82),
      rotationDeg: dirX * (8 + microTilt),
      scaleX: dirX,
      slideXPct: dirX * (10 * slideOut),
      slideYPct: 4 * slideOut,
      spriteSize: `${(8.8 * scaleVar).toFixed(2)}cqw`,
      eyeLeftPct: 65.0,
      eyeTopPct: 37.5,
      eyeAngleDeg: -2,
      eyeWidthCqw: 2.1,
      eyeProfile: 'three_quarter'
    };
  }

  if (spot.method === 'buffalo_herd') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_crouch_shadow.png',
      bodyOpacity: 0.94,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.85),
      rotationDeg: dirX * microTilt,
      scaleX: dirX,
      slideXPct: dirX * (8 * slideOut),
      slideYPct: -6 * slideOut,
      spriteSize: `${(8.6 * scaleVar).toFixed(2)}cqw`,
      eyeLeftPct: 62.7,
      eyeTopPct: 37.3,
      eyeAngleDeg: -2,
      eyeWidthCqw: 2.0,
      eyeProfile: 'three_quarter'
    };
  }

  if (spot.method === 'statue_mimic') {
    const mimicBrightness = lightCtx?.lightningActive
      ? 'brightness(1.0) saturate(0.95)'
      : lightCtx?.isDarkAdapted || lightCtx?.nearHero || lightCtx?.inMoonlight
        ? 'brightness(0.76) saturate(0.84) contrast(1.06)'
        : 'brightness(0.56) saturate(0.72) contrast(1.05)';
    return {
      spriteSrc: './sprites/ninja_statue_mimic.png',
      bodyOpacity: 0.97,
      imgFilter: mimicBrightness,
      rotationDeg: Math.round((peekProgress - 0.5) * 3),
      slideXPct: 0,
      slideYPct: 0,
      spriteSize: '11.0cqw',
      eyeLeftPct: 49.8,
      eyeTopPct: 31.9,
      eyeAngleDeg: 0,
      eyeWidthCqw: 2.25,
      eyeProfile: 'front'
    };
  }

  // Ground shadow stealth ninja: crouched dark silhouette blending into cast shadow pools
  const dirX = spot.peekSide === 'left' ? -1 : 1;
  return {
    spriteSrc: './sprites/ninja_crouch_shadow.png',
    bodyOpacity: lightCtx?.isDarkAdapted || lightCtx?.lightningActive ? 0.92 : 0.84,
    imgFilter: buildGroundShadowFilter(lightCtx),
    rotationDeg: dirX * (microTilt - 2),
    scaleX: dirX,
    slideXPct: 0,
    slideYPct: -3 * slideOut,
    spriteSize: `${(8.8 * scaleVar).toFixed(2)}cqw`,
    eyeLeftPct: 62.7,
    eyeTopPct: 37.3,
    eyeAngleDeg: -2,
    eyeWidthCqw: 2.05,
    eyeProfile: 'three_quarter'
  };
}
