import type { HidingSpotSpec } from './data.ts';
import type { ReflectionLightTint } from './logic.ts';

export type NinjaPeekState = 'ducked' | 'hidden' | 'peeking' | 'exposed_light';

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
  spriteFile: string;
  bodyOpacity: number;
  imgFilter: string;
  rotationDeg: number;
  scaleX?: number;
  slideXPct: number;
  slideYPct: number;
  spriteSizeCqw: number;
  spriteSize: string;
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

function getHiddenCoverTransform(spot: HidingSpotSpec): {
  slideXPct: number;
  slideYPct: number;
  scaleX: number;
  spriteFile: string;
} {
  const dirX = spot.peekSide === 'left' ? -1 : 1;
  if (spot.method === 'top_peek') {
    return { slideXPct: 0, slideYPct: 34, scaleX: 1, spriteFile: 'ninja_crouch_shadow.png' };
  }
  if (spot.method === 'edge_peek') {
    return { slideXPct: -dirX * 34, slideYPct: 0, scaleX: dirX, spriteFile: 'ninja_crouch_shadow.png' };
  }
  if (spot.method === 'pond_reed') {
    return { slideXPct: 0, slideYPct: 28, scaleX: dirX, spriteFile: 'ninja_crouch_shadow.png' };
  }
  if (spot.method === 'canopy_perch') {
    return { slideXPct: -dirX * 16, slideYPct: -24, scaleX: dirX, spriteFile: 'ninja_canopy_perch.png' };
  }
  if (spot.method === 'buffalo_herd') {
    return { slideXPct: -dirX * 14, slideYPct: 22, scaleX: dirX, spriteFile: 'ninja_crouch_shadow.png' };
  }
  return { slideXPct: 0, slideYPct: 14, scaleX: dirX, spriteFile: 'ninja_crouch_shadow.png' };
}

/**
 * Computes sprite variant, peek offset, shadow/light interaction filter, and container sizing.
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
      spriteFile: 'ninja_revealed.png',
      bodyOpacity: 1,
      imgFilter: 'drop-shadow(0 0 12px rgba(251,191,36,0.7))',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -8,
      spriteSizeCqw: 10.6,
      spriteSize: '10.6cqw'
    };
  }

  if (peekState === 'exposed_light') {
    return {
      spriteSrc: './sprites/ninja_revealed.png',
      spriteFile: 'ninja_revealed.png',
      bodyOpacity: 1,
      imgFilter: 'brightness(1.08) drop-shadow(0 0 10px rgba(251,191,36,0.8))',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -4,
      spriteSizeCqw: 10.2,
      spriteSize: '10.2cqw'
    };
  }

  const scaleVar = 0.96 + (ninjaIndex % 3) * 0.03;

  if (peekState === 'ducked' || peekState === 'hidden') {
    const hiddenPose = getHiddenCoverTransform(spot);
    const hiddenBaseSize =
      spot.method === 'top_peek' || spot.method === 'edge_peek'
        ? 9.8
        : spot.method === 'canopy_perch' || spot.method === 'ground_shadow'
          ? 8.8
          : 8.6;
    const spriteSizeCqw = Number((hiddenBaseSize * scaleVar).toFixed(2));
    return {
      spriteSrc: `./sprites/${hiddenPose.spriteFile}`,
      spriteFile: hiddenPose.spriteFile,
      bodyOpacity: 0,
      imgFilter: spot.kind === 'shadow' ? buildGroundShadowFilter(lightCtx) : buildCoverShadowFilter(lightCtx, 0.95),
      rotationDeg: 0,
      scaleX: hiddenPose.scaleX,
      slideXPct: hiddenPose.slideXPct,
      slideYPct: hiddenPose.slideYPct,
      spriteSizeCqw,
      spriteSize: `${spriteSizeCqw.toFixed(2)}cqw`
    };
  }

  const t = Math.max(0, Math.min(1, peekProgress));
  // Subtle organic breathing/head-tilt micro-motion while peeking
  const microTilt = Math.round((t - 0.5) * 3.5);

  if (spot.method === 'edge_peek') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    const spriteSizeCqw = Number((9.8 * scaleVar).toFixed(2));
    return {
      spriteSrc: './sprites/ninja_crouch_shadow.png',
      spriteFile: 'ninja_crouch_shadow.png',
      bodyOpacity: 0.96,
      imgFilter: buildCoverShadowFilter(lightCtx, 1.0),
      rotationDeg: dirX * microTilt,
      scaleX: dirX,
      slideXPct: Number((dirX * (-28 + 34 * t)).toFixed(2)),
      slideYPct: 0,
      spriteSizeCqw,
      spriteSize: `${spriteSizeCqw.toFixed(2)}cqw`
    };
  }

  if (spot.method === 'top_peek') {
    const spriteSizeCqw = Number((9.8 * scaleVar).toFixed(2));
    return {
      spriteSrc: './sprites/ninja_crouch_shadow.png',
      spriteFile: 'ninja_crouch_shadow.png',
      bodyOpacity: 0.96,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.98),
      rotationDeg: microTilt,
      slideXPct: 0,
      slideYPct: Number((26 - 36 * t).toFixed(2)),
      spriteSizeCqw,
      spriteSize: `${spriteSizeCqw.toFixed(2)}cqw`
    };
  }

  if (spot.method === 'pond_reed') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    const spriteSizeCqw = Number((8.6 * scaleVar).toFixed(2));
    return {
      spriteSrc: './sprites/ninja_crouch_shadow.png',
      spriteFile: 'ninja_crouch_shadow.png',
      bodyOpacity: 0.94,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.88),
      rotationDeg: dirX * microTilt,
      scaleX: dirX,
      slideXPct: Number((dirX * (6 * t)).toFixed(2)),
      slideYPct: Number((22 - 32 * t).toFixed(2)),
      spriteSizeCqw,
      spriteSize: `${spriteSizeCqw.toFixed(2)}cqw`
    };
  }

  if (spot.method === 'canopy_perch') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    const spriteSizeCqw = Number((8.8 * scaleVar).toFixed(2));
    return {
      spriteSrc: './sprites/ninja_canopy_perch.png',
      spriteFile: 'ninja_canopy_perch.png',
      bodyOpacity: 0.94,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.82),
      rotationDeg: dirX * (8 + microTilt),
      scaleX: dirX,
      slideXPct: Number((dirX * (-12 + 22 * t)).toFixed(2)),
      slideYPct: Number((-18 + 22 * t).toFixed(2)),
      spriteSizeCqw,
      spriteSize: `${spriteSizeCqw.toFixed(2)}cqw`
    };
  }

  if (spot.method === 'buffalo_herd') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    const spriteSizeCqw = Number((8.6 * scaleVar).toFixed(2));
    return {
      spriteSrc: './sprites/ninja_crouch_shadow.png',
      spriteFile: 'ninja_crouch_shadow.png',
      bodyOpacity: 0.94,
      imgFilter: buildCoverShadowFilter(lightCtx, 0.85),
      rotationDeg: dirX * microTilt,
      scaleX: dirX,
      slideXPct: Number((dirX * (-10 + 18 * t)).toFixed(2)),
      slideYPct: Number((16 - 22 * t).toFixed(2)),
      spriteSizeCqw,
      spriteSize: `${spriteSizeCqw.toFixed(2)}cqw`
    };
  }

  // Ground shadow stealth ninja: crouched dark silhouette blending into cast shadow pools
  const dirX = spot.peekSide === 'left' ? -1 : 1;
  const spriteSizeCqw = Number((8.8 * scaleVar).toFixed(2));
  return {
    spriteSrc: './sprites/ninja_crouch_shadow.png',
    spriteFile: 'ninja_crouch_shadow.png',
    bodyOpacity: lightCtx?.isDarkAdapted || lightCtx?.lightningActive ? 0.92 : 0.84,
    imgFilter: buildGroundShadowFilter(lightCtx),
    rotationDeg: dirX * (microTilt - 2),
    scaleX: dirX,
    slideXPct: 0,
    slideYPct: Number((10 - 13 * t).toFixed(2)),
    spriteSizeCqw,
    spriteSize: `${spriteSizeCqw.toFixed(2)}cqw`
  };
}
