/**
 * Pace of the hero's walk in the caves: one motion over the whole path. The hero gathers speed, keeps it through
 * the corners, and slows down to a stop. Each step gets a duration and an easing whose speeds at both ends match
 * its neighbours', so a path of many steps does not stutter.
 */
import type { Point2D } from '../types/index.ts';

/** A cubic easing given by its speed at the start and end (1 = the step's average speed). */
export interface WalkEase {
  startSlope: number;
  endSlope: number;
}

export interface WalkStep extends WalkEase {
  durationMs: number;
}

/** Cruising speed: time per unit of path. */
const MS_PER_UNIT = 16;
/** Path the hero needs to reach that speed, and to stop from it. */
const RAMP_UNITS = 12;
const MIN_STEP_MS = 40;
/** The shortest walk still reads as a step, and the longest does not keep the player waiting. */
const MIN_WALK_MS = 260;
const MAX_WALK_MS = 2400;

export function planWalk(start: Point2D, waypoints: readonly Point2D[], yScale: number): WalkStep[] {
  const lengths = waypoints.map((p, i) => {
    const prev = i === 0 ? start : waypoints[i - 1];
    return Math.hypot(p.x - prev.x, (p.y - prev.y) * yScale);
  });
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total < 1e-6) return lengths.map(() => ({ durationMs: 0, startSlope: 1, endSlope: 1 }));

  // Constant acceleration over `ramp`; a short walk turns to slowing down before it reaches full speed.
  const ramp = Math.min(RAMP_UNITS, total / 2);
  const topSpeed = Math.sqrt(ramp / RAMP_UNITS) / MS_PER_UNIT;
  const speedAt = (s: number) => topSpeed * Math.sqrt(Math.max(0, Math.min(1, s / ramp, (total - s) / ramp)));
  const timeAt = (s: number) => {
    if (s <= ramp) return (2 * Math.sqrt(Math.max(0, s) * ramp)) / topSpeed;
    if (s <= total - ramp) return (ramp + s) / topSpeed;
    return (2 * ramp + total - 2 * Math.sqrt(Math.max(0, total - s) * ramp)) / topSpeed;
  };
  const totalMs = timeAt(total);
  const stretch = Math.max(MIN_WALK_MS, Math.min(MAX_WALK_MS, totalMs)) / totalMs;

  let s0 = 0;
  return lengths.map((length, i) => {
    const s1 = i === lengths.length - 1 ? total : s0 + length;
    const ms = timeAt(s1) - timeAt(s0);
    // Above 3 a cubic easing would overshoot.
    const slope = (s: number) => (length > 1e-6 ? Math.min(3, (speedAt(s) * ms) / length) : 1);
    const step = {
      durationMs: length > 1e-6 ? Math.max(MIN_STEP_MS, Math.round(ms * stretch)) : 0,
      startSlope: slope(s0),
      endSlope: slope(s1)
    };
    s0 = s1;
    return step;
  });
}

/** Progress (0..1) of an eased step at time `t` (0..1). */
export function walkProgress({ startSlope, endSlope }: WalkEase, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const u = 1 - t;
  return u * u * t * startSlope + u * t * t * (3 - endSlope) + t * t * t;
}

/** The same easing for a CSS transition. */
export function walkEaseCss({ startSlope, endSlope }: WalkEase): string {
  return `cubic-bezier(0.3333, ${(startSlope / 3).toFixed(4)}, 0.6667, ${(1 - endSlope / 3).toFixed(4)})`;
}
