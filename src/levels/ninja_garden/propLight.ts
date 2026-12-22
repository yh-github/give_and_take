/**
 * Light on the garden's statues, trees and boulders. The darkness sheets lie above the props, and the area a light
 * reaches ends at a prop's sight-blocking box, so on their own they would cover the prop with its own shadow.
 * Each prop therefore gets a small picture in its own shape, holding the darkness that is left on the prop itself.
 */
import { useEffect, useMemo, useState } from 'react';
import { getVisibilityPolygon } from '../../logic/visibility.ts';
import type { ObstacleSegment, Point2D } from '../../types/index.ts';
import { lightOnBoulder, type LightStops, type PlacedBoulder } from '../cave_shared/darkness.ts';
import { GARDEN_PROPS, GARDEN_SCREENS, LOW_COVER_PROPS, type BlockerBoxCqw } from './data.ts';
import { SWEEP_RADIUS, type BrazierLightPolygon } from './logic.ts';

const WORLD_WIDTH = 100;
const WORLD_HEIGHT = Math.round(GARDEN_SCREENS * 100);
const TILE_PIXELS_PER_UNIT = 6;

export interface LitProp {
  id: string;
  spriteSrc: string;
  /** Foot of the prop and its sprite box: widths and heights in % of the garden's width, `anchorY` = share above the foot. */
  x: number;
  y: number;
  width: number;
  height: number;
  anchorY: number;
  blocker: PlacedBoulder;
}

const OUTLINE_POINTS = 16;

/** 1 = an ellipse; smaller is squarer. Rounder than this, a hiding spot that is dark by the rules would look lit. */
const OUTLINE_ROUNDNESS = 0.7;

/** The sight-blocking box with its corners rounded off, so that drawn shadows do not start at a square. */
function blockerOutline(id: string, x: number, y: number, box: BlockerBoxCqw): PlacedBoulder {
  const center = { x, y: y * GARDEN_SCREENS + (box.offsetYCqw ?? 0) };
  const bulge = (v: number) => Math.sign(v) * Math.abs(v) ** OUTLINE_ROUNDNESS;
  const points = Array.from({ length: OUTLINE_POINTS }, (_, i) => {
    const angle = (i / OUTLINE_POINTS) * Math.PI * 2;
    return {
      x: center.x + (bulge(Math.cos(angle)) * box.wCqw) / 2,
      y: center.y + (bulge(Math.sin(angle)) * box.hCqw) / 2
    };
  });
  return { id, center, points };
}

const PROP_SPRITES = {
  sakura: './sprites/sakura_dormant.png',
  obelisk: './sprites/obelisk_stone.png',
  stone_jizo: './sprites/stone_jizo.png',
  terracotta_warrior: './sprites/terracotta_warrior.png'
} as const;

/** Every prop that blocks light, back to front, with the box its sprite is drawn in (see `StaticSceneryPropsLayer`). */
export const LIGHT_BLOCKING_PROPS: readonly LitProp[] = [
  ...GARDEN_PROPS.map(p => ({
    id: p.id, spriteSrc: PROP_SPRITES[p.kind], x: p.x, y: p.y, width: p.widthCqw, height: p.heightCqw, anchorY: 0.78,
    blocker: blockerOutline(p.id, p.x, p.y, p.blocker)
  })),
  ...LOW_COVER_PROPS.flatMap(p => (p.blocker
    ? [{
        id: p.id, x: p.x, y: p.y, anchorY: 0.68,
        ...(p.kind === 'iwakura'
          ? { spriteSrc: './sprites/iwakura_stones.png', width: 14.2, height: 14.2 }
          : { spriteSrc: './sprites/garden_boulder.png', width: 14.8, height: 11.2 }),
        blocker: blockerOutline(p.id, p.x, p.y, p.blocker)
      }]
    : []))
].sort((a, b) => a.y - b.y);

/** How a sheet's darkness gives way to a light, by distance; the same stops as its floor gradients. */
export interface SheetFalloff {
  brazier: LightStops;
  sweep: LightStops;
}

export interface PropLight {
  /** Light on the prop's left and right edge, 0..1. */
  left: number;
  right: number;
}

/**
 * Light from `source` as seen on an upright prop. We look at the prop from the front (from below on the map): a light
 * in front of it shows in full, one behind it leaves the visible side dim, one beside it lights that side.
 */
export function lightOnProp(
  prop: Pick<LitProp, 'blocker'>,
  source: { x: number; y: number; radius: number; polygon: readonly Point2D[] },
  falloff: LightStops
): PropLight | null {
  const fall = lightOnBoulder(prop.blocker, source, falloff);
  if (!fall) return null;
  const dx = source.x - prop.blocker.center.x;
  const dy = source.y - prop.blocker.center.y;
  const dist = Math.hypot(dx, dy) || 1;
  const front = 0.4 + 0.6 * ((dy / dist + 1) / 2);
  const side = dx / dist;
  const edge = (towards: number) => fall.strength * front * (1 - 0.6 * Math.max(0, -towards));
  return { left: edge(-side), right: edge(side) };
}

const FLAT: LightStops = [[0, 1], [1, 1]];
/** Share of a prop's near side a light must reach to also light the ground the prop stands on. */
const FOOTPRINT_LIT_SHARE = 0.3;

const OUTLINE_SEGMENTS: readonly ObstacleSegment[] = LIGHT_BLOCKING_PROPS.flatMap(({ blocker: { points } }) =>
  points.map((a, i) => ({ a, b: points[(i + 1) % points.length], blocksSight: true }))
);

/** A light as it is drawn, in garden units (`y` times `GARDEN_SCREENS`). */
export interface DrawnLight {
  x: number;
  y: number;
  radius: number;
  /** The lit area, up to the front of each prop's rounded outline. */
  polygon: readonly Point2D[];
  /** The same as an SVG path, plus the ground under each lit prop: its shadow starts behind it, not around it. */
  path: string;
}

const drawnLights = new WeakMap<readonly Point2D[], DrawnLight>();

/**
 * How to draw the light whose area by the rules is `rulePolygon`. The rules (hiding, scattering) keep using that
 * polygon; this one differs from it only around the corners of the blocking boxes. Worked out once per polygon.
 */
export function drawnLight(rulePolygon: readonly Point2D[], origin: Point2D, radius: number): DrawnLight {
  let light = drawnLights.get(rulePolygon);
  if (!light) {
    const polygon = rulePolygon.length < 3 ? [] : getVisibilityPolygon(origin, OUTLINE_SEGMENTS, radius, GARDEN_SCREENS);
    const source = { x: origin.x, y: origin.y * GARDEN_SCREENS, radius, polygon };
    const footprints = LIGHT_BLOCKING_PROPS
      .filter(p => (lightOnBoulder(p.blocker, source, FLAT)?.strength ?? 0) >= FOOTPRINT_LIT_SHARE)
      .map(p => p.blocker.points);
    const path = [polygon, ...footprints]
      .filter(points => points.length > 0)
      .map(points => `M${points.map(p => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}Z`)
      .join('');
    light = { ...source, path };
    drawnLights.set(rulePolygon, light);
  }
  return light;
}

export const drawnBrazier = (b: BrazierLightPolygon): DrawnLight => drawnLight(b.points, b, b.radius);

export interface PropTile {
  id: string;
  href: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The moon stands high, so it reaches the front of the props too. */
const MOON_ON_PROPS = 0.85;

const sprites = new Map<string, HTMLImageElement>();

const countLoadedSprites = () => [...sprites.values()].filter(img => img.complete && img.naturalWidth > 0).length;

/** Number of prop sprites that can be drawn; loads them on first use. */
function useSprites(): number {
  const [loaded, setLoaded] = useState(countLoadedSprites);
  useEffect(() => {
    const update = () => setLoaded(countLoadedSprites());
    for (const src of new Set(LIGHT_BLOCKING_PROPS.map(p => p.spriteSrc))) {
      if (sprites.has(src)) continue;
      const img = new Image();
      sprites.set(src, img);
      img.src = src;
    }
    const pending = [...sprites.values()].filter(img => !img.complete);
    pending.forEach(img => img.addEventListener('load', update));
    update();
    return () => pending.forEach(img => img.removeEventListener('load', update));
  }, []);
  return loaded;
}

/** On-screen size of one x unit divided by that of one y unit: sprites keep their shape, the garden stretches. */
function useAspect(el: HTMLElement | null): number {
  const [aspect, setAspect] = useState(1);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      if (!el.offsetWidth || !el.offsetHeight) return;
      const next = (el.offsetWidth / WORLD_WIDTH) / (el.offsetHeight / WORLD_HEIGHT);
      setAspect(prev => (Math.abs(prev - next) > 0.002 ? next : prev));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return aspect;
}

/** A sheet's latest picture of each prop, by prop id. */
type TileCache = Map<string, { key: string; tile: PropTile }>;

/** Draws a prop's picture, or returns the last one if `inputs` are the same. `null` where there is no canvas (tests). */
function drawTile(
  cache: TileCache,
  prop: LitProp,
  aspect: number,
  inputs: unknown,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): PropTile | null {
  const key = JSON.stringify([aspect, inputs]);
  const last = cache.get(prop.id);
  if (last?.key === key) return last.tile;
  const sprite = sprites.get(prop.spriteSrc);
  if (!sprite?.complete || !sprite.naturalWidth) return null;
  const canvas = document.createElement('canvas');
  const w = Math.round(prop.width * TILE_PIXELS_PER_UNIT);
  const h = Math.round(prop.height * TILE_PIXELS_PER_UNIT);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paint(ctx, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  const fit = Math.min(w / sprite.naturalWidth, h / sprite.naturalHeight);
  const sw = sprite.naturalWidth * fit;
  const sh = sprite.naturalHeight * fit;
  ctx.drawImage(sprite, (w - sw) / 2, (h - sh) / 2, sw, sh);
  const tile = {
    id: prop.id,
    href: canvas.toDataURL(),
    x: prop.x - prop.width / 2,
    y: prop.y * GARDEN_SCREENS - prop.height * aspect * prop.anchorY,
    width: prop.width,
    height: prop.height * aspect
  };
  cache.set(prop.id, { key, tile });
  return tile;
}

function acrossGradient(ctx: CanvasRenderingContext2D, w: number, rgb: string, light: PropLight): CanvasGradient {
  const gradient = ctx.createLinearGradient(w * 0.2, 0, w * 0.8, 0);
  gradient.addColorStop(0, `rgba(${rgb},${light.left.toFixed(3)})`);
  gradient.addColorStop(1, `rgba(${rgb},${light.right.toFixed(3)})`);
  return gradient;
}

export interface PropLightInputs {
  /** Element that covers the whole garden, once mounted. */
  area: HTMLElement | null;
  brazierPolygons: readonly BrazierLightPolygon[];
  sweepPolygon: readonly Point2D[] | null;
  sweepOrigin: Point2D | null;
  falloff: SheetFalloff;
  /** The sheet's darkness (as mask grey) where no light falls, and where only the moon does. */
  shadowFill: string;
  moon?: { polygon: readonly Point2D[]; origin: Point2D; radius: number; fill: string } | null;
}

/** Pictures for a darkness sheet's `<mask>`: they replace, prop by prop, what the floor lights left there. */
export function usePropShadeTiles({
  area, brazierPolygons, sweepPolygon, sweepOrigin, falloff, shadowFill, moon = null
}: PropLightInputs): PropTile[] {
  const loaded = useSprites();
  const aspect = useAspect(area);
  const [cache] = useState<TileCache>(() => new Map());
  const moonPolygon = moon?.polygon;
  const moonFill = moon?.fill;
  return useMemo(() => LIGHT_BLOCKING_PROPS.flatMap(prop => {
    const lights = brazierPolygons.flatMap(b => {
      const lit = lightOnProp(prop, drawnBrazier(b), falloff.brazier);
      return lit ? [lit] : [];
    });
    if (sweepPolygon && sweepOrigin) {
      const lit = lightOnProp(prop, drawnLight(sweepPolygon, sweepOrigin, SWEEP_RADIUS), falloff.sweep);
      if (lit) lights.push(lit);
    }
    const moonlight = moon && moonPolygon
      ? lightOnBoulder(prop.blocker, drawnLight(moonPolygon, moon.origin, moon.radius), FLAT)
      : null;
    const inputs = [shadowFill, lights, moonlight?.strength, moonFill];
    const tile = drawTile(cache, prop, aspect, inputs, (ctx, w, h) => {
      ctx.fillStyle = shadowFill;
      ctx.fillRect(0, 0, w, h);
      if (moonlight && moonFill) {
        ctx.globalAlpha = moonlight.strength * MOON_ON_PROPS;
        ctx.fillStyle = moonFill;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }
      for (const light of lights) {
        ctx.fillStyle = acrossGradient(ctx, w, '0,0,0', light);
        ctx.fillRect(0, 0, w, h);
      }
    });
    return tile ? [tile] : [];
    // `moon` is rebuilt per render; its polygon and fill are what can change.
  }), [cache, loaded, aspect, brazierPolygons, sweepPolygon, sweepOrigin?.x, sweepOrigin?.y, falloff, shadowFill, moonPolygon, moonFill]);
}

const WARM_GLOW: LightStops = [[0, 0.34], [0.55, 0.14], [1, 0]];

/** The lanterns' warm glow on the props, where the glow on the floor stops short of them. */
export function usePropGlowTiles(
  area: HTMLElement | null,
  brazierPolygons: readonly BrazierLightPolygon[],
  rgb: string
): PropTile[] {
  const loaded = useSprites();
  const aspect = useAspect(area);
  const [cache] = useState<TileCache>(() => new Map());
  return useMemo(() => LIGHT_BLOCKING_PROPS.flatMap(prop => {
    const glows = brazierPolygons.flatMap(b => {
      const lit = lightOnProp(prop, drawnBrazier(b), WARM_GLOW);
      return lit ? [{ lit, floorGlow: drawnBrazier(b).path }] : [];
    });
    if (glows.length === 0) return [];
    const tile = drawTile(cache, prop, aspect, [rgb, glows], (ctx, w, h) => {
      const layer = document.createElement('canvas');
      layer.width = w;
      layer.height = h;
      const c = layer.getContext('2d');
      if (!c) return;
      const left = prop.x - prop.width / 2;
      const top = prop.y * GARDEN_SCREENS - prop.height * aspect * prop.anchorY;
      for (const { lit, floorGlow } of glows) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, w, h);
        c.fillStyle = acrossGradient(c, w, rgb, lit);
        c.fillRect(0, 0, w, h);
        // This lantern's floor glow already covers the part of the prop inside its reach.
        c.globalCompositeOperation = 'destination-out';
        c.setTransform(w / prop.width, 0, 0, h / (prop.height * aspect), -left * (w / prop.width), -top * (h / (prop.height * aspect)));
        c.fill(new Path2D(floorGlow));
        ctx.drawImage(layer, 0, 0);
      }
    });
    return tile ? [tile] : [];
  }), [cache, loaded, aspect, brazierPolygons, rgb]);
}
