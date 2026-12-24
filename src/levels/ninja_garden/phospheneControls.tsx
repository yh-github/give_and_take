import React, { useEffect, useState } from 'react';

export type PhospheneShape = 'orbs' | 'rings' | 'blobs' | 'streaks' | 'mixed';
export type PhospheneBlendMode = 'normal' | 'screen' | 'lighter';

export interface PhospheneSettings {
  /** Multiplier applied to each shape's peak alpha inside the tile (default 1 = original faint look). */
  intensity: number;
  /** Layer opacity when dazzled (0/4 adaptation) in darkness. */
  maxOpacity: number;
  /** Layer opacity when fully dark-adapted (4/4 adaptation). */
  minOpacity: number;
  /** Layer opacity when standing inside a lit lantern. */
  lightOpacity: number;
  blendMode: PhospheneBlendMode;
  shape: PhospheneShape;
  /** Number of phosphene shapes drawn per repeating tile. */
  count: number;
  /** Multiplier on individual shape radii inside the tile. */
  sizeScale: number;
  /** Repeating tile size in CSS pixels. */
  tileSize: number;
  /** Gradient falloff softness (0.1 = crisp, 1.0 = ultra-soft cloud). */
  softness: number;
  /** Widens size distribution from uniform (0) to tiny motes + large clouds (1). */
  sizeVariety: number;
  /** Fraction of shapes forced to render as hollow rings (0 = none, 1 = all rings). */
  ringRatio: number;
  /** Size multiplier applied specifically to rings relative to orbs. */
  ringSizeScale: number;
  /** Deterministic layout seed for shape positions/rotations. */
  seed: number;
  colors: [string, string, string, string];
  /** Drift speed in CSS px/sec (0 = static). */
  driftSpeed: number;
  /** Drift direction in degrees (0 = right, 90 = down). */
  driftAngleDeg: number;
  /** Number of independent counter-drifting parallax layers (1–3). */
  layers: number;
  /** Angular spread (degrees) separating extra drift layers from `driftAngleDeg`. */
  directionSpreadDeg: number;
  /** Opacity breathing oscillation amount (0 = static, up to 0.8). */
  pulseAmount: number;
  /** Full breathing cycle length in seconds. */
  pulseSpeedSec: number;
}

export const PHOSPHENE_STORAGE_KEY = 'give_and_take_ninja_phosphenes_v1';

export const LEGACY_PHOSPHENE_SETTINGS: PhospheneSettings = {
  intensity: 1,
  maxOpacity: 0.78,
  minOpacity: 0.14,
  lightOpacity: 0.22,
  blendMode: 'normal',
  shape: 'orbs',
  count: 4,
  sizeScale: 1,
  tileSize: 256,
  softness: 0.55,
  sizeVariety: 0,
  ringRatio: 0,
  ringSizeScale: 0.6,
  seed: 1,
  colors: ['#6366f1', '#2dd4bf', '#4f46e5', '#818cf8'],
  driftSpeed: 0,
  driftAngleDeg: 35,
  layers: 1,
  directionSpreadDeg: 125,
  pulseAmount: 0,
  pulseSpeedSec: 5
};

export const DEFAULT_PHOSPHENE_SETTINGS: PhospheneSettings = {
  intensity: 3.45,
  maxOpacity: 0.68,
  minOpacity: 0.14,
  lightOpacity: 0.32,
  blendMode: 'normal',
  shape: 'orbs',
  count: 20,
  sizeScale: 1.15,
  tileSize: 384,
  softness: 0.5,
  sizeVariety: 0.85,
  ringRatio: 0.15,
  ringSizeScale: 0.45,
  seed: 1,
  colors: ['#6366f1', '#2dd4bf', '#4f46e5', '#818cf8'],
  driftSpeed: 31,
  driftAngleDeg: 65,
  layers: 3,
  directionSpreadDeg: 135,
  pulseAmount: 0,
  pulseSpeedSec: 1.5
};

const USER_PICK_BASE: Partial<PhospheneSettings> = {
  ...DEFAULT_PHOSPHENE_SETTINGS
};

export interface PhosphenePreset {
  id: string;
  label: string;
  settings: Partial<PhospheneSettings>;
}

export const PHOSPHENE_PRESETS: readonly PhosphenePreset[] = [
  {
    id: 'default',
    label: 'Default',
    settings: { ...DEFAULT_PHOSPHENE_SETTINGS }
  },
  {
    id: 'legacy',
    label: 'Old Static',
    settings: { ...LEGACY_PHOSPHENE_SETTINGS }
  },
  {
    id: 'orbs_rings',
    label: 'Orbs + Rings',
    settings: {
      ...USER_PICK_BASE,
      count: 18,
      sizeVariety: 0.75,
      ringRatio: 0.3,
      ringSizeScale: 0.5,
      layers: 1
    }
  },
  {
    id: 'swirl',
    label: 'Swirl (3L)',
    settings: {
      ...USER_PICK_BASE,
      count: 18,
      sizeVariety: 0.75,
      ringRatio: 0,
      layers: 3,
      directionSpreadDeg: 130
    }
  },
  {
    id: 'distraction',
    label: 'Distraction',
    settings: {
      ...USER_PICK_BASE,
      count: 20,
      sizeVariety: 0.85,
      ringRatio: 0.25,
      ringSizeScale: 0.45,
      layers: 3,
      directionSpreadDeg: 135
    }
  },
  {
    id: 'pronounced',
    label: 'Vivid Mix',
    settings: {
      intensity: 2.6,
      maxOpacity: 0.92,
      minOpacity: 0.36,
      lightOpacity: 0.28,
      blendMode: 'screen',
      shape: 'mixed',
      count: 12,
      sizeScale: 1.25,
      tileSize: 320,
      softness: 0.5,
      sizeVariety: 0.7,
      ringRatio: 0.25,
      ringSizeScale: 0.55,
      driftSpeed: 18,
      driftAngleDeg: 45,
      layers: 2,
      directionSpreadDeg: 125,
      pulseAmount: 0.24,
      pulseSpeedSec: 4.5
    }
  }
];

export const PHOSPHENE_PALETTES: readonly { id: string; label: string; colors: [string, string, string, string] }[] = [
  { id: 'indigo_teal', label: 'Indigo / Teal', colors: ['#6366f1', '#2dd4bf', '#4f46e5', '#818cf8'] },
  { id: 'eigengrau', label: 'Eigengrau', colors: ['#a78bfa', '#38bdf8', '#6d28d9', '#22d3ee'] },
  { id: 'warm_ember', label: 'Ember', colors: ['#f59e0b', '#fb7185', '#b45309', '#c084fc'] },
  { id: 'biolum', label: 'Biolum', colors: ['#34d399', '#22d3ee', '#0ea5e9', '#a3e635'] },
  { id: 'aurora', label: 'Aurora', colors: ['#e879f9', '#fbbf24', '#22d3ee', '#818cf8'] }
];

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

const VALID_SHAPES: readonly PhospheneShape[] = ['orbs', 'rings', 'blobs', 'streaks', 'mixed'];
const VALID_BLENDS: readonly PhospheneBlendMode[] = ['normal', 'screen', 'lighter'];

export function normalizePhospheneSettings(raw: Partial<PhospheneSettings> | null | undefined): PhospheneSettings {
  const d = DEFAULT_PHOSPHENE_SETTINGS;
  if (!raw || typeof raw !== 'object') return { ...d, colors: [...d.colors] as [string, string, string, string] };
  const rawColors = Array.isArray(raw.colors) ? raw.colors : [];
  const colors: [string, string, string, string] = [
    isHexColor(rawColors[0]) ? rawColors[0] : d.colors[0],
    isHexColor(rawColors[1]) ? rawColors[1] : d.colors[1],
    isHexColor(rawColors[2]) ? rawColors[2] : d.colors[2],
    isHexColor(rawColors[3]) ? rawColors[3] : d.colors[3]
  ];
  return {
    intensity: clampNum(raw.intensity, 0.2, 4, d.intensity),
    maxOpacity: clampNum(raw.maxOpacity, 0, 1, d.maxOpacity),
    minOpacity: clampNum(raw.minOpacity, 0, 1, d.minOpacity),
    lightOpacity: clampNum(raw.lightOpacity, 0, 1, d.lightOpacity),
    blendMode: VALID_BLENDS.includes(raw.blendMode as PhospheneBlendMode)
      ? (raw.blendMode as PhospheneBlendMode)
      : d.blendMode,
    shape: VALID_SHAPES.includes(raw.shape as PhospheneShape) ? (raw.shape as PhospheneShape) : d.shape,
    count: Math.round(clampNum(raw.count, 1, 32, d.count)),
    sizeScale: clampNum(raw.sizeScale, 0.4, 2.5, d.sizeScale),
    tileSize: Math.round(clampNum(raw.tileSize, 128, 512, d.tileSize)),
    softness: clampNum(raw.softness, 0.1, 1, d.softness),
    sizeVariety: clampNum(raw.sizeVariety, 0, 1, d.sizeVariety),
    ringRatio: clampNum(raw.ringRatio, 0, 1, d.ringRatio),
    ringSizeScale: clampNum(raw.ringSizeScale, 0.25, 1.5, d.ringSizeScale),
    seed: Math.round(clampNum(raw.seed, 1, 99, d.seed)),
    colors,
    driftSpeed: Math.round(clampNum(raw.driftSpeed, 0, 40, d.driftSpeed)),
    driftAngleDeg: Math.round(clampNum(raw.driftAngleDeg, 0, 360, d.driftAngleDeg)),
    layers: Math.round(clampNum(raw.layers, 1, 3, d.layers)),
    directionSpreadDeg: Math.round(clampNum(raw.directionSpreadDeg, 0, 180, d.directionSpreadDeg)),
    pulseAmount: clampNum(raw.pulseAmount, 0, 0.8, d.pulseAmount),
    pulseSpeedSec: clampNum(raw.pulseSpeedSec, 1.5, 12, d.pulseSpeedSec)
  };
}

export function isDefaultPhospheneSettings(s: PhospheneSettings): boolean {
  const d = DEFAULT_PHOSPHENE_SETTINGS;
  return (
    s.intensity === d.intensity &&
    s.maxOpacity === d.maxOpacity &&
    s.minOpacity === d.minOpacity &&
    s.lightOpacity === d.lightOpacity &&
    s.blendMode === d.blendMode &&
    s.shape === d.shape &&
    s.count === d.count &&
    s.sizeScale === d.sizeScale &&
    s.tileSize === d.tileSize &&
    s.softness === d.softness &&
    s.sizeVariety === d.sizeVariety &&
    s.ringRatio === d.ringRatio &&
    s.ringSizeScale === d.ringSizeScale &&
    s.seed === d.seed &&
    s.driftSpeed === d.driftSpeed &&
    s.driftAngleDeg === d.driftAngleDeg &&
    s.layers === d.layers &&
    s.directionSpreadDeg === d.directionSpreadDeg &&
    s.pulseAmount === d.pulseAmount &&
    s.pulseSpeedSec === d.pulseSpeedSec &&
    s.colors.every((c, i) => c.toLowerCase() === d.colors[i].toLowerCase())
  );
}

const listeners = new Set<(next: PhospheneSettings) => void>();
let cachedSettings: PhospheneSettings | null = null;

export function readSavedPhospheneSettings(): PhospheneSettings {
  if (cachedSettings) return cachedSettings;
  try {
    if (typeof localStorage === 'undefined') {
      cachedSettings = normalizePhospheneSettings(null);
      return cachedSettings;
    }
    const raw = localStorage.getItem(PHOSPHENE_STORAGE_KEY);
    cachedSettings = raw ? normalizePhospheneSettings(JSON.parse(raw)) : normalizePhospheneSettings(null);
    return cachedSettings;
  } catch {
    cachedSettings = normalizePhospheneSettings(null);
    return cachedSettings;
  }
}

export function writeSavedPhospheneSettings(next: PhospheneSettings): void {
  const normalized = normalizePhospheneSettings(next);
  cachedSettings = normalized;
  try {
    if (typeof localStorage !== 'undefined') {
      if (isDefaultPhospheneSettings(normalized)) {
        localStorage.removeItem(PHOSPHENE_STORAGE_KEY);
      } else {
        localStorage.setItem(PHOSPHENE_STORAGE_KEY, JSON.stringify(normalized));
      }
    }
  } catch {
    // Ignore storage errors (private mode / sandboxed environments)
  }
  for (const fn of listeners) fn(normalized);
}

export function resetPhospheneSettings(): void {
  writeSavedPhospheneSettings(DEFAULT_PHOSPHENE_SETTINGS);
}

export function subscribePhospheneSettings(listener: (next: PhospheneSettings) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePhospheneSettings(): [PhospheneSettings, (next: PhospheneSettings) => void] {
  const [settings, setSettings] = useState<PhospheneSettings>(() => readSavedPhospheneSettings());
  useEffect(() => subscribePhospheneSettings(setSettings), []);
  return [settings, writeSavedPhospheneSettings];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbaStr(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PhospheneGlyph {
  cx: number;
  cy: number;
  r: number;
  peakAlpha: number;
  midAlpha: number;
  color: string;
  rotation: number;
  aspect: number;
  kind: Exclude<PhospheneShape, 'mixed'>;
}

const DEFAULT_ORBS: readonly [number, number, number, number, number, number][] = [
  [56, 64, 54, 0.16, 0.06, 0],
  [188, 108, 62, 0.12, 0.05, 1],
  [116, 204, 58, 0.14, 0.05, 2],
  [224, 218, 44, 0.13, 0.04, 3]
];

function buildGlyphs(settings: PhospheneSettings, tileSize: number): PhospheneGlyph[] {
  const { shape, count, sizeScale, intensity, seed, colors, sizeVariety, ringRatio, ringSizeScale } = settings;
  const kindFor = (idx: number, rand: () => number): Exclude<PhospheneShape, 'mixed'> => {
    if (ringRatio > 0 && rand() < ringRatio) return 'rings';
    if (shape !== 'mixed') return shape;
    const pick = idx < 3 ? idx : Math.floor(rand() * 4);
    return pick === 0 ? 'orbs' : pick === 1 ? 'rings' : pick === 2 ? 'blobs' : 'streaks';
  };

  if (count === 4 && seed === 1 && shape === 'orbs' && sizeVariety === 0 && ringRatio === 0) {
    return DEFAULT_ORBS.map(([x, y, r, a0, a1, cIdx]) => ({
      cx: (x / 256) * tileSize,
      cy: (y / 256) * tileSize,
      r: (r / 256) * tileSize * sizeScale,
      peakAlpha: Math.min(1, a0 * intensity),
      midAlpha: Math.min(1, a1 * intensity),
      color: colors[cIdx],
      rotation: 0,
      aspect: 1,
      kind: 'orbs'
    }));
  }

  const rand = mulberry32(seed * 7919 + count * 101);
  const out: PhospheneGlyph[] = [];
  for (let i = 0; i < count; i++) {
    const usePresetPos = i < DEFAULT_ORBS.length && seed === 1;
    const base = DEFAULT_ORBS[i % DEFAULT_ORBS.length];
    const cx = usePresetPos ? (base[0] / 256) * tileSize : rand() * tileSize;
    const cy = usePresetPos ? (base[1] / 256) * tileSize : rand() * tileSize;
    const baseR = usePresetPos ? base[2] : 32 + rand() * 34;
    const kind = kindFor(i, rand);
    // Power-curved size variety creates many small distracting motes alongside occasional broad clouds.
    const rawVar = rand();
    const varietyFactor =
      sizeVariety > 0
        ? (1 - sizeVariety) + sizeVariety * (0.3 + Math.pow(rawVar, 1.5) * 1.45)
        : 1;
    const ringFactor = kind === 'rings' && shape !== 'rings' ? ringSizeScale : 1;
    const peakBase = usePresetPos ? base[3] : 0.11 + rand() * 0.07;
    const midBase = usePresetPos ? base[4] : peakBase * 0.38;
    out.push({
      cx,
      cy,
      r: (baseR / 256) * tileSize * sizeScale * varietyFactor * ringFactor,
      peakAlpha: Math.min(1, peakBase * intensity),
      midAlpha: Math.min(1, midBase * intensity),
      color: colors[i % colors.length],
      rotation: rand() * Math.PI * 2,
      aspect: 1.45 + rand() * 0.9,
      kind
    });
  }
  return out;
}

const tileCache = new Map<string, string>();
const MAX_TILE_CACHE = 24;

function drawGlyph(ctx: CanvasRenderingContext2D, g: PhospheneGlyph, gx: number, gy: number, softness: number): void {
  const innerStop = Math.max(0.05, Math.min(0.85, 1 - softness * 0.85));
  if (g.kind === 'orbs') {
    const grad = ctx.createRadialGradient(gx, gy, g.r * 0.08, gx, gy, g.r);
    grad.addColorStop(0, rgbaStr(g.color, g.peakAlpha));
    grad.addColorStop(Math.max(0.15, Math.min(0.92, softness)), rgbaStr(g.color, g.midAlpha));
    grad.addColorStop(1, rgbaStr(g.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, g.r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (g.kind === 'rings') {
    const bandHalf = Math.max(0.08, 0.08 + softness * 0.24);
    const ringMid = 0.62;
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, g.r);
    grad.addColorStop(0, rgbaStr(g.color, g.midAlpha * 0.15));
    grad.addColorStop(Math.max(0.05, ringMid - bandHalf), rgbaStr(g.color, 0));
    grad.addColorStop(ringMid, rgbaStr(g.color, g.peakAlpha));
    grad.addColorStop(Math.min(0.98, ringMid + bandHalf * 0.9), rgbaStr(g.color, g.midAlpha * 0.6));
    grad.addColorStop(1, rgbaStr(g.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, g.r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (g.kind === 'blobs') {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(g.rotation);
    ctx.scale(g.aspect, 1 / Math.sqrt(g.aspect));
    const grad = ctx.createRadialGradient(0, 0, g.r * 0.05, 0, 0, g.r);
    grad.addColorStop(0, rgbaStr(g.color, g.peakAlpha));
    grad.addColorStop(Math.max(0.15, Math.min(0.9, softness)), rgbaStr(g.color, g.midAlpha));
    grad.addColorStop(1, rgbaStr(g.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, g.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // streaks: curved luminous arc ribbon
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(g.rotation);
  const strokeW = Math.max(2, g.r * (0.14 + softness * 0.24));
  const span = 1.15 + (1 - innerStop) * 0.7;
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgbaStr(g.color, g.midAlpha * 0.75);
  ctx.lineWidth = strokeW * 1.9;
  ctx.beginPath();
  ctx.arc(0, 0, g.r * 0.72, -span * 0.5, span * 0.5);
  ctx.stroke();
  ctx.strokeStyle = rgbaStr(g.color, g.peakAlpha);
  ctx.lineWidth = strokeW;
  ctx.beginPath();
  ctx.arc(0, 0, g.r * 0.72, -span * 0.42, span * 0.42);
  ctx.stroke();
  ctx.restore();
}

export function getPhospheneTileUrl(
  settings: PhospheneSettings,
  layerIndex = 0,
  layerCount = 1
): string {
  const key = [
    settings.intensity.toFixed(2),
    settings.shape,
    settings.count,
    settings.sizeScale.toFixed(2),
    settings.tileSize,
    settings.softness.toFixed(2),
    settings.sizeVariety.toFixed(2),
    settings.ringRatio.toFixed(2),
    settings.ringSizeScale.toFixed(2),
    settings.seed,
    settings.colors.join(','),
    layerIndex,
    layerCount
  ].join('|');

  const hit = tileCache.get(key);
  if (hit) return hit;

  const size = Math.max(128, Math.min(512, Math.round(settings.tileSize)));
  const allGlyphs = buildGlyphs(settings, size);
  const glyphs =
    layerCount > 1
      ? allGlyphs.filter((_, idx) => idx % layerCount === layerIndex)
      : allGlyphs;
  let url = '';

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        for (const g of glyphs) {
          const bound = g.r * (g.kind === 'blobs' ? g.aspect : 1.3);
          for (const ox of [-size, 0, size]) {
            for (const oy of [-size, 0, size]) {
              const gx = g.cx + ox;
              const gy = g.cy + oy;
              if (gx + bound < 0 || gx - bound > size || gy + bound < 0 || gy - bound > size) continue;
              drawGlyph(ctx, g, gx, gy, settings.softness);
            }
          }
        }
        url = canvas.toDataURL('image/png');
      }
    } catch {
      url = '';
    }
  }

  if (!url) {
    // SSR / Node fallback SVG tile
    const defs = glyphs
      .map(
        (g, i) =>
          `<radialGradient id="p${i}"><stop offset="0%" stop-color="${g.color}" stop-opacity="${g.peakAlpha.toFixed(3)}"/><stop offset="100%" stop-color="${g.color}" stop-opacity="0"/></radialGradient>`
      )
      .join('');
    const shapes = glyphs
      .map((g, i) => {
        if (g.kind === 'rings') {
          return `<circle cx="${g.cx.toFixed(1)}" cy="${g.cy.toFixed(1)}" r="${(g.r * 0.62).toFixed(1)}" fill="none" stroke="${g.color}" stroke-opacity="${g.peakAlpha.toFixed(3)}" stroke-width="${Math.max(2, g.r * 0.22).toFixed(1)}"/>`;
        }
        return `<circle cx="${g.cx.toFixed(1)}" cy="${g.cy.toFixed(1)}" r="${g.r.toFixed(1)}" fill="url(#p${i})"/>`;
      })
      .join('');
    url =
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs>${defs}</defs>${shapes}</svg>`);
  }

  if (tileCache.size >= MAX_TILE_CACHE) {
    const oldest = tileCache.keys().next().value;
    if (oldest !== undefined) tileCache.delete(oldest);
  }
  tileCache.set(key, url);
  return url;
}

/**
 * Computes a seamless periodic drift offset in multiples of `tileSize` along the nearest of 16 directions,
 * so CSS `translate3d` loops infinitely without a seam jump.
 */
export function computePhospheneDrift(
  settings: PhospheneSettings,
  angleOverrideDeg?: number,
  speedMultiplier = 1
): {
  dx: number;
  dy: number;
  durationSec: number;
} | null {
  const speed = settings.driftSpeed * speedMultiplier;
  if (speed <= 0) return null;
  const angleDeg = angleOverrideDeg ?? settings.driftAngleDeg;
  const rad = (angleDeg * Math.PI) / 180;
  let kx = Math.round(Math.cos(rad) * 2);
  let ky = Math.round(Math.sin(rad) * 2);
  if (kx === 0 && ky === 0) kx = 1;
  // Reduce (2,0), (0,2), (2,2) to shortest equivalent tile period
  const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
  const g = gcd(kx, ky);
  kx /= g;
  ky /= g;
  const dx = kx * settings.tileSize;
  const dy = ky * settings.tileSize;
  const dist = Math.hypot(dx, dy);
  const durationSec = Math.max(1.8, dist / Math.max(1, speed));
  return { dx, dy, durationSec };
}

export interface PhospheneLayerSpec {
  index: number;
  angleDeg: number;
  speedMult: number;
  pulseDelaySec: number;
}

export function getPhospheneLayerSpecs(settings: PhospheneSettings): PhospheneLayerSpec[] {
  const count = Math.max(1, Math.min(3, Math.round(settings.layers)));
  const spread = settings.directionSpreadDeg;
  if (count === 1) {
    return [{ index: 0, angleDeg: settings.driftAngleDeg, speedMult: 1, pulseDelaySec: 0 }];
  }
  if (count === 2) {
    return [
      { index: 0, angleDeg: settings.driftAngleDeg, speedMult: 1, pulseDelaySec: 0 },
      {
        index: 1,
        angleDeg: (settings.driftAngleDeg + spread) % 360,
        speedMult: 0.72,
        pulseDelaySec: -(settings.pulseSpeedSec * 0.45)
      }
    ];
  }
  return [
    { index: 0, angleDeg: settings.driftAngleDeg, speedMult: 1, pulseDelaySec: 0 },
    {
      index: 1,
      angleDeg: (settings.driftAngleDeg + spread) % 360,
      speedMult: 0.72,
      pulseDelaySec: -(settings.pulseSpeedSec * 0.33)
    },
    {
      index: 2,
      angleDeg: (settings.driftAngleDeg - spread * 0.92 + 360) % 360,
      speedMult: 1.28,
      pulseDelaySec: -(settings.pulseSpeedSec * 0.67)
    }
  ];
}

/**
 * Computes effective layer opacity using the user's min/max/light overrides when non-default,
 * preserving the exact original curve when left at defaults.
 */
export function computeEffectivePhospheneOpacity(
  baseOpacity: number,
  settings: PhospheneSettings,
  effectiveAdapt: number,
  heroInLight: boolean,
  lightningIntensity: number,
  mysticalAwakening: boolean
): number {
  if (mysticalAwakening) return 0;
  if (lightningIntensity > 0.25) return baseOpacity;
  if (heroInLight) return settings.lightOpacity;
  const d = DEFAULT_PHOSPHENE_SETTINGS;
  if (settings.maxOpacity === d.maxOpacity && settings.minOpacity === d.minOpacity) {
    return baseOpacity;
  }
  const low = Math.min(settings.minOpacity, settings.maxOpacity);
  const high = Math.max(settings.minOpacity, settings.maxOpacity);
  return Number(Math.max(low, high - effectiveAdapt * (high - low)).toFixed(2));
}

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step,
  testId,
  onChange
}: {
  label: string;
  value: number;
  display?: string;
  min: number;
  max: number;
  step: number;
  testId: string;
  onChange: (n: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5 text-[11px] font-bold min-w-0 font-sans">
      <span className="flex justify-between gap-2 text-stone-300">
        <span className="truncate">{label}</span>
        <span className="text-amber-400 font-mono shrink-0">{display ?? value}</span>
      </span>
      <input
        type="range"
        data-testid={testId}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="menu-range w-full min-w-0 cursor-pointer"
      />
    </label>
  );
}

export function PhospheneSettingsPanel() {
  const [settings, setSettings] = usePhospheneSettings();
  const [copied, setCopied] = useState(false);

  const update = (patch: Partial<PhospheneSettings>) => {
    setSettings({ ...settings, ...patch });
  };

  const handleCopyJson = async () => {
    const json = JSON.stringify(settings, null, 2);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(json);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div data-testid="phosphene-settings-panel" className="space-y-3 font-sans">
      {/* Quick feel presets */}
      <div className="space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">Presets</div>
        <div className="flex flex-wrap gap-1.5">
          {PHOSPHENE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`phosphene-preset-${p.id}`}
              onClick={() => update({ ...p.settings })}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-stone-900 hover:bg-amber-900/60 border border-stone-600 hover:border-amber-500 text-stone-200 hover:text-amber-200 transition-colors cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Opacity & Blend */}
      <div className="bg-stone-900/65 border border-stone-700/80 rounded-xl p-2.5 space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Visibility & Blend</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <SliderRow
            label="Intensity"
            value={settings.intensity}
            display={`${settings.intensity.toFixed(2)}×`}
            min={0.2}
            max={4}
            step={0.05}
            testId="phosphene-intensity"
            onChange={(v) => update({ intensity: v })}
          />
          <SliderRow
            label="Max (0/4 adapt)"
            value={settings.maxOpacity}
            display={settings.maxOpacity.toFixed(2)}
            min={0}
            max={1}
            step={0.02}
            testId="phosphene-max-opacity"
            onChange={(v) => update({ maxOpacity: v })}
          />
          <SliderRow
            label="Min (4/4 adapt)"
            value={settings.minOpacity}
            display={settings.minOpacity.toFixed(2)}
            min={0}
            max={1}
            step={0.02}
            testId="phosphene-min-opacity"
            onChange={(v) => update({ minOpacity: v })}
          />
          <SliderRow
            label="In Light"
            value={settings.lightOpacity}
            display={settings.lightOpacity.toFixed(2)}
            min={0}
            max={1}
            step={0.02}
            testId="phosphene-light-opacity"
            onChange={(v) => update({ lightOpacity: v })}
          />
        </div>
        <div className="flex items-center gap-1.5 pt-0.5">
          <span className="text-[11px] font-bold text-stone-300 mr-1">Blend:</span>
          {VALID_BLENDS.map((mode) => (
            <button
              key={mode}
              type="button"
              data-testid={`phosphene-blend-${mode}`}
              onClick={() => update({ blendMode: mode })}
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold border capitalize cursor-pointer ${
                settings.blendMode === mode
                  ? 'bg-amber-600 border-amber-400 text-white'
                  : 'bg-stone-800 border-stone-600 text-stone-300 hover:bg-stone-700'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Shape & Size */}
      <div className="bg-stone-900/65 border border-stone-700/80 rounded-xl p-2.5 space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Shape & Size</div>
        <div className="flex flex-wrap gap-1.5">
          {VALID_SHAPES.map((shape) => (
            <button
              key={shape}
              type="button"
              data-testid={`phosphene-shape-${shape}`}
              onClick={() => update({ shape })}
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold border capitalize cursor-pointer ${
                settings.shape === shape
                  ? 'bg-amber-600 border-amber-400 text-white'
                  : 'bg-stone-800 border-stone-600 text-stone-300 hover:bg-stone-700'
              }`}
            >
              {shape}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <SliderRow
            label="Count / tile"
            value={settings.count}
            min={1}
            max={32}
            step={1}
            testId="phosphene-count"
            onChange={(v) => update({ count: v })}
          />
          <SliderRow
            label="Size scale"
            value={settings.sizeScale}
            display={`${settings.sizeScale.toFixed(2)}×`}
            min={0.4}
            max={2.5}
            step={0.05}
            testId="phosphene-size-scale"
            onChange={(v) => update({ sizeScale: v })}
          />
          <SliderRow
            label="Size variety"
            value={settings.sizeVariety}
            display={`${Math.round(settings.sizeVariety * 100)}%`}
            min={0}
            max={1}
            step={0.05}
            testId="phosphene-size-variety"
            onChange={(v) => update({ sizeVariety: v })}
          />
          <SliderRow
            label="Mix in rings"
            value={settings.ringRatio}
            display={`${Math.round(settings.ringRatio * 100)}%`}
            min={0}
            max={1}
            step={0.05}
            testId="phosphene-ring-ratio"
            onChange={(v) => update({ ringRatio: v })}
          />
          <SliderRow
            label="Ring size"
            value={settings.ringSizeScale}
            display={`${settings.ringSizeScale.toFixed(2)}×`}
            min={0.25}
            max={1.5}
            step={0.05}
            testId="phosphene-ring-size"
            onChange={(v) => update({ ringSizeScale: v })}
          />
          <SliderRow
            label="Tile size"
            value={settings.tileSize}
            display={`${settings.tileSize}px`}
            min={128}
            max={512}
            step={16}
            testId="phosphene-tile-size"
            onChange={(v) => update({ tileSize: v })}
          />
          <SliderRow
            label="Softness"
            value={settings.softness}
            display={settings.softness.toFixed(2)}
            min={0.1}
            max={1}
            step={0.05}
            testId="phosphene-softness"
            onChange={(v) => update({ softness: v })}
          />
          <SliderRow
            label="Layout seed"
            value={settings.seed}
            min={1}
            max={99}
            step={1}
            testId="phosphene-seed"
            onChange={(v) => update({ seed: v })}
          />
        </div>
      </div>

      {/* Colors */}
      <div className="bg-stone-900/65 border border-stone-700/80 rounded-xl p-2.5 space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Colors</div>
        <div className="grid grid-cols-4 gap-2">
          {settings.colors.map((c, idx) => (
            <label key={idx} className="flex flex-col items-center gap-0.5 text-[10px] text-stone-400 font-mono">
              <input
                type="color"
                data-testid={`phosphene-color-${idx}`}
                value={c}
                onChange={(e) => {
                  const nextColors = [...settings.colors] as [string, string, string, string];
                  nextColors[idx] = e.target.value;
                  update({ colors: nextColors });
                }}
                className="w-full h-7 bg-stone-900 border border-stone-600 rounded cursor-pointer"
              />
              <span>{c}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PHOSPHENE_PALETTES.map((pal) => (
            <button
              key={pal.id}
              type="button"
              data-testid={`phosphene-palette-${pal.id}`}
              onClick={() => update({ colors: [...pal.colors] as [string, string, string, string] })}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 cursor-pointer"
            >
              <span className="flex -space-x-1">
                {pal.colors.slice(0, 3).map((hex, i) => (
                  <span key={i} className="w-2.5 h-2.5 rounded-full border border-black/40" style={{ backgroundColor: hex }} />
                ))}
              </span>
              <span>{pal.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Movement */}
      <div className="bg-stone-900/65 border border-stone-700/80 rounded-xl p-2.5 space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Movement & Pulse</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <SliderRow
            label="Drift speed"
            value={settings.driftSpeed}
            display={settings.driftSpeed === 0 ? 'Off' : `${settings.driftSpeed} px/s`}
            min={0}
            max={40}
            step={1}
            testId="phosphene-drift-speed"
            onChange={(v) => update({ driftSpeed: v })}
          />
          <SliderRow
            label="Drift angle"
            value={settings.driftAngleDeg}
            display={`${settings.driftAngleDeg}°`}
            min={0}
            max={360}
            step={5}
            testId="phosphene-drift-angle"
            onChange={(v) => update({ driftAngleDeg: v })}
          />
          <SliderRow
            label="Drift layers"
            value={settings.layers}
            display={`${settings.layers}×`}
            min={1}
            max={3}
            step={1}
            testId="phosphene-layers"
            onChange={(v) => update({ layers: v })}
          />
          <SliderRow
            label="Dir spread"
            value={settings.directionSpreadDeg}
            display={`${settings.directionSpreadDeg}°`}
            min={0}
            max={180}
            step={5}
            testId="phosphene-direction-spread"
            onChange={(v) => update({ directionSpreadDeg: v })}
          />
          <SliderRow
            label="Pulse amount"
            value={settings.pulseAmount}
            display={settings.pulseAmount === 0 ? 'Off' : `${Math.round(settings.pulseAmount * 100)}%`}
            min={0}
            max={0.8}
            step={0.05}
            testId="phosphene-pulse-amount"
            onChange={(v) => update({ pulseAmount: v })}
          />
          <SliderRow
            label="Pulse period"
            value={settings.pulseSpeedSec}
            display={`${settings.pulseSpeedSec.toFixed(1)}s`}
            min={1.5}
            max={12}
            step={0.5}
            testId="phosphene-pulse-speed"
            onChange={(v) => update({ pulseSpeedSec: v })}
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          type="button"
          data-testid="phosphene-copy-json"
          onClick={handleCopyJson}
          className="flex-1 bg-amber-600 hover:bg-amber-500 py-2 rounded-lg text-xs font-bold text-white border-b-2 border-amber-800 cursor-pointer"
        >
          {copied ? '✓ Copied JSON' : '📋 Copy JSON'}
        </button>
        <button
          type="button"
          data-testid="phosphene-reset"
          onClick={resetPhospheneSettings}
          className="flex-1 bg-stone-700 hover:bg-stone-600 py-2 rounded-lg text-xs font-bold text-stone-100 border-b-2 border-stone-900 cursor-pointer"
        >
          Reset Defaults
        </button>
      </div>
    </div>
  );
}
