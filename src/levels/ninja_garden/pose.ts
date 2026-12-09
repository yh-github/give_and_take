import type { HidingSpotSpec } from './data.ts';

export type NinjaPeekState = 'ducked' | 'hidden' | 'peeking' | 'exposed_light';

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
}

/**
 * Computes sprite variant, peek offset, opacity, and eye-slit anchor for a hiding ninja spot.
 */
export function resolveNinjaVisualPose(
  spot: HidingSpotSpec,
  peekState: NinjaPeekState,
  peekProgress: number,
  isRevealing: boolean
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
      eyeTopPct: 40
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
      eyeTopPct: 40
    };
  }

  if (peekState === 'ducked' || peekState === 'hidden') {
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0,
      imgFilter: 'none',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: 0,
      spriteSize: '9.4cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  const slideOut = 0.35 + 0.65 * peekProgress;

  if (spot.method === 'edge_peek') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_edge_peek.png',
      bodyOpacity: 0.96,
      imgFilter: 'brightness(0.68) contrast(1.06)',
      rotationDeg: 0,
      scaleX: dirX,
      slideXPct: dirX * (20 * slideOut),
      slideYPct: 0,
      spriteSize: '10.2cqw',
      eyeLeftPct: 76,
      eyeTopPct: 33
    };
  }

  if (spot.method === 'top_peek' || spot.method === 'pond_reed') {
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.96,
      imgFilter: spot.method === 'pond_reed' ? 'brightness(0.55) saturate(0.8)' : 'brightness(0.65) contrast(1.06)',
      rotationDeg: 0,
      slideXPct: 0,
      slideYPct: -26 * slideOut,
      spriteSize: spot.method === 'top_peek' ? '9.2cqw' : '8.4cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  if (spot.method === 'canopy_perch') {
    const dirX = spot.peekSide === 'left' ? -1 : 1;
    return {
      spriteSrc: './sprites/ninja_edge_peek.png',
      bodyOpacity: 0.92,
      imgFilter: 'brightness(0.46) contrast(1.08)',
      rotationDeg: dirX * 14,
      scaleX: dirX,
      slideXPct: dirX * (12 * slideOut),
      slideYPct: 6 * slideOut,
      spriteSize: '8.6cqw',
      eyeLeftPct: 76,
      eyeTopPct: 33
    };
  }

  if (spot.method === 'buffalo_herd') {
    const rot = spot.peekSide === 'left' ? -28 : 28;
    return {
      spriteSrc: './sprites/ninja_peek_over.png',
      bodyOpacity: 0.92,
      imgFilter: 'brightness(0.48) contrast(1.1)',
      rotationDeg: rot,
      slideXPct: spot.peekSide === 'left' ? -10 * slideOut : 10 * slideOut,
      slideYPct: -14 * slideOut,
      spriteSize: '8.4cqw',
      eyeLeftPct: 49.9,
      eyeTopPct: 61.2
    };
  }

  if (spot.method === 'statue_mimic') {
    return {
      spriteSrc: './sprites/ninja_statue_mimic.png',
      bodyOpacity: 0.96,
      imgFilter: 'brightness(0.76) contrast(1.06)',
      rotationDeg: Math.round((peekProgress - 0.5) * 3),
      slideXPct: 0,
      slideYPct: 0,
      spriteSize: '11.0cqw',
      eyeLeftPct: 50,
      eyeTopPct: 34
    };
  }

  return {
    spriteSrc: './sprites/ninja_revealed.png',
    bodyOpacity: 0.84,
    imgFilter: 'brightness(0.16) contrast(1.4) drop-shadow(0 2px 6px rgba(2,6,23,0.9))',
    rotationDeg: -6,
    slideXPct: 0,
    slideYPct: -4 * slideOut,
    spriteSize: '9.4cqw',
    eyeLeftPct: 62,
    eyeTopPct: 40
  };
}
