/**
 * Time and shared rule helpers for Ninja Garden (docs/HEADLESS_ENGINE_PLAN.md Phase 5).
 *
 * Strictly pure: no React, DOM, timers, `Date.now()` or `Math.random()`. All randomness inside
 * `ninjaTick` draws from `GameState.rng` so replays are deterministic.
 */
import { copyState, unchanged } from '../../engine/results.ts';
import { nextRandom } from '../../engine/rng.ts';
import type {
  ActionContext,
  EngineEvent,
  GameState,
  HeroPos,
  LevelState,
  StepResult
} from '../../engine/types.ts';
import { createRNG } from '../../logic/rng.ts';
import type { ObstacleSegment, Point2D, PuzzleData } from '../../types/index.ts';
import { NINJA_GARDEN_CONFIG } from './config.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  getNinjaGardenObstacleSegments,
  type HidingSpotSpec
} from './data.ts';
import {
  computeBrazierLightPolygons,
  computeLightningFlashIntensity,
  computeNextLightningDelayMs,
  computeNinjaGardenProgress,
  computeSweepLightPolygon,
  createInitialCritters,
  generateLightningFlashProfile,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  hopCritters,
  isHeroTooCloseToSpot,
  isNinjaCatchableAtSpot,
  isPointInBrazierLight,
  type BrazierLightPolygon,
  type LightningFlashProfile,
  type NinjaCritterState,
  type NinjaPeekState,
  type ReflectionLightTint
} from './logic.ts';
import { resolveNinjaGardenSettings, type NinjaGardenSettings } from './presets.ts';
import { isPointInVisibilityPolygon } from '../../logic/visibility.ts';

// ─── Serializable module state types ────────────────────────────────────────────

export interface NinjaSweepState {
  activeUntilMs: number | null;
  cooldownUntilMs: number | null;
}

export interface NinjaGongState {
  rippleUntilMs: number | null;
  cooldownUntilMs: number | null;
}

export interface NinjaLightningState {
  nextStrikeMs: number;
  startedAtMs: number | null;
  activeUntilMs: number | null;
  profile: LightningFlashProfile | null;
}

export interface NinjaGlintInfo {
  ninjaId: string;
  spotId: string;
  peekState: NinjaPeekState;
  peekProgress: number;
  glintStrength: number;
  reflectionTint: ReflectionLightTint | null;
  catchable: boolean;
}

export type NinjaSpookReason = 'bright' | 'hidden' | 'adapting';

export interface NinjaCatchEvaluation {
  spotInLight: boolean;
  spotInSweep: boolean;
  isPeekingNow: boolean;
  nextAdapt: number;
  catchable: boolean;
  spookReason: NinjaSpookReason | null;
  approachPos: HeroPos;
  adaptHideDeltaMs: number;
}

// ─── Cached static obstacle segments ────────────────────────────────────────────

let cachedObstacleSegments: ObstacleSegment[] | null = null;

export function getGardenObstacleSegments(): ObstacleSegment[] {
  if (!cachedObstacleSegments) {
    cachedObstacleSegments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
  }
  return cachedObstacleSegments;
}

// ─── Shared rule helpers (used by both the engine and the View) ────────────────

export function getGardenSettings(state: Pick<GameState, 'settings' | 'puzzle'>): NinjaGardenSettings {
  const settingsObj =
    state.settings && Object.keys(state.settings).length > 0
      ? state.settings
      : ((state.puzzle.settings as Record<string, unknown> | undefined) ?? null);
  const targetSteps = Number(settingsObj?.targetSteps ?? state.puzzle.settings?.targetSteps ?? 5);
  return resolveNinjaGardenSettings(targetSteps, settingsObj as Record<string, unknown> | null);
}

/**
 * Computes the next eye dark-adaptation count after moving or toggling a lantern.
 * - Standing in lantern light resets to 0.
 * - Stepping out of (or extinguishing) lantern light starts eyes dazzled at 0.
 * - Otherwise advances by 1 up to `adaptMoves`.
 */
export function computeNextAdaptation(
  pos: Point2D,
  nextBraziers: readonly string[],
  prevAdaptation: number,
  adaptMoves: number,
  prevPos?: Point2D | null,
  prevBraziers?: readonly string[],
  obstacleSegments: readonly ObstacleSegment[] = getGardenObstacleSegments()
): number {
  const polys = computeBrazierLightPolygons(nextBraziers, obstacleSegments, GARDEN_SCREENS);
  if (isPointInBrazierLight(pos, polys, GARDEN_SCREENS)) {
    return 0;
  }
  if (prevPos && prevBraziers) {
    const prevPolys = computeBrazierLightPolygons(prevBraziers, obstacleSegments, GARDEN_SCREENS);
    if (isPointInBrazierLight(prevPos, prevPolys, GARDEN_SCREENS)) {
      return 0;
    }
  }
  return Math.min(adaptMoves, prevAdaptation + 1);
}

/**
 * Single rule evaluation for attempting to catch a hidden ninja at `spot`.
 * Used by both `attemptCatchNinja` (engine) and `handleCatchGardenNinja` (View).
 */
export function evaluateNinjaCatch(params: {
  ninjaId: string;
  spot: HidingSpotSpec;
  heroPos: Point2D;
  brazierPolys: readonly BrazierLightPolygon[];
  sweepActive: boolean;
  obstacleSegments?: readonly ObstacleSegment[];
  nowMs: number;
  hideUntilMs: number;
  adaptationMoves: number;
  settings: NinjaGardenSettings;
}): NinjaCatchEvaluation {
  const {
    ninjaId,
    spot,
    heroPos,
    brazierPolys,
    sweepActive,
    obstacleSegments = getGardenObstacleSegments(),
    nowMs,
    hideUntilMs,
    adaptationMoves,
    settings
  } = params;

  const spotInLight = isPointInBrazierLight(spot, brazierPolys, GARDEN_SCREENS);
  const sweepPolyNow = sweepActive
    ? computeSweepLightPolygon(heroPos, obstacleSegments, GARDEN_SCREENS)
    : null;
  const spotInSweep = Boolean(
    sweepPolyNow && isPointInVisibilityPolygon({ x: spot.x, y: spot.y * GARDEN_SCREENS }, sweepPolyNow)
  );
  const peekDurMs = settings.glintDurationMs + 1450;
  const heroTooClose = isHeroTooCloseToSpot(heroPos, spot, GARDEN_SCREENS);
  const peekPhase = getNinjaPeekPhase(
    ninjaId,
    spot,
    nowMs,
    hideUntilMs,
    spotInLight,
    peekDurMs,
    settings.glintIntervalMs,
    spotInSweep,
    heroTooClose
  );
  const peekGracePhase = getNinjaPeekPhase(
    ninjaId,
    spot,
    Math.max(0, nowMs - NINJA_GARDEN_CONFIG.peekGraceMs),
    hideUntilMs,
    spotInLight,
    peekDurMs,
    settings.glintIntervalMs,
    spotInSweep,
    heroTooClose
  );
  const isPeekingNow =
    peekPhase.state === 'peeking' ||
    peekPhase.state === 'exposed_light' ||
    peekGracePhase.state === 'peeking';

  const nextAdapt = spotInLight
    ? 0
    : Math.min(settings.adaptMoves, adaptationMoves + 1);

  const catchable = isNinjaCatchableAtSpot(
    spot,
    brazierPolys,
    nextAdapt,
    settings.adaptMoves,
    isPeekingNow,
    GARDEN_SCREENS,
    spotInSweep
  );

  const spookReason: NinjaSpookReason | null = catchable
    ? null
    : spot.kind === 'behind' && spotInLight
      ? 'bright'
      : !isPeekingNow
        ? 'hidden'
        : 'adapting';

  const approachX = Math.max(8, Math.min(92, spot.x + (spot.x > 50 ? -6.5 : 6.5)));
  return {
    spotInLight,
    spotInSweep,
    isPeekingNow,
    nextAdapt,
    catchable,
    spookReason,
    approachPos: { x: approachX, y: spot.y, zone: spot.zone },
    adaptHideDeltaMs: spookReason === 'adapting' ? NINJA_GARDEN_CONFIG.adaptSpookHideMs : 0
  };
}

// ─── State selectors ────────────────────────────────────────────────────────────

export function litBraziersOf(state: GameState): string[] {
  return Array.isArray(state.levelState.litBraziers)
    ? (state.levelState.litBraziers as string[])
    : [...DEFAULT_LIT_BRAZIERS];
}

export function hidingSlotsOf(state: GameState): Record<string, string> {
  const val = state.levelState.hidingSlots;
  return val && typeof val === 'object' ? (val as Record<string, string>) : {};
}

export function adaptationMovesOf(state: GameState): number {
  const val = state.levelState.adaptationMoves;
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function hideUntilOf(state: GameState): Record<string, number> {
  const val = state.levelState.hideUntil;
  return val && typeof val === 'object' ? (val as Record<string, number>) : {};
}

export function crittersOf(state: GameState): NinjaCritterState[] {
  return Array.isArray(state.levelState.critters) ? (state.levelState.critters as NinjaCritterState[]) : [];
}

export function sweepOf(state: GameState): NinjaSweepState {
  const val = state.levelState.sweep as Partial<NinjaSweepState> | undefined;
  return {
    activeUntilMs: typeof val?.activeUntilMs === 'number' ? val.activeUntilMs : null,
    cooldownUntilMs: typeof val?.cooldownUntilMs === 'number' ? val.cooldownUntilMs : null
  };
}

export function gongOf(state: GameState): NinjaGongState {
  const val = state.levelState.gong as Partial<NinjaGongState> | undefined;
  return {
    rippleUntilMs: typeof val?.rippleUntilMs === 'number' ? val.rippleUntilMs : null,
    cooldownUntilMs: typeof val?.cooldownUntilMs === 'number' ? val.cooldownUntilMs : null
  };
}

export function lightningOf(state: GameState): NinjaLightningState {
  const val = state.levelState.lightning as Partial<NinjaLightningState> | undefined;
  return {
    nextStrikeMs: typeof val?.nextStrikeMs === 'number' ? val.nextStrikeMs : NINJA_GARDEN_CONFIG.critterAutoHopIntervalMs,
    startedAtMs: typeof val?.startedAtMs === 'number' ? val.startedAtMs : null,
    activeUntilMs: typeof val?.activeUntilMs === 'number' ? val.activeUntilMs : null,
    profile: (val?.profile as LightningFlashProfile | null | undefined) ?? null
  };
}

export function scatterNonceOf(state: GameState): number {
  const val = state.levelState.scatterNonce;
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function isSweepActiveAt(sweep: NinjaSweepState, clockMs: number): boolean {
  return sweep.activeUntilMs !== null && clockMs < sweep.activeUntilMs;
}

export function isSweepCoolingDownAt(sweep: NinjaSweepState, clockMs: number): boolean {
  return sweep.cooldownUntilMs !== null && clockMs < sweep.cooldownUntilMs;
}

export function isGongCoolingDownAt(gong: NinjaGongState, clockMs: number): boolean {
  return gong.cooldownUntilMs !== null && clockMs < gong.cooldownUntilMs;
}

export function lightningIntensityAt(lightning: NinjaLightningState, clockMs: number): number {
  if (lightning.startedAtMs === null || lightning.activeUntilMs === null) return 0;
  if (clockMs < lightning.startedAtMs || clockMs >= lightning.activeUntilMs) return 0;
  return computeLightningFlashIntensity(clockMs - lightning.startedAtMs, lightning.profile);
}

/** Can the hero catch `ninjaId` at `spot` right now, and if not, why? (`attemptCatchNinja`, and the View's tap.) */
export function evaluateCatchNow(state: GameState, ninjaId: string, spot: HidingSpotSpec): NinjaCatchEvaluation {
  return evaluateNinjaCatch({
    ninjaId,
    spot,
    heroPos: state.hero,
    brazierPolys: brazierLightOf(litBraziersOf(state)),
    sweepActive: isSweepActiveAt(sweepOf(state), state.clockMs),
    nowMs: state.clockMs,
    hideUntilMs: hideUntilOf(state)[ninjaId] || 0,
    adaptationMoves: adaptationMovesOf(state),
    settings: getGardenSettings(state)
  });
}

/** Pure selector returning live peek, reflection glint, and catchability state for every unfound ninja. */
export function selectNinjaGlints(state: GameState): NinjaGlintInfo[] {
  const settings = getGardenSettings(state);
  const foundIds = Array.isArray(state.levelState.ninjaFoundIds)
    ? (state.levelState.ninjaFoundIds as string[])
    : [];
  const slots = hidingSlotsOf(state);
  const hideUntil = hideUntilOf(state);
  const litBraziers = litBraziersOf(state);
  const adaptation = adaptationMovesOf(state);
  const sweep = sweepOf(state);
  const lightning = lightningOf(state);
  const segments = getGardenObstacleSegments();
  const brazierPolys = computeBrazierLightPolygons(litBraziers, segments, GARDEN_SCREENS);
  const sweepActive = isSweepActiveAt(sweep, state.clockMs);
  const sweepPoly = sweepActive ? computeSweepLightPolygon(state.hero, segments, GARDEN_SCREENS) : null;
  const lightningActive = lightning.activeUntilMs !== null && state.clockMs < lightning.activeUntilMs;
  const heroInLight = isPointInBrazierLight(state.hero, brazierPolys, GARDEN_SCREENS);
  const peekDurMs = settings.glintDurationMs + 1450;

  const out: NinjaGlintInfo[] = [];
  for (const ent of state.puzzle.puzzleEntities) {
    if (!ent.id.startsWith('ninja_')) continue;
    if (foundIds.includes(ent.id) || state.defeated.includes(ent.id)) continue;
    const spotId = slots[ent.id] || (typeof ent.hidingSpotId === 'string' ? ent.hidingSpotId : '');
    const spot = HIDING_SPOTS.find(s => s.id === spotId);
    if (!spot) continue;
    const inBrazierLight = isPointInBrazierLight(spot, brazierPolys, GARDEN_SCREENS);
    const inSweepLight = Boolean(
      sweepPoly && isPointInVisibilityPolygon({ x: spot.x, y: spot.y * GARDEN_SCREENS }, sweepPoly)
    );
    const heroTooClose = isHeroTooCloseToSpot(state.hero, spot, GARDEN_SCREENS);
    const peek = getNinjaPeekPhase(
      ent.id,
      spot,
      state.clockMs,
      hideUntil[ent.id] || 0,
      inBrazierLight,
      peekDurMs,
      settings.glintIntervalMs,
      inSweepLight,
      heroTooClose
    );
    const reflection = getPointReflectionState(
      spot,
      brazierPolys,
      sweepPoly,
      lightningActive,
      segments,
      GARDEN_SCREENS,
      state.hero
    );
    const glintStrength = getNinjaEyeGlintStrength(
      spot,
      brazierPolys,
      adaptation,
      settings.adaptMoves,
      peek.state,
      GARDEN_SCREENS,
      inSweepLight,
      reflection,
      heroInLight,
      lightningActive
    );
    const catchable = isNinjaCatchableAtSpot(
      spot,
      brazierPolys,
      adaptation,
      settings.adaptMoves,
      peek.state === 'peeking' || peek.state === 'exposed_light',
      GARDEN_SCREENS,
      inSweepLight
    );
    out.push({
      ninjaId: ent.id,
      spotId: spot.id,
      peekState: peek.state,
      peekProgress: peek.progress,
      glintStrength,
      reflectionTint: reflection.tint,
      catchable
    });
  }
  return out;
}

// ─── Initialization ─────────────────────────────────────────────────────────────

function defaultHidingSlots(puzzle: PuzzleData): Record<string, string> {
  const slots: Record<string, string> = {};
  for (const e of puzzle.puzzleEntities) {
    if (e.id.startsWith('ninja_') && typeof e.hidingSpotId === 'string') {
      slots[e.id] = e.hidingSpotId;
    }
  }
  return slots;
}

export function initialNinjaTimeState(puzzle: PuzzleData, init: LevelState): LevelState {
  const seed = puzzle.seed || 'ng';
  const settingsObj = (puzzle.settings as Record<string, unknown> | undefined) ?? null;
  const ngSet = resolveNinjaGardenSettings(Number(settingsObj?.targetSteps ?? 5), settingsObj);
  const foundIds = Array.isArray(init.ninjaFoundIds) ? (init.ninjaFoundIds as string[]) : [];

  const providedSlots =
    init.hidingSlots && typeof init.hidingSlots === 'object' ? (init.hidingSlots as Record<string, string>) : null;
  const hidingSlots =
    providedSlots && Object.keys(providedSlots).length > 0
      ? { ...defaultHidingSlots(puzzle), ...providedSlots }
      : defaultHidingSlots(puzzle);

  const litBraziers = Array.isArray(init.litBraziers)
    ? [...(init.litBraziers as string[])]
    : [...DEFAULT_LIT_BRAZIERS];

  const adaptationMoves = typeof init.adaptationMoves === 'number' ? init.adaptationMoves : 0;

  const hideUntil: Record<string, number> =
    init.hideUntil && typeof init.hideUntil === 'object'
      ? { ...(init.hideUntil as Record<string, number>) }
      : {};

  const critters: NinjaCritterState[] = Array.isArray(init.critters)
    ? (init.critters as NinjaCritterState[]).map(c => ({ ...c }))
    : createInitialCritters(ngSet.critterCount, seed);

  const sweepIn = init.sweep as Partial<NinjaSweepState> | undefined;
  const sweep: NinjaSweepState = {
    activeUntilMs: typeof sweepIn?.activeUntilMs === 'number' ? sweepIn.activeUntilMs : null,
    cooldownUntilMs: typeof sweepIn?.cooldownUntilMs === 'number' ? sweepIn.cooldownUntilMs : null
  };

  const gongIn = init.gong as Partial<NinjaGongState> | undefined;
  const gong: NinjaGongState = {
    rippleUntilMs: typeof gongIn?.rippleUntilMs === 'number' ? gongIn.rippleUntilMs : null,
    cooldownUntilMs: typeof gongIn?.cooldownUntilMs === 'number' ? gongIn.cooldownUntilMs : null
  };

  const lightningIn = init.lightning as Partial<NinjaLightningState> | undefined;
  let lightning: NinjaLightningState;
  if (lightningIn && typeof lightningIn.nextStrikeMs === 'number') {
    lightning = {
      nextStrikeMs: lightningIn.nextStrikeMs,
      startedAtMs: typeof lightningIn.startedAtMs === 'number' ? lightningIn.startedAtMs : null,
      activeUntilMs: typeof lightningIn.activeUntilMs === 'number' ? lightningIn.activeUntilMs : null,
      profile: (lightningIn.profile as LightningFlashProfile | null | undefined) ?? null
    };
  } else {
    const progress = computeNinjaGardenProgress(puzzle.puzzleEntities, [], foundIds);
    const stormRng = createRNG(`${seed}_storm`);
    lightning = {
      nextStrikeMs: computeNextLightningDelayMs(progress.isRaining, stormRng),
      startedAtMs: null,
      activeUntilMs: null,
      profile: null
    };
  }

  const passiveAdaptNextMs =
    typeof init.passiveAdaptNextMs === 'number' || init.passiveAdaptNextMs === null
      ? (init.passiveAdaptNextMs as number | null)
      : null;

  const critterNextHopMs =
    typeof init.critterNextHopMs === 'number'
      ? init.critterNextHopMs
      : NINJA_GARDEN_CONFIG.critterAutoHopIntervalMs;

  const scatterNonce = typeof init.scatterNonce === 'number' ? init.scatterNonce : 0;

  return {
    hidingSlots,
    litBraziers,
    adaptationMoves,
    hideUntil,
    critters,
    sweep,
    gong,
    lightning,
    passiveAdaptNextMs,
    critterNextHopMs,
    scatterNonce
  };
}

// ─── Simulated clock tick ───────────────────────────────────────────────────────

const MAX_TICK_ITERATIONS = 100;

/** Light polygons of the last lantern set: `ninjaTick` runs many times a second and the set rarely changes. */
let lastBrazierLight: { key: string; polys: BrazierLightPolygon[] } | null = null;

function brazierLightOf(litBraziers: readonly string[]): BrazierLightPolygon[] {
  const key = litBraziers.join('|');
  if (lastBrazierLight?.key !== key) {
    lastBrazierLight = { key, polys: computeBrazierLightPolygons(litBraziers, getGardenObstacleSegments(), GARDEN_SCREENS) };
  }
  return lastBrazierLight.polys;
}

/** `resumeSaved`: a new clock; ninjas and critters return to their first places and nothing is cooling down. */
export function resumeSavedGarden(state: GameState): GameState {
  const { litBraziers, adaptationMoves, ninjaFoundIds } = state.levelState;
  return {
    ...state,
    clockMs: 0,
    levelState: {
      ...state.levelState,
      ...initialNinjaTimeState(state.puzzle, { litBraziers, adaptationMoves, ninjaFoundIds }),
      heroWalking: false,
      offerPending: false
    }
  };
}

/** `resumeUndone`: hiding spots, critters and eyes return to that step; the storm and the clock go on. */
export function resumeUndoneGarden(restored: GameState, current: GameState): GameState {
  const { lightning, critterNextHopMs, scatterNonce } = current.levelState;
  return {
    ...restored,
    clockMs: current.clockMs,
    rng: { ...current.rng },
    levelState: {
      ...restored.levelState,
      critters: crittersOf(restored).map(({ id, kind, perchId }) => ({ id, kind, perchId })),
      hideUntil: {},
      sweep: { activeUntilMs: null, cooldownUntilMs: null },
      gong: { rippleUntilMs: null, cooldownUntilMs: null },
      passiveAdaptNextMs: null,
      heroWalking: false,
      offerPending: false,
      lightning,
      critterNextHopMs,
      scatterNonce
    }
  };
}

export function ninjaTick(state: GameState, dtMs: number, _ctx: ActionContext): StepResult {
  if (dtMs <= 0) return unchanged(state);
  // After a win only what is already running ends; nothing new starts.
  const playing = state.status === 'playing';
  const clockMs = state.clockMs;
  const prevClockMs = Math.max(0, clockMs - dtMs);

  let s: GameState | null = null;
  const ensureCopy = (): GameState => {
    if (!s) s = copyState(state);
    return s;
  };
  const events: EngineEvent[] = [];

  // 1. Sweep expiry
  const sweep = sweepOf(state);
  if (
    (sweep.activeUntilMs !== null && clockMs >= sweep.activeUntilMs) ||
    (sweep.cooldownUntilMs !== null && clockMs >= sweep.cooldownUntilMs)
  ) {
    const nextSweep: NinjaSweepState = { ...sweep };
    if (nextSweep.activeUntilMs !== null && clockMs >= nextSweep.activeUntilMs) {
      nextSweep.activeUntilMs = null;
      events.push({ type: 'LevelEvent', name: 'sweepEnded' });
    }
    if (nextSweep.cooldownUntilMs !== null && clockMs >= nextSweep.cooldownUntilMs) {
      nextSweep.cooldownUntilMs = null;
      events.push({ type: 'LevelEvent', name: 'sweepReady' });
    }
    ensureCopy().levelState.sweep = nextSweep;
  }

  // 2. Gong expiry
  const gong = gongOf(state);
  if (
    (gong.rippleUntilMs !== null && clockMs >= gong.rippleUntilMs) ||
    (gong.cooldownUntilMs !== null && clockMs >= gong.cooldownUntilMs)
  ) {
    const nextGong: NinjaGongState = { ...gong };
    if (nextGong.rippleUntilMs !== null && clockMs >= nextGong.rippleUntilMs) {
      nextGong.rippleUntilMs = null;
    }
    if (nextGong.cooldownUntilMs !== null && clockMs >= nextGong.cooldownUntilMs) {
      nextGong.cooldownUntilMs = null;
      events.push({ type: 'LevelEvent', name: 'gongReady' });
    }
    ensureCopy().levelState.gong = nextGong;
  }

  // 3. Passive dark adaptation
  const settings = getGardenSettings(state);
  const litBraziers = litBraziersOf(state);
  const inLight = isPointInBrazierLight(state.hero, brazierLightOf(litBraziers), GARDEN_SCREENS);
  let adapt = adaptationMovesOf(state);
  const prevPassiveNext =
    typeof state.levelState.passiveAdaptNextMs === 'number'
      ? state.levelState.passiveAdaptNextMs
      : null;

  // `heroWalking` (`heroPace`): the View is still animating the walk (the engine's own moves are instant).
  if (!playing || inLight || adapt >= settings.adaptMoves || state.levelState.heroWalking) {
    if (prevPassiveNext !== null) {
      ensureCopy().levelState.passiveAdaptNextMs = null;
    }
  } else {
    let nextAdaptAt = prevPassiveNext ?? prevClockMs + NINJA_GARDEN_CONFIG.passiveAdaptIntervalMs;
    let iters = 0;
    while (nextAdaptAt <= clockMs && adapt < settings.adaptMoves && iters < MAX_TICK_ITERATIONS) {
      const from = adapt;
      adapt += 1;
      events.push({ type: 'LevelEvent', name: 'adaptationChanged', data: { from, to: adapt } });
      nextAdaptAt += NINJA_GARDEN_CONFIG.passiveAdaptIntervalMs;
      iters += 1;
    }
    const storedNext = adapt >= settings.adaptMoves ? null : nextAdaptAt;
    if (adapt !== adaptationMovesOf(state) || storedNext !== prevPassiveNext) {
      const target = ensureCopy();
      target.levelState.adaptationMoves = adapt;
      target.levelState.passiveAdaptNextMs = storedNext;
    }
  }

  // 4. Autonomous critter hops
  const origCritters = crittersOf(state);
  let critters = origCritters;
  let scatterNonce = scatterNonceOf(state);
  let critterNextHopMs =
    typeof state.levelState.critterNextHopMs === 'number'
      ? state.levelState.critterNextHopMs
      : NINJA_GARDEN_CONFIG.critterAutoHopIntervalMs;
  if (playing && !state.levelState.offerPending && critters.length > 0 && clockMs >= critterNextHopMs) {
    let iters = 0;
    while (clockMs >= critterNextHopMs && iters < MAX_TICK_ITERATIONS) {
      scatterNonce += 1;
      const picked = critters[scatterNonce % critters.length];
      critters = hopCritters(critters, `critter_auto_${scatterNonce}`, picked.id, {
        startled: false,
        nowMs: critterNextHopMs
      });
      events.push({
        type: 'LevelEvent',
        name: 'critterHopped',
        entityId: picked.id,
        data: { startled: false }
      });
      critterNextHopMs += NINJA_GARDEN_CONFIG.critterAutoHopIntervalMs;
      iters += 1;
    }
    const target = ensureCopy();
    target.levelState.critters = critters;
    target.levelState.scatterNonce = scatterNonce;
    target.levelState.critterNextHopMs = critterNextHopMs;
  }

  // 5. Storm lightning (deterministic via GameState.rng)
  const lightning = lightningOf(state);
  if (
    (lightning.activeUntilMs !== null && clockMs >= lightning.activeUntilMs) ||
    (playing && lightning.activeUntilMs === null && clockMs >= lightning.nextStrikeMs)
  ) {
    const target = ensureCopy();
    const nextLightning: NinjaLightningState = { ...lightning };
    const foundIds = Array.isArray(target.levelState.ninjaFoundIds)
      ? (target.levelState.ninjaFoundIds as string[])
      : [];
    const progress = computeNinjaGardenProgress(target.puzzle.puzzleEntities, target.defeated, foundIds);
    const draw = () => {
      const [val, nextRng] = nextRandom(target.rng);
      target.rng = nextRng;
      return val;
    };

    let iters = 0;
    while (iters < MAX_TICK_ITERATIONS) {
      if (nextLightning.activeUntilMs !== null && clockMs >= nextLightning.activeUntilMs) {
        const endedAt = nextLightning.activeUntilMs;
        nextLightning.startedAtMs = null;
        nextLightning.activeUntilMs = null;
        nextLightning.profile = null;
        nextLightning.nextStrikeMs = endedAt + computeNextLightningDelayMs(progress.isRaining, draw);
        events.push({ type: 'LevelEvent', name: 'lightningEnded' });
        iters += 1;
      } else if (playing && nextLightning.activeUntilMs === null && clockMs >= nextLightning.nextStrikeMs) {
        const startedAt = nextLightning.nextStrikeMs;
        const profile = generateLightningFlashProfile(draw);
        nextLightning.startedAtMs = startedAt;
        nextLightning.activeUntilMs = startedAt + profile.totalDurationMs;
        nextLightning.profile = profile;
        events.push({
          type: 'LevelEvent',
          name: 'lightningStarted',
          data: { totalDurationMs: profile.totalDurationMs }
        });
        // Scotopic photostress: bright flash knocks eye adaptation down 1 step when in darkness.
        const currentAdapt = typeof target.levelState.adaptationMoves === 'number'
          ? target.levelState.adaptationMoves
          : adapt;
        if (!inLight && currentAdapt > 0) {
          target.levelState.adaptationMoves = currentAdapt - 1;
          target.levelState.passiveAdaptNextMs = startedAt + NINJA_GARDEN_CONFIG.passiveAdaptIntervalMs;
          events.push({
            type: 'LevelEvent',
            name: 'adaptationChanged',
            data: { from: currentAdapt, to: currentAdapt - 1 }
          });
        }
        iters += 1;
      } else {
        break;
      }
    }
    target.levelState.lightning = nextLightning;
  }

  // 6. Prune expired hideUntil entries
  const hideUntil = hideUntilOf(state);
  const hideKeys = Object.keys(hideUntil);
  if (hideKeys.some(k => hideUntil[k] <= clockMs)) {
    const pruned: Record<string, number> = {};
    for (const k of hideKeys) {
      if (hideUntil[k] > clockMs) pruned[k] = hideUntil[k];
    }
    ensureCopy().levelState.hideUntil = pruned;
  }

  if (!s) return unchanged(state);
  return { state: s, events, undoable: false };
}
