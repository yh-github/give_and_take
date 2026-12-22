/**
 * Pure maths of the cave darkness layer (`CaveDarkness.tsx`): where the torch is while the hero glides,
 * and how much of each light lands on a boulder.
 *
 * "Darkness units" are the units of the obstacle segments: `x` as in the level, `y` times the level's `yScale`.
 */
import { isPointInPolygon } from '../../logic/geometry.ts';
import { walkProgress, type WalkEase } from '../../logic/walkPace.ts';
import type { Point2D } from '../../types/index.ts';

/** One boulder's outline in its drawing's own units, and where that drawing sits in the level. */
export interface BoulderSilhouette {
  id: string;
  /** Centre of the drawing in level coordinates (`y` not yet scaled). */
  center: Point2D;
  /** Outline relative to `center`, in units of level width. */
  outline: Point2D[];
}

/** A boulder's outline in darkness units. */
export interface PlacedBoulder {
  id: string;
  center: Point2D;
  points: Point2D[];
}

/** A light and the area it reaches, in darkness units. */
export interface PlacedLight {
  x: number;
  y: number;
  radius: number;
  polygon: readonly Point2D[];
}

/** `[distance or position 0..1, amount]` pairs, in order. */
export type LightStops = ReadonlyArray<readonly [number, number]>;

/** How much darkness a light removes, by distance (0 = at the flame, 1 = at its radius). */
export const LIGHT_FALLOFF: LightStops = [[0, 1], [0.28, 0.92], [0.56, 0.54], [0.8, 0.2], [1, 0]];

/** Light left across a boulder: full on the edge facing the flame, a hint on the edge turned away. */
export const BOULDER_SHADE: LightStops = [[0, 1], [0.45, 0.72], [1, 0.2]];

/** A boulder's outline is probed this far towards the light, just off its surface. */
const PROBE_OFFSET = 1.2;
/** Boulders sit partly inside the walls, so this share of lit probes already counts as fully lit. */
const FULLY_LIT_SHARE = 0.6;

export function sampleStops(stops: LightStops, t: number): number {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [t1, v1] = stops[i];
    if (t <= t1) {
      const [t0, v0] = stops[i - 1];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return stops[stops.length - 1][1];
}

/** `pixelAspect`: on-screen size of one x unit divided by that of one y unit (drawings never stretch, the level may). */
export function placeBoulder(boulder: BoulderSilhouette, yScale: number, pixelAspect: number): PlacedBoulder {
  const center = { x: boulder.center.x, y: boulder.center.y * yScale };
  return {
    id: boulder.id,
    center,
    points: boulder.outline.map(p => ({ x: center.x + p.x, y: center.y + p.y * pixelAspect }))
  };
}

export interface BoulderLight {
  /** 0..1 light on the nearest edge. */
  strength: number;
  /** Distance from the light to the boulder's nearest and farthest edges. */
  near: number;
  far: number;
}

/**
 * How `light` falls on `boulder`, or `null` if it does not. The area a light reaches ends at the boulder's
 * sight-blocking hull, so the boulder counts as lit when the ground just in front of its facing edges is.
 */
export function lightOnBoulder(
  boulder: PlacedBoulder,
  light: PlacedLight,
  falloff: LightStops = LIGHT_FALLOFF
): BoulderLight | null {
  if (light.radius <= 0 || light.polygon.length < 3) return null;
  let near = Infinity;
  let far = 0;
  for (const p of boulder.points) {
    const d = Math.hypot(p.x - light.x, p.y - light.y);
    if (d < near) near = d;
    if (d > far) far = d;
  }
  if (near >= light.radius) return null;

  const toLightX = light.x - boulder.center.x;
  const toLightY = light.y - boulder.center.y;
  let facing = 0;
  let lit = 0;
  for (const p of boulder.points) {
    if ((p.x - boulder.center.x) * toLightX + (p.y - boulder.center.y) * toLightY <= 0) continue;
    facing++;
    const dx = light.x - p.x;
    const dy = light.y - p.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.min(PROBE_OFFSET, dist);
    const probe = dist > 0 ? { x: p.x + (dx / dist) * step, y: p.y + (dy / dist) * step } : p;
    if (isPointInPolygon(probe, light.polygon)) lit++;
  }
  if (lit === 0) return null;
  const share = Math.min(1, lit / facing / FULLY_LIT_SHARE);
  const strength = share * sampleStops(falloff, near / light.radius);
  return strength > 0.004 ? { strength, near, far } : null;
}

/** Tailwind's `ease-out`, cubic-bezier(0, 0, 0.2, 1), which the hero sprite glides with. */
export function easeOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const s = (lo + hi) / 2;
    if (3 * (1 - s) * s * s * 0.2 + s * s * s < t) lo = s;
    else hi = s;
  }
  const s = (lo + hi) / 2;
  return 3 * (1 - s) * s * s + s * s * s;
}

export interface Glide {
  from: Point2D;
  to: Point2D;
  startMs: number;
  durationMs: number;
  /** The walk step's easing; `null` = the plain `ease-out` of other moves. */
  ease: WalkEase | null;
}

/** Where a gliding light is at `nowMs`: the same curve as the hero sprite's CSS transition. */
export function glidePosition(glide: Glide, nowMs: number): Point2D {
  const t = glide.durationMs > 0 ? (nowMs - glide.startMs) / glide.durationMs : 1;
  if (t >= 1) return glide.to;
  const k = glide.ease ? walkProgress(glide.ease, t) : easeOut(t);
  return {
    x: glide.from.x + (glide.to.x - glide.from.x) * k,
    y: glide.from.y + (glide.to.y - glide.from.y) * k
  };
}

/** Change of a flame's radius over time, in units. */
export function flickerOffset(nowMs: number, intensity: number): number {
  const t = nowMs / 1000;
  return (Math.sin(t * 10) * 0.8 + Math.sin(t * 7) * 0.5) * intensity;
}

/** Points along a walk, so that what the passing torch lights up on the way is shown too. */
export function glideTrail(from: Point2D, to: Point2D, yScale: number, spacing = 12): Point2D[] {
  const steps = Math.min(4, Math.ceil(Math.hypot(to.x - from.x, (to.y - from.y) * yScale) / spacing));
  const trail: Point2D[] = [];
  for (let i = 0; i < steps; i++) {
    trail.push({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  }
  return trail;
}
