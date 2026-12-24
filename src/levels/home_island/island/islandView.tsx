/** What every screen that shows the island needs: the island itself, its pictures, and a canvas that keeps up. */
import { useEffect, useState } from 'react';
import { createTerrainRenderer } from '../../../components/terrain/terrainRenderer.ts';
import type { ViewSize, WorldBounds, WorldCamera } from '../../../logic/worldCamera.ts';
import type { Point2D } from '../../../types/index.ts';
import { buildIsland, type Island } from './buildIsland.ts';
import { layOutSprites, paintAtlas, type Atlas, type SceneSprite } from './islandSprites.tsx';
import { HORIZON, SCALE_X, SCALE_Y, SKETCH_BOTTOM, SKETCH_TOP, SKETCH_WIDTH } from './plan.ts';

export const BOUNDS: WorldBounds = {
  minX: 0, minY: -760, maxX: SKETCH_WIDTH * SCALE_X, maxY: (SKETCH_BOTTOM - SKETCH_TOP) * SCALE_Y
};
const SNOW_LINE = 215 * SCALE_Y;
/** Sharpness steps, in canvas pixels per screen pixel. Drops when frames take too long. */
const SHARPNESS = [2, 1.5, 1.25, 1, 0.75, 0.55];

// --- The island ---

/** The island never changes, so it is built once, off the main thread where that is possible. */
let raised: Island | Promise<Island> | null = null;

export function raiseIsland(): Island | Promise<Island> {
  if (raised) return raised;
  const here = () => (raised = buildIsland());
  if (typeof Worker === 'undefined') return here();
  const building = new Promise<Island>((resolve) => {
    const worker = new Worker(new URL('../islandWorker.ts', import.meta.url), { type: 'module' });
    const done = (island: Island) => {
      worker.terminate();
      raised = island;
      resolve(island);
    };
    worker.onmessage = (e: MessageEvent<Island>) => done(e.data);
    worker.onerror = () => done(buildIsland());
    worker.postMessage(null);
  });
  raised = building;
  return building;
}

export function useIsland(): Island | null {
  const [island, setIsland] = useState<Island | null>(null);
  useEffect(() => {
    let gone = false;
    const built = raiseIsland();
    if (built instanceof Promise) void built.then((i) => { if (!gone) setIsland(i); });
    else setIsland(built);
    return () => { gone = true; };
  }, []);
  return island;
}

export interface IslandPictures {
  atlas: Atlas;
  sprites: SceneSprite[];
}

export function useIslandPictures(island: Island | null): IslandPictures | null {
  const [pictures, setPictures] = useState<IslandPictures | null>(null);
  useEffect(() => {
    if (!island) return;
    let gone = false;
    void paintAtlas(island).then((atlas) => {
      if (!gone && atlas) setPictures({ atlas, sprites: layOutSprites(island, atlas) });
    });
    return () => { gone = true; };
  }, [island]);
  return pictures;
}

// --- The canvas ---

/** Kept by the screen, so that a new canvas starts out as sharp as the last one ended. */
export interface CanvasState {
  view: ViewSize;
  /** Index into the sharpness steps. */
  sharpness: number;
}

export interface IslandCanvas {
  /** False on a device without WebGL2. */
  supported: boolean;
  draw(camera: WorldCamera, now: number): void;
  /** Call once a frame with its length. Now and then returns the typical frame, in ms. */
  measure(now: number, frame: number): number | null;
  dispose(): void;
}

export function createIslandCanvas(
  root: HTMLElement, canvas: HTMLCanvasElement, state: CanvasState, island: Island, { atlas, sprites }: IslandPictures, onRestored: () => void
): IslandCanvas {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, powerPreference: 'high-performance' });
  const renderer = gl && createTerrainRenderer(gl, {
    ...island, sprites, atlas: atlas.canvas, horizon: (HORIZON - SKETCH_TOP) * SCALE_Y, snowLine: SNOW_LINE
  });
  const onLost = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const resize = () => {
    state.view = { width: root.clientWidth, height: root.clientHeight };
    const best = window.devicePixelRatio || 1;
    const steps = [Math.min(2, best), ...SHARPNESS.filter((s) => s < best)];
    state.sharpness = Math.min(state.sharpness, steps.length - 1);
    const scale = steps[state.sharpness];
    canvas.width = Math.round(state.view.width * scale);
    canvas.height = Math.round(state.view.height * scale);
    canvas.dataset.sharpness = String(scale);
    return steps.length;
  };
  let steps = resize();
  const observer = new ResizeObserver(() => { steps = resize(); });
  observer.observe(root);

  const recent: number[] = [];
  let sinceStats = 0;
  // Loading the island is slow in itself and says nothing about the device
  const settled = performance.now() + 1500;
  let fastSince = settled;
  let mayRetry = true;

  return {
    supported: Boolean(renderer) || Boolean(gl?.isContextLost()),
    draw: (camera, now) => renderer?.draw(camera, state.view, (now / 1000) % 3600),
    measure(now, frame) {
      recent.push(frame);
      if (recent.length > 90) recent.shift();
      sinceStats += frame;
      if (sinceStats <= 500 || recent.length <= 30) return null;
      sinceStats = 0;
      const sorted = [...recent].sort((a, b) => a - b);
      const typical = sorted[Math.floor(sorted.length / 2)];
      // Too slow for this device: draw fewer pixels rather than fewer frames
      if (now > settled && typical > 24 && state.sharpness < steps - 1 && recent.length >= 90) {
        state.sharpness++;
        recent.length = 0;
        fastSince = now;
        resize();
      } else if (typical > 18) fastSince = now;
      else if (mayRetry && state.sharpness > 0 && now - fastSince > 6000) {
        // Perhaps it was only a busy moment; try once
        mayRetry = false;
        state.sharpness--;
        recent.length = 0;
        resize();
      }
      return typical;
    },
    dispose() {
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      renderer?.dispose();
    }
  };
}

// --- Figures on the island ---

/** Pictures in front of a standing figure. They are drawn again over it, see-through, so it is never lost in the woods. */
export function spritesInFront(sprites: readonly SceneSprite[], p: Point2D & { h: number }, half: number, tall: number): SceneSprite[] {
  const feet = p.y - p.h;
  return sprites.filter((s) =>
    s.ground > p.y && s.top < feet && s.top + s.height > feet - tall
    && s.left + s.width * 0.8 > p.x - half && s.left + s.width * 0.2 < p.x + half);
}

/** Whether someone standing at `p` is behind the falling water. */
export const isBehindFalls = ({ falls }: Island, p: Point2D & { h: number }): boolean =>
  p.x > falls.left - 60 && p.x < falls.right + 60 && Math.abs(p.y - p.h - falls.bottom) < 70;

/** Lets a figure show through falling water: whole up to `edge` (in its own pixels), then only between the streaks. */
export function veil(el: HTMLElement | null, edge: number | null) {
  if (!el) return;
  const mask = edge === null ? '' : [
    `linear-gradient(90deg, #000 ${edge.toFixed(0)}px, transparent ${(edge + 5).toFixed(0)}px)`,
    'repeating-linear-gradient(91deg, rgb(0 0 0 / 0.55) 0 4px, rgb(0 0 0 / 0.14) 7px 12px, rgb(0 0 0 / 0.4) 14px 16px, rgb(0 0 0 / 0.1) 19px 23px)'
  ].join(', ');
  if ((el.dataset.veil ?? '') === mask) return;
  el.dataset.veil = mask;
  el.style.maskImage = mask;
}
