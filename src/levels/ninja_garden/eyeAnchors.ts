export interface EyeSocketNorm {
  /** Normalized horizontal center (0..1 of native PNG width). */
  cx: number;
  /** Normalized vertical center (0..1 of native PNG height). */
  cy: number;
  /** Eye half-width relative to native PNG width. */
  rx: number;
  /** Eye half-height relative to native PNG height. */
  ry: number;
  /** Optional per-eye rotation in degrees in unflipped PNG space. */
  tiltDeg?: number;
  depth?: 'near' | 'far' | 'center';
}

export interface ProjectedEyeSocket {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tiltDeg: number;
  depth: 'near' | 'far' | 'center';
}

export interface SpriteEyeAnchorSpec {
  spriteFile: string;
  nativeWidth: number;
  nativeHeight: number;
  eyes: readonly EyeSocketNorm[];
  enabled?: boolean;
}

export interface ContainRectPct {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

/**
 * Pixel-measured eye sockets for Ninja Garden sprites in native PNG coordinates.
 */
export const EYE_ANCHORS: Readonly<Record<string, SpriteEyeAnchorSpec>> = {
  'ninja_edge_peek.png': {
    spriteFile: 'ninja_edge_peek.png',
    nativeWidth: 394,
    nativeHeight: 435,
    eyes: [
      { cx: 0.6776, cy: 0.3803, rx: 0.088, ry: 0.032, tiltDeg: -3, depth: 'near' },
      { cx: 0.8817, cy: 0.3067, rx: 0.06, ry: 0.028, tiltDeg: -42, depth: 'far' }
    ]
  },
  'ninja_peek_over.png': {
    spriteFile: 'ninja_peek_over.png',
    nativeWidth: 512,
    nativeHeight: 512,
    eyes: [
      { cx: 0.3704, cy: 0.5762, rx: 0.092, ry: 0.044, tiltDeg: 6, depth: 'center' },
      { cx: 0.6279, cy: 0.5763, rx: 0.092, ry: 0.044, tiltDeg: -6, depth: 'center' }
    ]
  },
  'ninja_crouch_shadow.png': {
    spriteFile: 'ninja_crouch_shadow.png',
    nativeWidth: 325,
    nativeHeight: 480,
    eyes: [
      { cx: 0.5648, cy: 0.3766, rx: 0.112, ry: 0.036, tiltDeg: 18, depth: 'near' },
      { cx: 0.8362, cy: 0.3842, rx: 0.074, ry: 0.03, tiltDeg: -24, depth: 'far' }
    ]
  },
  'ninja_canopy_perch.png': {
    spriteFile: 'ninja_canopy_perch.png',
    nativeWidth: 406,
    nativeHeight: 480,
    eyes: [
      { cx: 0.5745, cy: 0.3757, rx: 0.092, ry: 0.036, tiltDeg: 18, depth: 'near' },
      { cx: 0.8018, cy: 0.3876, rx: 0.064, ry: 0.03, tiltDeg: -24, depth: 'far' }
    ]
  },
  'ninja_statue_mimic.png': {
    spriteFile: 'ninja_statue_mimic.png',
    nativeWidth: 333,
    nativeHeight: 458,
    eyes: [
      { cx: 0.3655, cy: 0.3136, rx: 0.098, ry: 0.038, tiltDeg: 13, depth: 'center' },
      { cx: 0.6319, cy: 0.3143, rx: 0.098, ry: 0.038, tiltDeg: -12, depth: 'center' }
    ]
  },
  'ninja_revealed.png': {
    spriteFile: 'ninja_revealed.png',
    nativeWidth: 371,
    nativeHeight: 468,
    eyes: [
      { cx: 0.6587, cy: 0.3756, rx: 0.056, ry: 0.034, tiltDeg: 0, depth: 'near' },
      { cx: 0.8631, cy: 0.3796, rx: 0.042, ry: 0.03, tiltDeg: 0, depth: 'far' }
    ]
  },
  'owl_perch.png': {
    spriteFile: 'owl_perch.png',
    nativeWidth: 180,
    nativeHeight: 257,
    eyes: [
      { cx: 0.6961, cy: 0.1826, rx: 0.064, ry: 0.031, tiltDeg: 20, depth: 'near' },
      { cx: 0.8852, cy: 0.1839, rx: 0.034, ry: 0.038, tiltDeg: -12, depth: 'far' }
    ]
  },
  'frog_idle.png': {
    spriteFile: 'frog_idle.png',
    nativeWidth: 231,
    nativeHeight: 184,
    eyes: [
      { cx: 0.6656, cy: 0.1624, rx: 0.064, ry: 0.072, tiltDeg: -5, depth: 'near' }
    ]
  },
  'water_buffalo.png': {
    spriteFile: 'water_buffalo.png',
    nativeWidth: 417,
    nativeHeight: 313,
    eyes: [
      { cx: 0.7052, cy: 0.3976, rx: 0.032, ry: 0.013, tiltDeg: 14, depth: 'near' }
    ]
  }
};

/**
 * Strips any path prefix (e.g. './sprites/') and query/hash to yield the bare sprite filename.
 */
export function extractSpriteFileName(srcOrFile: string): string {
  const clean = srcOrFile.split(/[?#]/)[0];
  const lastSlash = clean.lastIndexOf('/');
  return lastSlash >= 0 ? clean.slice(lastSlash + 1) : clean;
}

export function getSpriteEyeAnchor(srcOrFile: string): SpriteEyeAnchorSpec | null {
  const fileName = extractSpriteFileName(srcOrFile);
  return EYE_ANCHORS[fileName] || null;
}

/**
 * Computes the rendered image rectangle in container percentages matching CSS
 * `object-fit: contain; object-position: center`.
 */
export function projectContainRect(
  nativeW: number,
  nativeH: number,
  boxW: number,
  boxH: number
): ContainRectPct {
  if (nativeW <= 0 || nativeH <= 0 || boxW <= 0 || boxH <= 0) {
    return { leftPct: 0, topPct: 0, widthPct: 100, heightPct: 100 };
  }
  const nativeAspect = nativeW / nativeH;
  const boxAspect = boxW / boxH;

  let renderW: number;
  let renderH: number;
  if (nativeAspect > boxAspect) {
    renderW = boxW;
    renderH = boxW / nativeAspect;
  } else {
    renderH = boxH;
    renderW = boxH * nativeAspect;
  }

  const offX = (boxW - renderW) / 2;
  const offY = (boxH - renderH) / 2;

  return {
    leftPct: (offX / boxW) * 100,
    topPct: (offY / boxH) * 100,
    widthPct: (renderW / boxW) * 100,
    heightPct: (renderH / boxH) * 100
  };
}

/**
 * Projects normalized eye sockets into native PNG SVG space (`0..nativeWidth × 0..nativeHeight`),
 * mirroring horizontally in SVG coordinates when `flipX` is true so callers never rely on CSS `scaleX(-1)`.
 */
export function resolveProjectedEyes(
  spec: SpriteEyeAnchorSpec,
  flipX = false
): ProjectedEyeSocket[] {
  return spec.eyes.map((eye) => {
    const rawCx = eye.cx * spec.nativeWidth;
    const cx = flipX ? spec.nativeWidth - rawCx : rawCx;
    const cy = eye.cy * spec.nativeHeight;
    const rx = eye.rx * spec.nativeWidth;
    const ry = eye.ry * spec.nativeHeight;
    const baseTilt = eye.tiltDeg ?? 0;
    const tiltDeg = flipX ? (baseTilt === 0 ? 0 : -baseTilt) : baseTilt;
    return {
      cx,
      cy,
      rx,
      ry,
      tiltDeg,
      depth: eye.depth ?? 'center'
    };
  });
}

/**
 * Computes a unit look direction vector from `from` toward `to` in aspect-corrected world coordinates.
 */
export function computeWorldLookDir(
  from: { x: number; y: number },
  to: { x: number; y: number },
  yScale: number
): { dx: number; dy: number } {
  const dx = to.x - from.x;
  const dy = (to.y - from.y) * yScale;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) {
    return { dx: 0, dy: 0 };
  }
  return { dx: dx / dist, dy: dy / dist };
}
