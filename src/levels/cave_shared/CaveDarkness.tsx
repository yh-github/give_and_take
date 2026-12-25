import React, { useEffect, useMemo, useRef } from 'react';
import { getVisibilityPolygon } from '../../logic/visibility.ts';
import type { WalkEase } from '../../logic/walkPace.ts';
import type { DarkHull, ExtraLightPolygon, LightingSettings, ObstacleSegment, Point2D } from '../../types/index.ts';
import {
  BOULDER_SHADE,
  LIGHT_FALLOFF,
  flickerOffset,
  glidePosition,
  lightOnBoulder,
  placeBoulder,
  sampleStops,
  type BoulderSilhouette,
  type Glide,
  type PlacedBoulder,
  type PlacedLight
} from './darkness.ts';
import type { CaveDarknessMode } from './presets.ts';

export interface CaveDarknessProps {
  heroPos: Point2D;
  /** Ship Wreck: where the darkness is. Without it the whole map is dark. */
  hull?: DarkHull | null;
  /** The hero sprite's transition, so the torch glides with it. */
  heroGlideMs: number;
  heroGlideEase: WalkEase | null;
  segments: readonly ObstacleSegment[];
  extraLightPolygons?: readonly ExtraLightPolygon[];
  exploredPolygons?: readonly string[];
  /** Boulders that are on show and block the light. */
  boulders?: readonly BoulderSilhouette[];
  darknessMode?: CaveDarknessMode;
  worldWidth: number;
  /** Height in darkness units, without `bottomExtensionUnits`. */
  worldHeight: number;
  yScale: number;
  bottomExtensionUnits?: number;
  lighting: LightingSettings;
}

/** The canvas is stretched over the map, which is what softens it; only this few pixels are drawn. */
const PIXELS_PER_UNIT = 2;
const MAX_PIXELS = 250_000;
/** The faint warm tint has no detail to lose. */
const TINT_PIXELS_PER_UNIT = 0.8;
/** A flickering flame needs no more; a gliding torch is drawn on every frame. */
const FLICKER_FRAME_MS = 66;
/** Where a frame costs more than this, the gliding torch skips some so that the walk itself stays smooth. */
const FRAME_BUDGET_MS = 5;
/** The light in a wreck is so soft that every other frame looks the same as every frame. */
const HULL_GLIDE_PAUSE_MS = 16;
/** Darkness left over ground that was seen before (fog-of-war modes). */
const EXPLORED_DARKNESS = 0.56;

type Tint = { color: string; stops: ReadonlyArray<readonly [number, number]> };
type DrawnLight = PlacedLight & {
  gradientRadius: number;
  tint: Tint | null;
  /** The tint stops at this outline (`DarkHull`); `null` = nowhere. */
  tintWithin: readonly Point2D[] | null;
};

const parsePoints = (points: string): Point2D[] =>
  points.split(' ').map(pair => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  });

const createLayer = () => {
  const canvas = document.createElement('canvas');
  return { canvas, ctx: canvas.getContext('2d') };
};

function parseColor(color: string): [number, number, number] {
  const hex = color.replace('#', '');
  const full = hex.length === 3 ? hex.replace(/./g, c => c + c) : hex;
  const n = parseInt(full.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 0, 0];
}

const rgba = (color: string, alpha: number): string => `rgba(${parseColor(color).join(',')},${alpha.toFixed(4)})`;

function tracePolygon(ctx: CanvasRenderingContext2D, points: readonly Point2D[]) {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

/** Paints every light's reach, then each boulder on top with the light that falls on its own surface. */
function paintLights(
  ctx: CanvasRenderingContext2D,
  lights: readonly DrawnLight[],
  boulders: readonly PlacedBoulder[],
  tinted: boolean
) {
  const shown = tinted ? lights.filter(l => l.tint) : lights;
  const colorOf = (l: DrawnLight) => (tinted ? l.tint!.color : '#000000');
  const stopsOf = (l: DrawnLight) => (tinted ? l.tint!.stops : LIGHT_FALLOFF);
  for (const light of shown) {
    if (light.polygon.length < 3) continue;
    const gradient = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.gradientRadius);
    for (const [t, a] of stopsOf(light)) gradient.addColorStop(t, rgba(colorOf(light), a));
    const within = tinted ? light.tintWithin : null;
    if (within) {
      ctx.save();
      tracePolygon(ctx, within);
      ctx.clip();
    }
    ctx.fillStyle = gradient;
    tracePolygon(ctx, light.polygon);
    ctx.fill();
    if (within) ctx.restore();
  }
  for (const boulder of boulders) {
    const falls = shown.flatMap(light => {
      const fall = lightOnBoulder(boulder, light);
      return fall ? [{ light, fall }] : [];
    });
    // The lit ground stops partway into the boulder; the boulder's own shading replaces it.
    tracePolygon(ctx, boulder.points);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    for (const { light, fall } of falls) {
      const strength = tinted
        ? fall.strength * sampleStops(stopsOf(light), fall.near / light.gradientRadius)
        : fall.strength;
      const gradient = ctx.createRadialGradient(light.x, light.y, fall.near, light.x, light.y, fall.far);
      for (const [t, a] of BOULDER_SHADE) gradient.addColorStop(t, rgba(colorOf(light), a * strength));
      ctx.fillStyle = gradient;
      ctx.fill();
    }
  }
}

function startDarkness(canvas: HTMLCanvasElement, scene: { readonly current: CaveDarknessProps }) {
  const ctx = canvas.getContext('2d');
  const light = createLayer();
  const tint = createLayer();
  const explored = createLayer();
  const softened = createLayer();
  const still = createLayer();
  if (!ctx || !light.ctx || !tint.ctx || !explored.ctx || !softened.ctx || !still.ctx) return null;
  const stillCtx = still.ctx;
  const lightCtx = light.ctx;
  const tintCtx = tint.ctx;
  const exploredCtx = explored.ctx;
  const softenedCtx = softened.ctx;

  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let glide: Glide = { from: scene.current.heroPos, to: scene.current.heroPos, startMs: 0, durationMs: 0, ease: null };
  let torch: { x: number; y: number; radius: number; segments: unknown; yScale: number; polygon: readonly Point2D[] } | null = null;
  let placed: { source: unknown; yScale: number; aspect: number; boulders: PlacedBoulder[] } | null = null;
  let stillFor: unknown[] = [];
  let hull: { source: DarkHull; outline: Point2D[]; litAreas: Array<{ points: Point2D[]; darkness: number }> } | null = null;
  const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const resize = (c: HTMLCanvasElement, w: number, h: number) => {
    if (c.width === w && c.height === h) return false;
    c.width = w;
    c.height = h;
    return true;
  };

  /** Everything that does not move with a light: the darkness itself, the hull, its daylight and the seen ground. */
  const paintStill = (
    s: CaveDarknessProps, boulders: readonly PlacedBoulder[], blur: number, w: number, h: number, totalHeight: number
  ) => {
    const { darknessColor, darknessOpacity } = s.lighting;
    const toCanvas = (c: CanvasRenderingContext2D, dx = 0, dy = 0) =>
      c.setTransform(w / s.worldWidth, 0, 0, h / totalHeight, (dx * w) / s.worldWidth, (dy * h) / totalHeight);
    // Setting the size also clears the canvas and resets its state.
    still.canvas.width = w;
    still.canvas.height = h;
    stillCtx.fillStyle = rgba(darknessColor, darknessOpacity * (hull?.source.outsideDarkness ?? 1));
    stillCtx.fillRect(0, 0, w, h);
    stillCtx.save();
    if (hull) {
      toCanvas(stillCtx);
      tracePolygon(stillCtx, hull.outline);
      stillCtx.clip();
      stillCtx.setTransform(1, 0, 0, 1, 0, 0);
      stillCtx.clearRect(0, 0, w, h);
      stillCtx.fillStyle = rgba(darknessColor, darknessOpacity);
      stillCtx.fillRect(0, 0, w, h);
      stillCtx.globalCompositeOperation = 'destination-out';
      for (const area of hull.litAreas) {
        // Four shifted copies that together leave `area.darkness`: a soft edge, as in `layLight`.
        stillCtx.fillStyle = rgba('#000000', 1 - Math.pow(area.darkness, 1 / 4));
        for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          toCanvas(stillCtx, ox * blur, oy * blur);
          tracePolygon(stillCtx, area.points);
          stillCtx.fill();
        }
      }
      stillCtx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (s.darknessMode !== 'darkness') {
      explored.canvas.width = w;
      explored.canvas.height = h;
      toCanvas(exploredCtx);
      exploredCtx.fillStyle = darknessColor;
      for (const pts of s.exploredPolygons ?? []) {
        tracePolygon(exploredCtx, parsePoints(pts));
        exploredCtx.fill();
      }
      // Seen ground stops at a boulder's hull too, but the boulder itself was seen.
      for (const boulder of boulders) {
        tracePolygon(exploredCtx, boulder.points);
        exploredCtx.fill();
      }
      // Seen ground is equally dim everywhere, whatever lay there before.
      stillCtx.globalCompositeOperation = 'destination-out';
      stillCtx.drawImage(explored.canvas, 0, 0);
      if (s.darknessMode !== 'revealed') {
        stillCtx.globalCompositeOperation = 'source-over';
        stillCtx.globalAlpha = darknessOpacity * EXPLORED_DARKNESS;
        stillCtx.drawImage(explored.canvas, 0, 0);
      }
    }
    stillCtx.restore();
  };

  const draw = (now: number) => {
    const s = scene.current;
    const { lighting, yScale, worldWidth } = s;
    const totalHeight = s.worldHeight + (s.bottomExtensionUnits ?? 0);
    const scale = Math.min(PIXELS_PER_UNIT, Math.sqrt(MAX_PIXELS / (worldWidth * totalHeight)));
    const w = Math.ceil(worldWidth * scale);
    const h = Math.ceil(totalHeight * scale);
    resize(canvas, w, h);

    // Boulders are redrawn as outlines only when they, or the shape of the map on screen, change.
    const aspect = canvas.offsetWidth && canvas.offsetHeight
      ? (canvas.offsetWidth / worldWidth) / (canvas.offsetHeight / totalHeight)
      : 1;
    if (!placed || placed.source !== s.boulders || placed.yScale !== yScale || Math.abs(placed.aspect - aspect) > 0.002) {
      placed = {
        source: s.boulders,
        yScale,
        aspect,
        boulders: (s.boulders ?? []).map(b => placeBoulder(b, yScale, aspect))
      };
    }
    const boulders = placed.boulders;
    if (!s.hull) hull = null;
    else if (hull?.source !== s.hull) {
      hull = {
        source: s.hull,
        outline: parsePoints(s.hull.polygon),
        litAreas: s.hull.litAreas.map(area => ({ points: parsePoints(area.points), darkness: area.darkness }))
      };
    }
    const outline = hull?.outline ?? null;

    const flicker = reducedMotion ? 0 : flickerOffset(now, lighting.flickerIntensity ?? 1);
    const { ambientColor, ambientOpacity, radius } = lighting;
    const lights: DrawnLight[] = (s.extraLightPolygons ?? []).map(src => {
      const strength = ambientOpacity > 0 ? ambientOpacity * 0.85 : (src.ambientColor ? 0.1 : 0);
      return {
        x: src.x,
        y: src.y * yScale,
        radius: src.radius,
        gradientRadius: Math.max(8, src.radius + flicker * 0.65),
        polygon: src.polygon,
        tint: strength > 0
          ? { color: src.ambientColor || ambientColor, stops: [[0, strength], [0.52, strength * 0.45], [1, 0]] }
          : null,
        tintWithin: outline
      };
    });
    if (radius > 0) {
      const pos = glidePosition(glide, now);
      if (
        !torch || torch.x !== pos.x || torch.y !== pos.y || torch.radius !== radius ||
        torch.segments !== s.segments || torch.yScale !== yScale
      ) {
        torch = {
          x: pos.x, y: pos.y, radius, segments: s.segments, yScale,
          polygon: getVisibilityPolygon(pos, s.segments, radius, yScale)
        };
      }
      lights.push({
        x: pos.x,
        y: pos.y * yScale,
        radius,
        gradientRadius: Math.max(1, radius + flicker),
        polygon: torch.polygon,
        tint: ambientOpacity > 0
          ? {
              color: ambientColor,
              stops: [
                [0, Math.min(0.42, ambientOpacity * 1.65)],
                [0.3, ambientOpacity * 0.85],
                [0.62, ambientOpacity * 0.28],
                [1, 0]
              ]
            }
          : null,
        // What the hero carries glows in the open water too.
        tintWithin: null
      });
    }

    // The tint is so faint that 8-bit colour would round it into bands: paint it strong, then lay it on thinly.
    const tintAlpha = Math.max(0, ...lights.map(l => l.tint?.stops[0][1] ?? 0));
    for (const l of lights) {
      if (l.tint) l.tint = { color: l.tint.color, stops: l.tint.stops.map(([t, a]) => [t, a / tintAlpha] as const) };
    }

    // A wider blur is a coarser light layer plus a wider spread of the copies below.
    const blur = Math.max(0, lighting.blur ?? 0);
    const lightScale = Math.min(scale, Math.max(0.3, 0.55 / Math.max(blur, 0.01)));
    // Only the rows some light can reach are touched.
    const margin = blur * 2 + 2;
    const top = Math.max(0, Math.min(totalHeight, ...lights.map(l => l.y - l.radius)) - margin);
    const bottom = Math.min(totalHeight, Math.max(0, ...lights.map(l => l.y + l.radius)) + margin);
    const inReach = boulders.filter(b => b.center.y > top - 12 && b.center.y < bottom + 12);

    const layLight = (c: CanvasRenderingContext2D, unitScale: number, tinted: boolean) => {
      if (bottom <= top) return;
      const lw = Math.ceil(worldWidth * unitScale);
      const lh = Math.ceil(totalHeight * unitScale);
      const sx = lw / worldWidth;
      const sy = lh / totalHeight;
      const y0 = Math.floor(top * sy);
      const rows = Math.max(1, Math.min(lh, Math.ceil(bottom * sy)) - y0);
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (!resize(c.canvas, lw, rows)) c.clearRect(0, 0, lw, rows);
      c.setTransform(sx, 0, 0, sy, 0, -y0);
      paintLights(c, lights, inReach, tinted);
      const destY = y0 * (h / lh);
      const destH = rows * (h / lh);
      // Canvas blur filters are missing on iOS: averaging four shifted copies gives the same soft edge.
      if (blur <= 0 || tinted) {
        ctx.drawImage(c.canvas, 0, destY, w, destH);
        return;
      }
      if (!resize(softened.canvas, lw, rows)) softenedCtx.clearRect(0, 0, lw, rows);
      softenedCtx.globalCompositeOperation = 'lighter';
      softenedCtx.globalAlpha = 0.25;
      const dx = blur * sx;
      const dy = blur * sy;
      for (const [ox, oy] of [[-dx, -dy], [dx, -dy], [-dx, dy], [dx, dy]]) softenedCtx.drawImage(c.canvas, ox, oy);
      ctx.drawImage(softened.canvas, 0, destY, w, destH);
    };

    const stillKey = [
      s.exploredPolygons, s.darknessMode, boulders, hull, blur, lighting.darknessColor, lighting.darknessOpacity, w, h
    ];
    if (stillKey.some((k, i) => k !== stillFor[i])) {
      stillFor = stillKey;
      paintStill(s, boulders, blur, w, h, totalHeight);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(still.canvas, 0, 0);

    ctx.save();
    if (outline) {
      ctx.setTransform(w / worldWidth, 0, 0, h / totalHeight, 0, 0);
      tracePolygon(ctx, outline);
      ctx.clip();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.globalCompositeOperation = 'destination-out';
    layLight(lightCtx, lightScale, false);
    // The tints know their own bounds (`tintWithin`).
    ctx.restore();
    if (tintAlpha > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = tintAlpha;
      layLight(tintCtx, Math.min(lightScale, TINT_PIXELS_PER_UNIT), true);
      ctx.globalAlpha = 1;
    }
  };

  const schedule = (delayMs: number) => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (delayMs > 0) timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, delayMs);
    else frame = requestAnimationFrame(tick);
  };
  const tick = () => {
    const now = performance.now();
    draw(now);
    const cost = performance.now() - now;
    if (now < glide.startMs + glide.durationMs) {
      schedule(cost > FRAME_BUDGET_MS ? Math.min(50, cost * 2) : scene.current.hull ? HULL_GLIDE_PAUSE_MS : 0);
    }
    else if (!reducedMotion && (scene.current.lighting.flickerIntensity ?? 1) > 0) schedule(FLICKER_FRAME_MS);
  };

  return {
    /** Something about the scene changed: start a glide if the hero moved, and redraw. */
    update() {
      const { heroPos, heroGlideMs, heroGlideEase } = scene.current;
      if (heroPos.x !== glide.to.x || heroPos.y !== glide.to.y) {
        const now = performance.now();
        glide = { from: glidePosition(glide, now), to: heroPos, startMs: now, durationMs: heroGlideMs, ease: heroGlideEase };
      }
      schedule(0);
    },
    stop() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    }
  };
}

/**
 * The darkness of the caves and the Ship Wrecks, with the light of the torch, camp fire, braziers and lanternfish
 * cut out of it.
 *
 * Drawn above the cave on a small canvas stretched over the map, so moving the torch costs a few small fills
 * instead of re-rasterizing a map-sized SVG mask. The ground behind a boulder stays dark, but the boulder
 * itself is lit on the side that faces each light.
 */
const CaveDarkness = React.memo(function CaveDarkness(props: CaveDarknessProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef(props);
  const rendererRef = useRef<ReturnType<typeof startDarkness>>(null);
  const totalHeight = props.worldHeight + (props.bottomExtensionUnits ?? 0);
  const style = useMemo(
    () => ({ height: `${props.worldHeight > 0 ? (totalHeight / props.worldHeight) * 100 : 100}%` }),
    [props.worldHeight, totalHeight]
  );

  useEffect(() => {
    if (!canvasRef.current) return;
    rendererRef.current = startDarkness(canvasRef.current, sceneRef);
    return () => {
      rendererRef.current?.stop();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current = props;
    rendererRef.current?.update();
  }, [props]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="cave-darkness-overlay"
      data-darkness-mode={props.darknessMode ?? 'darkness'}
      data-light-ids={(props.extraLightPolygons ?? []).map(l => l.id).join(' ')}
      data-boulder-ids={(props.boulders ?? []).map(b => b.id).join(' ')}
      className="absolute left-0 top-0 w-full pointer-events-none z-[150]"
      style={style}
    />
  );
});

export default CaveDarkness;
