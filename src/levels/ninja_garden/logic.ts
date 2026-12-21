import { createRNG, shuffle } from '../../logic/rng.ts';
import { findGlobalPath } from '../../logic/pathfinding.ts';
import { checkCollision, getVisibilityPolygon, isPointInVisibilityPolygon } from '../../logic/visibility.ts';
import type {
  ObstacleSegment,
  Point2D,
  PortalSectionSpec,
  PortalStoneOrientation,
  PortalStoneRotation,
  PuzzleEntity
} from '../../types/index.ts';
import {
  CRITTER_PERCHES,
  FLOOR_PICKUP_SPOTS,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  LOW_COVER_PROPS,
  MOONLIGHT_ORIGIN,
  MOONLIGHT_RADIUS,
  SANCTUARY_SPECS,
  TEA_PAVILION_CAMP,
  TEMPLE_GONG_POS,
  WATER_BUFFALO_HERD,
  WIND_FOLIAGE,
  ZEN_CAIRN_POS,
  getGardenTerraceAtPoint,
  getNinjaGardenMovementPolygons,
  getNinjaGardenMovementSegments,
  isPointInBuffaloWallow,
  isWalkableGardenGround,
  type CritterPerchSpec,
  type HidingMethod,
  type HidingSpotSpec,
  type PeekSide
} from './data.ts';

export interface NinjaCritterState {
  id: string;
  kind: 'frog' | 'owl';
  perchId: string;
  prevPerchId?: string;
  moveStartedAt?: number;
  moveDurationMs?: number;
  isStartled?: boolean;
}

export interface NinjaVanishGhost {
  id: string;
  x: number;
  y: number;
  method: HidingMethod;
  peekSide: PeekSide;
  isShadow: boolean;
  startedAt: number;
  reason?: 'scatter' | 'light_flee';
}

export interface BrazierLightPolygon {
  id: string;
  x: number;
  y: number;
  radius: number;
  points: Point2D[];
}

export type NinjaPeekState = 'ducked' | 'hidden' | 'peeking' | 'exposed_light';

export interface NinjaPeekPhase {
  state: NinjaPeekState;
  progress: number;
}

export const SWEEP_RADIUS = 46;
export const SWEEP_DURATION_MS = 1650;
export const SWEEP_COOLDOWN_MS = 2200;
export const NINJA_PROXIMITY_HIDE_RADIUS = 16;
export const LIGHTNING_TOTAL_DURATION_MS = 520;
export const GARDEN_WIND_CYCLE_SEC = 12;

/**
 * Computes the negative CSS `animation-delay` (in seconds) for a spatially coherent
 * East -> West prevailing wind gust wave across the Ninja Garden terraces.
 */
export function computeGardenWindDelaySec(xPct: number, yPct: number): number {
  const safeX = Number.isFinite(xPct) ? Math.max(0, Math.min(100, xPct)) : 50;
  const safeY = Number.isFinite(yPct) ? Math.max(0, Math.min(100, yPct)) : 50;
  const travelLagSec = (100 - safeX) * 0.032 + safeY * 0.008;
  const phaseOffset = (GARDEN_WIND_CYCLE_SEC - (travelLagSec % GARDEN_WIND_CYCLE_SEC)) % GARDEN_WIND_CYCLE_SEC;
  return phaseOffset === 0 ? 0 : -Number(phaseOffset.toFixed(2));
}

/**
 * Returns true if the hero is within very close proximity of `spot` (scaled garden coordinates).
 */
export function isHeroTooCloseToSpot(
  heroPos: Point2D,
  spot: Point2D,
  screens: number = GARDEN_SCREENS,
  radius: number = NINJA_PROXIMITY_HIDE_RADIUS
): boolean {
  return Math.hypot(heroPos.x - spot.x, (heroPos.y - spot.y) * screens) < radius;
}

export interface LightningStrokeSpec {
  startMs: number;
  peakMs: number;
  endMs: number;
  peakIntensity: number;
  gapFloor: number;
}

export interface LightningFlashProfile {
  strokes: readonly LightningStrokeSpec[];
  afterglowStartMs: number;
  afterglowPeak: number;
  totalDurationMs: number;
}

/**
 * Generates a physically grounded cloud-to-ground lightning flash profile:
 * - Multiplicity: 1–4 return strokes (weighted toward 2–4 strokes, mirroring CG flash physics).
 * - Stroke 1 (stepped leader): fast rise (~16–24ms) to peak `0.88–1.0`, `50–90ms` body.
 * - Inter-stroke gaps: `32–88ms` dart-leader recharge pause, with ~40% showing subtle
 *   continuing current (`0.12–0.20`) and ~60% dropping nearly dark (`0.03–0.07`).
 * - Subsequent strokes: slightly varied `0.58–0.94` peaks, occasional longer continuing-current tail.
 */
export function generateLightningFlashProfile(rng: () => number = Math.random): LightningFlashProfile {
  const rCount = rng();
  const strokeCount = rCount < 0.18 ? 1 : rCount < 0.50 ? 2 : rCount < 0.84 ? 3 : 4;
  const strokes: LightningStrokeSpec[] = [];
  let cursorMs = 0;

  for (let i = 0; i < strokeCount; i++) {
    const riseMs = Math.round(16 + rng() * 10);
    const isLast = i === strokeCount - 1;
    const hasContinuingTail = isLast && rng() < 0.45;
    const bodyMs = hasContinuingTail
      ? Math.round(105 + rng() * 65)
      : Math.round(48 + rng() * 44);
    const peakIntensity = Number(
      (i === 0 ? 0.90 + rng() * 0.10 : 0.58 + rng() * 0.36).toFixed(3)
    );
    const hasContinuingGap = rng() < 0.40;
    const gapFloor = Number((hasContinuingGap ? 0.11 + rng() * 0.09 : 0.03 + rng() * 0.04).toFixed(3));
    const startMs = cursorMs;
    const peakMs = startMs + riseMs;
    const endMs = peakMs + bodyMs;
    strokes.push({ startMs, peakMs, endMs, peakIntensity, gapFloor });

    if (!isLast) {
      const gapMs = Math.round(32 + rng() * 56);
      cursorMs = endMs + gapMs;
    } else {
      cursorMs = endMs;
    }
  }

  const afterglowMs = Math.round(135 + rng() * 80);
  const afterglowPeak = Number((0.30 + rng() * 0.16).toFixed(3));
  return {
    strokes,
    afterglowStartMs: cursorMs,
    afterglowPeak,
    totalDurationMs: cursorMs + afterglowMs
  };
}

/**
 * Computes randomized storm strike intervals (jittered Poisson-like cadence with occasional
 * close double-strikes rather than a predictable fixed metronome).
 */
export function computeNextLightningDelayMs(
  isRaining: boolean,
  rng: () => number = Math.random
): number {
  if (isRaining) {
    if (rng() < 0.22) {
      return Math.round(3200 + rng() * 3000);
    }
    return Math.round(7800 + rng() * 11000);
  }
  return Math.round(14000 + rng() * 14000);
}

/**
 * Realistic multi-stroke storm lightning intensity curve (`0..1`):
 * - When `profile` is provided, evaluates that flash's randomized 1–4 return strokes & afterglow.
 * - When omitted, evaluates the deterministic 2-stroke baseline curve over `520ms`:
 *   `0..95ms` Stroke 1 -> `95..155ms` dark gap -> `155..340ms` Stroke 2 -> `340..520ms` decay.
 */
export function computeLightningFlashIntensity(
  elapsedMs: number,
  profile?: LightningFlashProfile | null
): number {
  if (profile) {
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs >= profile.totalDurationMs) {
      return 0;
    }
    for (let i = 0; i < profile.strokes.length; i++) {
      const s = profile.strokes[i];
      if (elapsedMs < s.startMs) {
        const prev = profile.strokes[i - 1];
        return prev ? prev.gapFloor : 0;
      }
      if (elapsedMs <= s.peakMs) {
        const t = (elapsedMs - s.startMs) / Math.max(1, s.peakMs - s.startMs);
        return Number((s.peakIntensity * (0.35 + 0.65 * Math.sin(t * (Math.PI / 2)))).toFixed(3));
      }
      if (elapsedMs < s.endMs) {
        const t = (elapsedMs - s.peakMs) / Math.max(1, s.endMs - s.peakMs);
        const floor = i < profile.strokes.length - 1 ? s.gapFloor : profile.afterglowPeak;
        return Number((s.peakIntensity - (s.peakIntensity - floor) * t * 0.62).toFixed(3));
      }
    }
    const afterglowSpan = Math.max(1, profile.totalDurationMs - profile.afterglowStartMs);
    const decayT = (elapsedMs - profile.afterglowStartMs) / afterglowSpan;
    return Math.max(0, Number((profile.afterglowPeak * (1 - decayT)).toFixed(3)));
  }

  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs >= LIGHTNING_TOTAL_DURATION_MS) {
    return 0;
  }
  if (elapsedMs < 95) {
    return 0.88 + 0.12 * Math.sin((elapsedMs / 95) * Math.PI);
  }
  if (elapsedMs < 155) {
    return 0.18;
  }
  if (elapsedMs < 340) {
    return 0.92;
  }
  const decayT = (elapsedMs - 340) / (LIGHTNING_TOTAL_DURATION_MS - 340);
  return Math.max(0, Number((0.45 * (1 - decayT)).toFixed(3)));
}

/**
 * Computes real 2D raycast visibility polygons for every currently lit Tōrō stone lantern.
 */
export function computeBrazierLightPolygons(
  litBraziers: readonly string[],
  segments: readonly ObstacleSegment[],
  screens: number = GARDEN_SCREENS
): BrazierLightPolygon[] {
  const litSet = new Set(litBraziers);
  const polys: BrazierLightPolygon[] = [];
  for (const b of GARDEN_BRAZIERS) {
    if (!litSet.has(b.id)) continue;
    const raw = getVisibilityPolygon({ x: b.x, y: b.y }, segments, b.radius, screens);
    polys.push({
      id: b.id,
      x: b.x,
      y: b.y,
      radius: b.radius,
      points: raw.map(p => ({ x: p.x, y: p.y }))
    });
  }
  return polys;
}

/**
 * Computes overhead Moonlight raycast polygon across the terraced courtyard.
 */
export function computeMoonlightPolygon(
  segments: readonly ObstacleSegment[],
  screens: number = GARDEN_SCREENS
): Point2D[] {
  const raw = getVisibilityPolygon(MOONLIGHT_ORIGIN, segments, MOONLIGHT_RADIUS, screens);
  return raw.map(p => ({ x: p.x, y: p.y }));
}

/**
 * Computes the Hero's brief Quick Light Sweep raycast visibility polygon.
 */
export function computeSweepLightPolygon(
  heroPos: Point2D,
  segments: readonly ObstacleSegment[],
  screens: number = GARDEN_SCREENS,
  radius: number = SWEEP_RADIUS
): Point2D[] {
  const raw = getVisibilityPolygon(heroPos, segments, radius, screens);
  return raw.map(p => ({ x: p.x, y: p.y }));
}

/**
 * Returns true if unscaled `(x, y)` lies inside any lit Tōrō stone lantern's real raycast polygon.
 */
export function isPointInBrazierLight(
  point: Point2D,
  brazierPolygons: readonly BrazierLightPolygon[],
  screens: number = GARDEN_SCREENS
): boolean {
  const scaledPt: Point2D = { x: point.x, y: point.y * screens };
  for (const poly of brazierPolygons) {
    if (isPointInVisibilityPolygon(scaledPt, poly.points)) {
      return true;
    }
  }
  return false;
}

export type ReflectionLightTint = 'amber' | 'moon' | 'lightning' | 'sweep';

export interface PointReflectionState {
  lit: boolean;
  tint: ReflectionLightTint | null;
  intensity: number;
}

/**
 * Computes infinite-distance raycast reflection state for shiny/reflective targets (gems, coins,
 * mirrors, and uncovered eyes). Unlike diffuse light cones, specular reflections carry across
 * the entire garden whenever a straight ray from a lit Tōrō, Moonlight, Debug Sweep, or
 * Lightning reaches `(point.x, point.y * screens)` unobstructed (`!checkCollision`).
 * Light source color determines the reflected tint (`amber`, `moon`, `lightning`, `sweep`).
 */
export function getPointReflectionState(
  point: Point2D,
  brazierPolygons: readonly BrazierLightPolygon[],
  sweepPolygon: readonly Point2D[] | null | undefined,
  lightningActive: boolean,
  obstacleSegments: readonly ObstacleSegment[] = [],
  screens: number = GARDEN_SCREENS,
  heroPos: Point2D | null = null
): PointReflectionState {
  if (lightningActive) {
    return { lit: true, tint: 'lightning', intensity: 1.0 };
  }

  const scaledTarget: Point2D = { x: point.x, y: point.y * screens };

  // 1. Lit Tōrō stone lanterns: infinite-range unobstructed ray -> warm amber specular glint
  let bestBrazierIntensity = 0;
  for (const poly of brazierPolygons) {
    const insideCone = isPointInVisibilityPolygon(scaledTarget, poly.points);
    if (insideCone) {
      bestBrazierIntensity = Math.max(bestBrazierIntensity, 1.0);
      continue;
    }
    if (obstacleSegments.length === 0) {
      // Without segment blockers, check distance fallback
      continue;
    }
    const brazierScaled: Point2D = { x: poly.x, y: poly.y * screens };
    if (!checkCollision(brazierScaled, scaledTarget, obstacleSegments)) {
      bestBrazierIntensity = Math.max(bestBrazierIntensity, 0.82);
    }
  }
  if (bestBrazierIntensity > 0) {
    return { lit: true, tint: 'amber', intensity: bestBrazierIntensity };
  }

  // 2. Debug Quick Light Sweep: unobstructed ray from Hero
  if (sweepPolygon && sweepPolygon.length > 0) {
    if (isPointInVisibilityPolygon(scaledTarget, sweepPolygon)) {
      return { lit: true, tint: 'sweep', intensity: 0.95 };
    }
    if (heroPos && obstacleSegments.length > 0) {
      const heroScaled: Point2D = { x: heroPos.x, y: heroPos.y * screens };
      if (!checkCollision(heroScaled, scaledTarget, obstacleSegments)) {
        return { lit: true, tint: 'sweep', intensity: 0.8 };
      }
    }
  }

  // 3. Option 7A strict lighting: zero unlit ambient moonlight eye/gem reflections.
  return { lit: false, tint: null, intensity: 0 };
}

/**
 * Returns true if unscaled `(x, y)` catches any unobstructed specular reflection ray
 * (lit Tōrō at any distance, Debug Sweep, Moonlight, or Lightning).
 */
export function isPointIlluminatedForSparkle(
  point: Point2D,
  brazierPolygons: readonly BrazierLightPolygon[],
  sweepPolygon: readonly Point2D[] | null | undefined,
  lightningActive: boolean,
  screens: number = GARDEN_SCREENS,
  obstacleSegments: readonly ObstacleSegment[] = [],
  heroPos: Point2D | null = null
): boolean {
  return getPointReflectionState(
    point,
    brazierPolygons,
    sweepPolygon,
    lightningActive,
    obstacleSegments,
    screens,
    heroPos
  ).lit;
}

/**
 * Computes the current hide/peek state of a hidden ninja:
 * - Unified light-fleeing rule: ANY ninja caught inside direct Tōrō light or Quick Light Sweep
 *   ducks/flees from the beam (`ducked`).
 * - In darkness, ninjas stay hidden during their quiet post-scatter cooldown (`hideUntilMs`), then
 *   alternate between concealed cover (`hidden`) and brief comic peeks (`peeking`).
 */
export function getNinjaPeekPhase(
  ninjaId: string,
  spot: HidingSpotSpec,
  nowMs: number,
  hideUntilMs: number,
  inBrazierLight: boolean,
  peekDurationMs = 2200,
  hiddenDurationMs = 2400,
  inSweepLight = false,
  heroTooClose = false
): NinjaPeekPhase {
  if (inBrazierLight || inSweepLight) {
    return { state: 'ducked', progress: 0 };
  }

  if (heroTooClose) {
    return { state: 'hidden', progress: 0 };
  }

  if (nowMs < hideUntilMs) {
    return { state: 'hidden', progress: 0 };
  }

  let hash = 0;
  for (let i = 0; i < ninjaId.length; i++) {
    hash = (hash * 31 + ninjaId.charCodeAt(i)) >>> 0;
  }
  const cycleMs = Math.max(1200, peekDurationMs + hiddenDurationMs);
  const offset = (hash * 479) % cycleMs;
  const elapsedInCycle = (nowMs + offset) % cycleMs;

  if (elapsedInCycle < hiddenDurationMs) {
    return { state: 'hidden', progress: 0 };
  }
  const peekElapsed = elapsedInCycle - hiddenDurationMs;
  const progress = Math.sin((peekElapsed / Math.max(1, peekDurationMs)) * Math.PI);
  return { state: 'peeking', progress: Math.max(0, progress) };
}

/**
 * Computes whether a hidden ninja at `spot` can currently be caught by clicking:
 * - Ninjas illuminated by lit Tōrō light or Quick Light Sweep hide/flee and cannot be caught until dark.
 * - Unlit ninjas can be caught during their peek window once the player is dark-adapted.
 */
export function isNinjaCatchableAtSpot(
  spot: HidingSpotSpec,
  brazierPolygons: readonly BrazierLightPolygon[],
  adaptationMoves: number,
  requiredAdaptMoves: number,
  isPeekingNow: boolean,
  screens: number = GARDEN_SCREENS,
  inSweepLight = false
): boolean {
  const inLight = isPointInBrazierLight(spot, brazierPolygons, screens);
  if (inLight || inSweepLight) {
    return false;
  }
  return isPeekingNow && adaptationMoves >= requiredAdaptMoves;
}

/**
 * Computes reflective eye glint strength (`0..1`) strictly for creatures/ninjas lurking in DARKNESS (Option 7A):
 * - A creature/ninja directly inside a lit Tōrō cone or Quick Light Sweep has ZERO artificial eye glare (`0`).
 * - Ducked cover ninjas also show zero eyes (`0`).
 * - With zero lit lanterns, eyes NEVER glow unless an active storm lightning flash catches them (`lightningActive`).
 * - When a lit Tōrō casts an unobstructed ray onto an unlit hiding spot (`reflectionState?.lit`), eyes glint
 *   crisp amber when standing near light (`heroInLight`) or once dark-adapted (`isAdapted`).
 */
export function getNinjaEyeGlintStrength(
  spot: HidingSpotSpec,
  brazierPolygons: readonly BrazierLightPolygon[],
  adaptationMoves: number,
  requiredAdaptMoves: number,
  peekState: NinjaPeekState,
  screens: number = GARDEN_SCREENS,
  inSweepLight = false,
  reflectionState?: PointReflectionState | null,
  heroInLight = false,
  lightningActive = false
): number {
  const inDirectLight =
    inSweepLight ||
    peekState === 'exposed_light' ||
    isPointInBrazierLight(spot, brazierPolygons, screens);
  if (peekState === 'ducked' || inDirectLight) return 0;

  if (lightningActive || reflectionState?.tint === 'lightning') {
    return peekState === 'peeking' ? 0.94 : 0.48;
  }

  const ratio = requiredAdaptMoves <= 0 ? 1 : Math.min(1, adaptationMoves / requiredAdaptMoves);
  const isAdapted = !heroInLight && ratio >= 1;

  if (!reflectionState?.lit) {
    return 0;
  }

  if (peekState === 'peeking') {
    if (heroInLight || isAdapted) {
      return Math.max(0.76, reflectionState.intensity);
    }
    // Dazzled after stepping out of or extinguishing a light: blind until adapted
    return 0;
  }

  // Resting/hidden occasional subtle blink when catching an unobstructed lantern ray
  if (heroInLight && reflectionState.tint === 'amber') {
    return 0.54;
  }
  if (isAdapted) {
    return Math.max(0.36, Number((reflectionState.intensity * 0.52).toFixed(2)));
  }
  return 0;
}

/**
 * Computes deliberate garden walk duration (ms) proportional to vertical-scaled distance.
 */
export function computeGardenWalkDurationMs(
  from: Point2D,
  to: Point2D,
  screens: number = GARDEN_SCREENS
): number {
  const scaledDist = Math.hypot(to.x - from.x, (to.y - from.y) * screens);
  return Math.min(1350, Math.max(320, Math.round(scaledDist * 22)));
}

const GARDEN_STAND_CLEARANCE = 2.4;

const movementGeometryCache = new Map<number, { segments: readonly ObstacleSegment[]; polygons: Point2D[][] }>();

/** Movement blockers never change, and finding one stand point tests hundreds of candidates against them. */
function getMovementGeometry(screens: number) {
  let geometry = movementGeometryCache.get(screens);
  if (!geometry) {
    geometry = {
      segments: getNinjaGardenMovementSegments(screens),
      polygons: getNinjaGardenMovementPolygons(screens)
    };
    movementGeometryCache.set(screens, geometry);
  }
  return geometry;
}

function distPointToSegment(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-9 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/**
 * True when the hero can comfortably stand at `pt`: on walkable garden ground, outside every
 * statue/boulder/lantern blocker, and with enough clearance from movement segments that the
 * A* router (radius 2.2) can leave the spot again.
 */
export function isGardenStandable(pt: Point2D, screens: number = GARDEN_SCREENS): boolean {
  if (!isWalkableGardenGround(pt, { allowStairs: true, checkProps: true, screens })) return false;
  const sp = { x: pt.x, y: pt.y * screens };
  return getMovementGeometry(screens).segments.every(
    s => distPointToSegment(sp, s.a, s.b) >= GARDEN_STAND_CLEARANCE
  );
}

/**
 * Finds the nearest standable garden point around `target` (searching outward in scaled
 * space). Among equally-near candidates, prefers the one closest to `preferFrom` so the
 * hero stops on the near side of a statue instead of behind it.
 */
export function findNearestGardenStandPoint(
  target: Point2D,
  screens: number = GARDEN_SCREENS,
  preferFrom?: Point2D | null,
  maxRadius = 18
): Point2D | null {
  if (isGardenStandable(target, screens)) return { x: target.x, y: target.y };
  for (let r = 0.75; r <= maxRadius; r += 0.75) {
    let best: Point2D | null = null;
    let bestScore = Infinity;
    const steps = Math.max(12, Math.round(r * 6));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const cand = {
        x: Number((target.x + Math.cos(a) * r).toFixed(2)),
        y: Number((target.y + (Math.sin(a) * r) / screens).toFixed(2))
      };
      if (!isGardenStandable(cand, screens)) continue;
      const score = preferFrom
        ? Math.hypot(cand.x - preferFrom.x, (cand.y - preferFrom.y) * screens)
        : 0;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Computes an obstacle-respecting path through stairs and around retaining walls & the Koi Pond.
 */
export function computeGardenWalkPath(
  from: Point2D,
  to: Point2D,
  screens: number = GARDEN_SCREENS
): Point2D[] {
  const { segments: segs, polygons: polys } = getMovementGeometry(screens);
  const route = (start: Point2D, goal: Point2D) => findGlobalPath(
    { x: start.x, y: start.y * screens },
    { x: goal.x, y: goal.y * screens },
    segs,
    { width: 100, height: 100 * screens },
    polys,
    2.5,
    { radius: 2.2, maxIters: 25000, cornerClearance: 1.4 }
  );
  const toWorld = (pts: readonly Point2D[]) =>
    pts.map(p => ({ x: Number(p.x.toFixed(2)), y: Number((p.y / screens).toFixed(2)) }));

  let raw = route(from, to);
  if (raw.length > 0) return toWorld(raw);

  // Hero wedged inside/against a statue or lantern blocker: step out to the nearest
  // standable point first, then route from there.
  let escape: Point2D | null = null;
  if (!isGardenStandable(from, screens)) {
    escape = findNearestGardenStandPoint(from, screens, to, 10);
    if (escape) {
      raw = route(escape, to);
      if (raw.length > 0) return [escape, ...toWorld(raw)];
    }
  }

  // Goal sits inside a blocker / too close to one: stop at the nearest standable point.
  if (!isGardenStandable(to, screens)) {
    const start = escape ?? from;
    const goal = findNearestGardenStandPoint(to, screens, start);
    if (goal) {
      raw = route(start, goal);
      if (raw.length > 0) return escape ? [escape, ...toWorld(raw)] : toWorld(raw);
    }
  }

  return escape ? [escape] : [];
}

/**
 * Computes per-waypoint step durations for multi-segment garden paths at a uniform
 * speed so rounding tight corners stays fluid without corner hitches.
 */
export function computeGardenWaypointDurations(
  start: Point2D,
  waypoints: readonly Point2D[],
  screens: number = GARDEN_SCREENS
): number[] {
  if (waypoints.length === 0) return [];
  if (waypoints.length === 1) {
    return [computeGardenWalkDurationMs(start, waypoints[0], screens)];
  }
  const raw = waypoints.map((wp, idx) => {
    const prev = idx === 0 ? start : waypoints[idx - 1];
    const dist = Math.hypot(wp.x - prev.x, (wp.y - prev.y) * screens);
    return Math.max(90, Math.round(dist * 22));
  });
  const total = raw.reduce((a, b) => a + b, 0);
  const maxTotal = 1450;
  if (total <= maxTotal) return raw;
  const scale = maxTotal / total;
  return raw.map(d => Math.max(70, Math.round(d * scale)));
}

function truncatePathToScaledDistance(
  start: Point2D,
  waypoints: readonly Point2D[],
  maxScaledDist: number,
  screens: number
): Point2D {
  let prev = start;
  let remaining = maxScaledDist;
  for (const wp of waypoints) {
    const dx = wp.x - prev.x;
    const dyScaled = (wp.y - prev.y) * screens;
    const segLen = Math.hypot(dx, dyScaled);
    if (segLen >= remaining && segLen > 0.001) {
      const t = remaining / segLen;
      return {
        x: Number(Math.max(6.5, Math.min(93.5, prev.x + dx * t)).toFixed(2)),
        y: Number(Math.max(4.5, Math.min(96, prev.y + (dyScaled * t) / screens)).toFixed(2))
      };
    }
    remaining -= segLen;
    prev = wp;
  }
  return prev;
}

export function getGardenDarkReachRadius(
  heroPos: Point2D,
  brazierPolygons: readonly BrazierLightPolygon[],
  adaptationMoves: number,
  requiredAdaptMoves: number,
  screens: number = GARDEN_SCREENS
): number {
  const ratio = requiredAdaptMoves <= 0 ? 1 : Math.min(1, adaptationMoves / requiredAdaptMoves);
  const heroInLight = isPointInBrazierLight(heroPos, brazierPolygons, screens);
  return heroInLight || ratio === 0
    ? 30
    : ratio < 1
      ? 30 + ratio * 16
      : 54;
}

/**
 * Returns true if the player can currently see or reach `target` in the garden:
 * - Lit Tōrō lantern cones, Hero Quick Light Sweep, and Lightning flashes are always reachable.
 * - In unlit darkness, click reach scales from a close cautious radius (30) when dazzled,
 *   widening through adapting (30..46), up to 54 once night-vision adapted.
 */
export function isGardenPointClickable(
  target: Point2D,
  heroPos: Point2D,
  brazierPolygons: readonly BrazierLightPolygon[],
  sweepPolygon: readonly Point2D[] | null | undefined,
  adaptationMoves: number,
  requiredAdaptMoves: number,
  lightningActive: boolean,
  screens: number = GARDEN_SCREENS
): boolean {
  if (lightningActive) return true;
  if (isPointInBrazierLight(target, brazierPolygons, screens)) return true;
  if (sweepPolygon && sweepPolygon.length > 0 && isPointInVisibilityPolygon({ x: target.x, y: target.y * screens }, sweepPolygon)) {
    return true;
  }

  const scaledDist = Math.hypot(target.x - heroPos.x, (target.y - heroPos.y) * screens);
  const reachRadius = getGardenDarkReachRadius(heroPos, brazierPolygons, adaptationMoves, requiredAdaptMoves, screens);
  return scaledDist <= reachRadius;
}

/**
 * Option A darkness movement: when clicking deep into unseen darkness beyond the current
 * vision radius, take a cautious step toward `target` along a walkable stair-routing path
 * (never landing inside a retaining wall or the Koi Pond).
 */
export function clampGardenDarkStep(
  target: Point2D,
  heroPos: Point2D,
  brazierPolygons: readonly BrazierLightPolygon[],
  sweepPolygon: readonly Point2D[] | null | undefined,
  adaptationMoves: number,
  requiredAdaptMoves: number,
  lightningActive: boolean,
  screens: number = GARDEN_SCREENS
): { point: Point2D; clamped: boolean } {
  if (
    isGardenPointClickable(
      target,
      heroPos,
      brazierPolygons,
      sweepPolygon,
      adaptationMoves,
      requiredAdaptMoves,
      lightningActive,
      screens
    )
  ) {
    return { point: target, clamped: false };
  }

  const reachRadius = getGardenDarkReachRadius(heroPos, brazierPolygons, adaptationMoves, requiredAdaptMoves, screens);
  const stepScaled = reachRadius * 0.95;

  const routed = computeGardenWalkPath(heroPos, target, screens);
  if (routed.length > 0) {
    const stepped = truncatePathToScaledDistance(heroPos, routed, stepScaled, screens);
    if (isGardenStandable(stepped, screens)) {
      return { point: stepped, clamped: true };
    }
    const standNearby = findNearestGardenStandPoint(stepped, screens, heroPos, 8);
    if (standNearby) {
      return { point: standNearby, clamped: true };
    }
  }

  const dx = target.x - heroPos.x;
  const dyScaled = (target.y - heroPos.y) * screens;
  const dist = Math.hypot(dx, dyScaled);
  if (dist <= 0.001) {
    return { point: target, clamped: false };
  }

  // Fallback walk-back along ray until outside walls/pond/blockers
  for (const frac of [1, 0.8, 0.6, 0.4, 0.25]) {
    const t = (stepScaled * frac) / dist;
    const candidate = {
      x: Number(Math.max(6.5, Math.min(93.5, heroPos.x + dx * t)).toFixed(2)),
      y: Number(Math.max(4.5, Math.min(96, heroPos.y + (dyScaled * t) / screens)).toFixed(2))
    };
    if (isGardenStandable(candidate, screens)) {
      return { point: candidate, clamped: true };
    }
  }

  return {
    point: {
      x: Number(Math.max(6.5, Math.min(93.5, heroPos.x)).toFixed(2)),
      y: Number(Math.max(4.5, Math.min(96, heroPos.y)).toFixed(2))
    },
    clamped: true
  };
}

/**
 * Checks whether `pt` is completely clear of the visual rendered footprints of the Moon-Gate
 * Portal (plus Exit badge), tall garden statues/trees/obelisks, boulders/reeds, shrines,
 * gong, tea pavilion, Tōrō lanterns, buffalo herd, floor pickups, and wind foliage so caught
 * ninjas never sit behind or under another visual object.
 */
export function isPointClearOfGardenVisuals(
  pt: Point2D,
  screens: number = GARDEN_SCREENS
): boolean {
  const sy = pt.y * screens;

  // Moon-Gate Portal (20x20cqw centered at (50, 7.4)) + Exit badge right beneath it
  if (pt.x >= 36.5 && pt.x <= 63.5 && pt.y >= 2.0 && pt.y <= 13.5) {
    return false;
  }

  for (const prop of GARDEN_PROPS) {
    const py = prop.y * screens;
    if (
      Math.abs(pt.x - prop.x) < prop.widthCqw * 0.34 + 2.2 &&
      sy >= py - prop.heightCqw * 0.68 - 1.5 &&
      sy <= py + prop.heightCqw * 0.18 + 1.5
    ) {
      return false;
    }
  }

  for (const cover of LOW_COVER_PROPS) {
    const cy = cover.y * screens;
    if (Math.abs(pt.x - cover.x) < 6.8 && sy >= cy - 7.0 && sy <= cy + 3.6) {
      return false;
    }
  }

  for (const s of SANCTUARY_SPECS) {
    if (Math.hypot(pt.x - s.x, sy - s.y * screens) < 8.5) return false;
  }
  if (Math.hypot(pt.x - TEMPLE_GONG_POS.x, sy - TEMPLE_GONG_POS.y * screens) < 8.0) return false;
  if (Math.hypot(pt.x - TEA_PAVILION_CAMP.x, sy - TEA_PAVILION_CAMP.y * screens) < 9.5) return false;
  for (const b of GARDEN_BRAZIERS) {
    if (Math.hypot(pt.x - b.x, sy - b.y * screens) < 6.8) return false;
  }
  for (const b of WATER_BUFFALO_HERD) {
    if (Math.hypot(pt.x - b.x, sy - b.y * screens) < 6.8) return false;
  }
  for (const p of FLOOR_PICKUP_SPOTS) {
    if (Math.hypot(pt.x - p.x, sy - p.y * screens) < 5.6) return false;
  }
  for (const f of WIND_FOLIAGE) {
    if (Math.hypot(pt.x - f.x, sy - f.y * screens) < 5.6) return false;
  }

  return true;
}

/**
 * Places a caught ninja's meditation mat on flat walkable terrace ground beside their hiding
 * spot (~4.5–9.8 units away), strictly avoiding retaining walls, stairs, boulders, and Koi Pond water.
 */
export function pickNearbyMeditationPos(
  spot: HidingSpotSpec,
  occupied: readonly Point2D[]
): Point2D {
  const preferLeft = spot.peekSide === 'left';
  const preferRight = spot.peekSide === 'right';
  const candidateOffsets: readonly Point2D[] = preferLeft
    ? [
        { x: -5.0, y: 2.2 },
        { x: -4.2, y: 4.6 },
        { x: -6.0, y: -1.4 },
        { x: -4.5, y: -5.0 },
        { x: 0.0, y: -5.2 },
        { x: 0.0, y: 5.4 },
        { x: 5.0, y: 2.4 },
        { x: -7.5, y: 3.0 },
        { x: 4.5, y: 5.2 },
        { x: -6.0, y: -4.5 },
        { x: 5.5, y: -3.5 }
      ]
    : preferRight
      ? [
          { x: 5.0, y: 2.2 },
          { x: 4.2, y: 4.6 },
          { x: 6.0, y: -1.4 },
          { x: 4.5, y: -5.0 },
          { x: 0.0, y: -5.2 },
          { x: 0.0, y: 5.4 },
          { x: -5.0, y: 2.4 },
          { x: 7.5, y: 3.0 },
          { x: 9.6, y: 1.4 },
          { x: 9.8, y: 0.6 },
          { x: 10.2, y: 1.2 },
          { x: 10.0, y: 2.0 },
          { x: -4.5, y: 5.2 },
          { x: 6.0, y: -4.5 },
          { x: -5.5, y: -3.5 }
        ]
      : [
          { x: -8.2, y: 1.4 },
          { x: 8.2, y: 1.4 },
          { x: -7.5, y: -1.0 },
          { x: 7.5, y: -1.0 },
          { x: 0.0, y: 5.0 },
          { x: -4.8, y: 3.2 },
          { x: 4.8, y: 3.2 },
          { x: -5.8, y: -1.6 },
          { x: 5.8, y: -1.6 },
          { x: 0.0, y: 7.5 },
          { x: -7.2, y: 4.0 },
          { x: -5.5, y: -4.5 },
          { x: 5.5, y: -4.5 }
        ];

  const clampPt = (px: number, py: number): Point2D => ({
    x: Number(Math.max(9, Math.min(91, px)).toFixed(1)),
    y: Number(Math.max(6.5, Math.min(94, py)).toFixed(1))
  });

  const isValidSeat = (pt: Point2D, minOccupiedDist: number): boolean =>
    getGardenTerraceAtPoint(pt) === spot.terrace &&
    !isPointInBuffaloWallow(pt) &&
    isGardenStandable(pt, GARDEN_SCREENS) &&
    isWalkableGardenGround(pt, { allowStairs: false, checkProps: true }) &&
    isPointClearOfGardenVisuals(pt, GARDEN_SCREENS) &&
    !occupied.some(o => Math.hypot(o.x - pt.x, (o.y - pt.y) * GARDEN_SCREENS) < minOccupiedDist);

  for (const off of candidateOffsets) {
    const pt = clampPt(spot.x + off.x, spot.y + off.y);
    if (isValidSeat(pt, 6.5)) return pt;
  }

  for (const minDist of [6.5, 6.0]) {
    for (const rad of [5.8, 7.4, 9.0, 9.8, 10.3]) {
      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2;
        const pt = clampPt(spot.x + Math.cos(angle) * rad, spot.y + Math.sin(angle) * (rad * 0.65));
        if (isValidSeat(pt, minDist) && Math.hypot(pt.x - spot.x, pt.y - spot.y) <= 10.45) return pt;
      }
    }
  }

  for (const rad of [11.5, 13.5, 17, 22]) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const pt = clampPt(spot.x + Math.cos(angle) * rad, spot.y + (Math.sin(angle) * rad) / GARDEN_SCREENS);
      if (isValidSeat(pt, 6.5)) return pt;
    }
  }

  // Fallback keeping best available margin from scene objects on the terrace
  let bestPt: Point2D | null = null;
  let bestMinDist = -1;
  for (const rad of [6, 9, 13, 18, 24, 30]) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const pt = clampPt(spot.x + Math.cos(angle) * rad, spot.y + (Math.sin(angle) * rad) / GARDEN_SCREENS);
      if (
        getGardenTerraceAtPoint(pt) === spot.terrace &&
        !isPointInBuffaloWallow(pt) &&
        isGardenStandable(pt, GARDEN_SCREENS) &&
        isWalkableGardenGround(pt, { allowStairs: false, checkProps: true }) &&
        isPointClearOfGardenVisuals(pt, GARDEN_SCREENS)
      ) {
        const minD = occupied.reduce(
          (acc, o) => Math.min(acc, Math.hypot(o.x - pt.x, (o.y - pt.y) * GARDEN_SCREENS)),
          Infinity
        );
        if (minD > bestMinDist) {
          bestMinDist = minD;
          bestPt = pt;
        }
      }
    }
  }
  return bestPt ?? clampPt(spot.x, spot.y);
}

/**
 * Relocates any unfound ninjas caught inside `brazierPolygons` into unused unlit spots
 * (preferring their current terrace) and emits dramatic `light_flee` smoke-bomb ghosts at their old spots.
 */
export function fleeNinjasFromLight(
  unfoundNinjaIds: readonly string[],
  currentSlotMap: Record<string, string>,
  brazierPolygons: readonly BrazierLightPolygon[],
  seedKey: string | number,
  screens: number = GARDEN_SCREENS,
  nowMs: number = Date.now()
): { fledIds: string[]; nextSlotMap: Record<string, string>; vanishGhosts: NinjaVanishGhost[] } {
  const rng = createRNG(seedKey);
  const nextSlotMap: Record<string, string> = { ...currentSlotMap };
  const vanishGhosts: NinjaVanishGhost[] = [];
  const fledIds: string[] = [];

  const takenSpotIds = new Set<string>();
  const exposedNinjas: Array<{ ninjaId: string; oldSpot: HidingSpotSpec }> = [];

  for (const ninjaId of unfoundNinjaIds) {
    const spotId = currentSlotMap[ninjaId];
    const spot = HIDING_SPOTS.find(s => s.id === spotId);
    if (!spot) continue;
    if (isPointInBrazierLight(spot, brazierPolygons, screens)) {
      exposedNinjas.push({ ninjaId, oldSpot: spot });
    } else {
      takenSpotIds.add(spot.id);
    }
  }

  if (exposedNinjas.length === 0) {
    return { fledIds, nextSlotMap, vanishGhosts };
  }

  const unlitPool = shuffle(
    HIDING_SPOTS.filter(s => !isPointInBrazierLight(s, brazierPolygons, screens)),
    rng
  );
  const now = nowMs;

  for (const { ninjaId, oldSpot } of exposedNinjas) {
    const candidate =
      unlitPool.find(s => s.terrace === oldSpot.terrace && !takenSpotIds.has(s.id) && s.id !== oldSpot.id) ||
      unlitPool.find(s => !takenSpotIds.has(s.id) && s.id !== oldSpot.id) ||
      oldSpot;
    takenSpotIds.add(candidate.id);
    nextSlotMap[ninjaId] = candidate.id;
    fledIds.push(ninjaId);
    vanishGhosts.push({
      id: ninjaId,
      x: oldSpot.x,
      y: oldSpot.y,
      method: oldSpot.method,
      peekSide: oldSpot.peekSide,
      isShadow: oldSpot.kind === 'shadow',
      startedAt: now,
      reason: 'light_flee'
    });
  }

  return { fledIds, nextSlotMap, vanishGhosts };
}

/**
 * Sleight-of-hand scatter:
 * - Reassigns unfound ninjas to unused unlit spots **within their current terrace** (`spot.terrace`)
 *   whenever available, avoiding `excludeSpotIds` and lit Tōrō cones.
 * - Returns `vanishGhosts` at the **OLD** positions ("where they WERE") with NO destination lines.
 */
export function scatterHiddenNinjas(
  unfoundNinjaIds: readonly string[],
  currentSlotMap: Record<string, string>,
  brazierPolygons: readonly BrazierLightPolygon[],
  seedKey: string | number,
  excludeSpotIds: readonly string[] = [],
  screens: number = GARDEN_SCREENS,
  nowMs: number = Date.now()
): { nextSlotMap: Record<string, string>; vanishGhosts: NinjaVanishGhost[] } {
  const rng = createRNG(seedKey);
  const excluded = new Set(excludeSpotIds);
  const nextSlotMap: Record<string, string> = { ...currentSlotMap };
  const vanishGhosts: NinjaVanishGhost[] = [];

  const validSpots = HIDING_SPOTS.filter(spot => {
    if (excluded.has(spot.id)) return false;
    if (isPointInBrazierLight(spot, brazierPolygons, screens)) {
      return false;
    }
    return true;
  });

  const allPool = shuffle(validSpots.length >= unfoundNinjaIds.length ? validSpots : [...HIDING_SPOTS], rng);
  const taken = new Set<string>();
  const now = nowMs;

  for (const ninjaId of unfoundNinjaIds) {
    const oldSpotId = currentSlotMap[ninjaId];
    const oldSpot = HIDING_SPOTS.find(s => s.id === oldSpotId);
    const sameTerracePool = oldSpot
      ? allPool.filter(s => s.terrace === oldSpot.terrace)
      : allPool;

    const candidate =
      sameTerracePool.find(s => !taken.has(s.id) && s.id !== oldSpotId) ||
      sameTerracePool.find(s => !taken.has(s.id)) ||
      // Every dark spot on this terrace is claimed: stay put, unless another ninja just took that spot too.
      (oldSpot && !taken.has(oldSpot.id) ? oldSpot : undefined) ||
      allPool.find(s => !taken.has(s.id)) ||
      HIDING_SPOTS.find(s => !taken.has(s.id));

    if (!candidate) continue;
    taken.add(candidate.id);
    nextSlotMap[ninjaId] = candidate.id;

    if (oldSpot) {
      vanishGhosts.push({
        id: ninjaId,
        x: oldSpot.x,
        y: oldSpot.y,
        method: oldSpot.method,
        peekSide: oldSpot.peekSide,
        isShadow: oldSpot.kind === 'shadow',
        startedAt: now,
        reason: 'scatter'
      });
    }
  }

  return { nextSlotMap, vanishGhosts };
}

export function createInitialCritters(count: number, seedKey: string | number): NinjaCritterState[] {
  if (count <= 0) return [];
  const rng = createRNG(`${seedKey}_critters`);
  const shuffledPerches = shuffle([...CRITTER_PERCHES], rng);
  return shuffledPerches.slice(0, Math.min(count, shuffledPerches.length)).map((perch, idx) => ({
    id: `critter_${idx + 1}`,
    kind: perch.kind,
    perchId: perch.id
  }));
}

export function hopCritters(
  critters: readonly NinjaCritterState[],
  seedKey: string | number,
  onlyCritterId?: string,
  options?: { startled?: boolean; nowMs?: number }
): NinjaCritterState[] {
  if (critters.length === 0) return [];
  const rng = createRNG(seedKey);
  const occupied = new Set(critters.map(c => c.perchId));
  const startled = Boolean(options?.startled);
  const nowMs = options?.nowMs ?? Date.now();

  return critters.map(c => {
    if (onlyCritterId && c.id !== onlyCritterId) return c;
    const fromPerch = CRITTER_PERCHES.find(p => p.id === c.perchId);
    const sameKindPerches = shuffle(
      CRITTER_PERCHES.filter((p: CritterPerchSpec) => p.kind === c.kind && p.id !== c.perchId && !occupied.has(p.id)),
      rng
    );
    if (fromPerch && sameKindPerches.length > 1) {
      sameKindPerches.sort((a, b) => {
        const da = Math.hypot(a.x - fromPerch.x, (a.y - fromPerch.y) * GARDEN_SCREENS);
        const db = Math.hypot(b.x - fromPerch.x, (b.y - fromPerch.y) * GARDEN_SCREENS);
        return da - db;
      });
    }
    const fallback = shuffle(
      CRITTER_PERCHES.filter((p: CritterPerchSpec) => p.id !== c.perchId && !occupied.has(p.id)),
      rng
    );
    const target = sameKindPerches[0] || fallback[0];
    if (!target) return c;
    occupied.delete(c.perchId);
    occupied.add(target.id);
    const dist = fromPerch
      ? Math.hypot(target.x - fromPerch.x, (target.y - fromPerch.y) * GARDEN_SCREENS)
      : 30;
    const baseMs = startled ? 1750 : 2500;
    const moveDurationMs = Math.min(3400, Math.max(baseMs, Math.round(baseMs + dist * 16)));
    return {
      ...c,
      prevPerchId: c.perchId,
      perchId: target.id,
      kind: target.kind,
      moveStartedAt: nowMs,
      moveDurationMs,
      isStartled: startled
    };
  });
}

export interface NinjaGardenProgress {
  totalNinjas: number;
  foundNinjaCount: number;
  totalShrines: number;
  restoredShrineCount: number;
  totalCairnPhases: number;
  cairnCompletedPhases: number;
  isRaining: boolean;
  restorationProgress: number;
  sakuraProgress: number;
  koiRestored: boolean;
}

/**
 * Computes unified Ninja Stone Garden progression counts, Moon-Gate socket progress,
 * rain-stop threshold, and garden bloom factor (shared by both HUD and overlay layers).
 */
export function computeNinjaGardenProgress(
  puzzleEntities: readonly PuzzleEntity[],
  defeated: readonly string[],
  foundNinjaIds: readonly string[]
): NinjaGardenProgress {
  const ninjaEntities = puzzleEntities.filter(e => e.id.startsWith('ninja_'));
  const sanctuaryEntities = puzzleEntities.filter(e => e.id.startsWith('shrine_'));
  const goalEntity = puzzleEntities.find(e => e.isGoal || e.id === 'zen_cairn');

  const totalNinjas = ninjaEntities.length;
  const foundNinjaCount = ninjaEntities.filter(
    n => foundNinjaIds.includes(n.id) || defeated.includes(n.id)
  ).length;
  const totalShrines = sanctuaryEntities.length;
  const restoredShrineCount = sanctuaryEntities.filter(s => defeated.includes(s.id)).length;

  const totalCairnPhases = Math.max(
    1,
    goalEntity?.portalSections?.length || goalEntity?.maxPhases || Math.max(1, totalNinjas)
  );
  let cairnCompletedPhases = 0;
  if (goalEntity) {
    if (defeated.includes(goalEntity.id)) {
      cairnCompletedPhases = totalCairnPhases;
    } else if (goalEntity.portalSections && goalEntity.portalSections.length > 0) {
      cairnCompletedPhases = goalEntity.portalSections.filter(s =>
        defeated.includes(`${goalEntity.id}#sec${s.index}`)
      ).length;
    } else {
      for (let k = 1; k < totalCairnPhases; k++) {
        if (defeated.includes(`${goalEntity.id}#p${k}`)) cairnCompletedPhases = k;
        else break;
      }
    }
  }

  const isRaining = restoredShrineCount < Math.min(2, Math.max(1, totalShrines));
  const monolithLit = defeated.includes('shrine_monolith');
  const koiRestored = defeated.includes('shrine_koi_basin');
  const restorationProgress = Math.min(
    1,
    (cairnCompletedPhases / totalCairnPhases) * 0.45 +
      (restoredShrineCount / Math.max(1, totalShrines)) * 0.35 +
      (foundNinjaCount / Math.max(1, totalNinjas)) * 0.2
  );
  const sakuraProgress = monolithLit ? 1 : restorationProgress;

  return {
    totalNinjas,
    foundNinjaCount,
    totalShrines,
    restoredShrineCount,
    totalCairnPhases,
    cairnCompletedPhases,
    isRaining,
    restorationProgress,
    sakuraProgress,
    koiRestored
  };
}

export const DEFAULT_PORTAL_ORIENTATION: PortalStoneOrientation = {
  rotation: 0,
  flipped: false
};

/**
 * Rotates a Moon-Gate stone 90° clockwise on screen under CSS `rotate(Rdeg)`.
 */
export function rotatePortalOrientation(
  o: PortalStoneOrientation = DEFAULT_PORTAL_ORIENTATION
): PortalStoneOrientation {
  return {
    rotation: (((o.rotation || 0) + 90) % 360) as PortalStoneRotation,
    flipped: false
  };
}

export function getPortalOrientationTransform(o?: PortalStoneOrientation | null): string {
  const rot = o?.rotation ?? 0;
  return `rotate(${rot}deg)`;
}

export function isPortalSectionMatched(
  sec: PortalSectionSpec,
  placedItem?: string,
  orientation?: PortalStoneOrientation
): boolean {
  if (!placedItem || placedItem !== sec.requiredItem) return false;
  const rot = orientation?.rotation ?? 0;
  const flipped = Boolean(orientation?.flipped);
  return rot === (sec.targetRotation ?? 0) && flipped === Boolean(sec.targetFlipped);
}

export function isPortalSocketLitBySummit(
  socketLeftPct: number,
  litBraziers: readonly string[]
): { lit: boolean; direction: 'west' | 'east' | 'both' | 'none' } {
  const westLit = litBraziers.includes('toro_summit_west');
  const eastLit = litBraziers.includes('toro_summit_east');
  if (socketLeftPct < 45) {
    return { lit: westLit, direction: westLit ? 'west' : 'none' };
  }
  if (socketLeftPct > 55) {
    return { lit: eastLit, direction: eastLit ? 'east' : 'none' };
  }
  if (westLit && eastLit) return { lit: true, direction: 'both' };
  if (westLit) return { lit: true, direction: 'west' };
  if (eastLit) return { lit: true, direction: 'east' };
  return { lit: false, direction: 'none' };
}
