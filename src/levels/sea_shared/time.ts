/**
 * Time on the sea levels (docs/HEADLESS_ENGINE_PLAN.md §2.3): the dolphin shuttle and the roaming surface boats as
 * deterministic functions of the simulated clock (`GameState.clockMs`) and the state's RNG, advanced by `tick`.
 *
 * The View ticks this same state (`useGameClock`) and draws the dolphin and the boats from it.
 */
import { BOAT_SPAWN_INTERVAL_MS } from '../../constants.ts';
import { copyState, unchanged } from '../../engine/results.ts';
import { nextRandom } from '../../engine/rng.ts';
import type {
  Action,
  ActionContext,
  ActionHandler,
  EngineEvent,
  GameState,
  HeroPos,
  InteractAction,
  LevelState,
  RngState,
  SeaConfig,
  StepResult
} from '../../engine/types.ts';
import { getBoatReqFishForTrinket, getMaxAir } from '../../logic/underwater.ts';
import type { PuzzleData } from '../../types/index.ts';
import { INITIAL_FISH_SCHOOL, fishSchoolOf, tickFish, type FishSchoolState } from './fish.ts';

// ─── Dolphin shuttle ────────────────────────────────────────────────────────────

export const DOLPHIN_SURFACE_Y = 22;
export const DOLPHIN_DEEP_Y = 58;
export const DOLPHIN_DIVE_MS = 1500;
export const DOLPHIN_RISE_MS = 1400;
/** Where a rider gets off: in the deep, or at the surface (which refills air). */
export const DOLPHIN_DEEP_STOP: HeroPos = { x: 50, y: 58, zone: 2 };
export const DOLPHIN_SURFACE_STOP: HeroPos = { x: 50, y: 20, zone: 1 };

export type DolphinPhase = 'surface' | 'diving' | 'deep' | 'rising';

export interface DolphinState {
  phase: DolphinPhase;
  /** Depth when the current move started, and when (simulated ms). */
  fromY: number;
  startedAtMs: number;
  /** The hero rides along (gets off where the move ends). */
  carriesHero: boolean;
}

/** The dolphin's ease-in-out-cubic swim curve (`progress` 0..1). */
export function dolphinEase(progress: number): number {
  return progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
}

const dolphinTarget = (phase: DolphinPhase) => (phase === 'diving' || phase === 'deep' ? DOLPHIN_DEEP_Y : DOLPHIN_SURFACE_Y);
const dolphinDuration = (phase: DolphinPhase) => (phase === 'diving' ? DOLPHIN_DIVE_MS : DOLPHIN_RISE_MS);

/** The dolphin's depth at `clockMs`. */
export function dolphinDepthAt(dolphin: DolphinState, clockMs: number): number {
  if (dolphin.phase === 'surface' || dolphin.phase === 'deep') return dolphinTarget(dolphin.phase);
  const progress = Math.min(1, Math.max(0, (clockMs - dolphin.startedAtMs) / dolphinDuration(dolphin.phase)));
  return dolphin.fromY + (dolphinTarget(dolphin.phase) - dolphin.fromY) * dolphinEase(progress);
}

export function dolphinOf(state: GameState): DolphinState | null {
  return (state.levelState.dolphin as DolphinState | undefined) ?? null;
}

/** The dolphin's entity id (`sea_shared/rules.ts` `DOLPHIN_ID`). */
const DOLPHIN_ENTITY_ID = 'dolphin_1';

const INITIAL_DOLPHIN: DolphinState = { phase: 'surface', fromY: DOLPHIN_SURFACE_Y, startedAtMs: 0, carriesHero: false };

/** Where the dolphin is heading (its stop when it waits). */
export function dolphinTargetY(dolphin: DolphinState): number {
  return dolphinTarget(dolphin.phase);
}

/**
 * The dolphin as saves name it (`dolphinState`, `dolphinYPos`). Saves from before the engine ran the dolphin have
 * the true position only there.
 */
const SAVED_PHASES: Record<string, DolphinPhase> = {
  idle_surface: 'surface',
  diving: 'diving',
  idle_deep: 'deep',
  rising: 'rising'
};

export function savedDolphinName(dolphin: DolphinState | null): string {
  return Object.keys(SAVED_PHASES).find(name => SAVED_PHASES[name] === dolphin?.phase) ?? 'idle_surface';
}

export function dolphinFromSave(name: string | undefined, yPos: number | undefined, clockMs: number): DolphinState {
  const phase = SAVED_PHASES[name ?? ''] ?? 'surface';
  const fromY = typeof yPos === 'number' && (phase === 'diving' || phase === 'rising') ? yPos : dolphinTarget(phase);
  // The dolphin only ever dives with the hero on its back.
  return { phase, fromY, startedAtMs: clockMs, carriesHero: phase === 'diving' };
}

/** `{ type: 'sendDolphinUp' }`: a dolphin waiting in the deep swims back up alone (the hero went elsewhere). */
export const sendDolphinUp: ActionHandler = state => {
  const dolphin = dolphinOf(state);
  if (dolphin?.phase !== 'deep') return unchanged(state);
  const s = copyState(state);
  s.levelState.dolphin = { phase: 'rising', fromY: DOLPHIN_DEEP_Y, startedAtMs: state.clockMs, carriesHero: false };
  return { state: s, events: [], undoable: false };
};

/**
 * After an action: the dolphin ride starts (down from the surface, or back up from the deep), and any other
 * swim sends a waiting deep dolphin back up alone.
 */
export function startDolphinRide(before: GameState, action: Action, result: StepResult): StepResult {
  const dolphin = dolphinOf(result.state);
  if (!dolphin) return result;
  const ride = result.events.some(e => e.type === 'LevelEvent' && e.name === 'dolphinRide');
  const moved = result.events.some(e => e.type === 'HeroMoved');
  let next: DolphinState | null = null;
  const now = result.state.clockMs;
  const y = dolphinDepthAt(dolphin, now);
  if (ride) {
    const goUp = dolphin.phase === 'deep' || y > 40;
    next = { phase: goUp ? 'rising' : 'diving', fromY: y, startedAtMs: now, carriesHero: true };
  } else if (moved && dolphin.phase === 'deep' && (action as Partial<InteractAction>).entityId !== DOLPHIN_ENTITY_ID) {
    next = { phase: 'rising', fromY: y, startedAtMs: now, carriesHero: false };
  }
  if (!next) return result;
  const state = result.state === before ? copyState(before) : { ...result.state, levelState: { ...result.state.levelState } };
  state.levelState.dolphin = next;
  return { ...result, state };
}

function tickDolphin(state: GameState, events: EngineEvent[], level: ActionContext['level']): void {
  const dolphin = dolphinOf(state);
  if (!dolphin || (dolphin.phase !== 'diving' && dolphin.phase !== 'rising')) return;
  if (state.clockMs - dolphin.startedAtMs < dolphinDuration(dolphin.phase)) return;
  const arrivedDeep = dolphin.phase === 'diving';
  state.levelState.dolphin = {
    phase: arrivedDeep ? 'deep' : 'surface',
    fromY: dolphinTarget(dolphin.phase),
    startedAtMs: state.clockMs,
    carriesHero: false
  };
  events.push({ type: 'LevelEvent', name: 'dolphinArrived', data: { deep: arrivedDeep } });
  if (!dolphin.carriesHero) return;
  const stop = arrivedDeep ? DOLPHIN_DEEP_STOP : DOLPHIN_SURFACE_STOP;
  state.hero = { ...state.hero, ...stop };
  events.push({ type: 'HeroMoved', to: { ...stop } });
  if (!arrivedDeep) {
    // Surfacing with the dolphin refills air.
    const from = typeof state.levelState.air === 'number' ? state.levelState.air : getMaxAir(level);
    state.levelState.air = getMaxAir(level);
    if (from !== state.levelState.air) events.push({ type: 'AirChanged', from, to: getMaxAir(level), reason: 'refill' });
  }
}

// ─── Roaming boats ──────────────────────────────────────────────────────────────

export const BOAT_FIRST_SPAWN_MS = 400;
export const BOAT_LIFETIME_MS = 20000;
/** How many boats can be on the water at once (older ones sail off). */
export const MAX_BOATS = 4;

export interface BoatState {
  id: number;
  spawnedAtMs: number;
  offeredItem: string;
  reqItem: string;
  /** Sails left to right (near lane) or right to left (far lane). */
  isRight: boolean;
}

export interface BoatScheduleState {
  spawnCount: number;
  nextSpawnAtMs: number;
  requiredBag: string[];
  junkBag: string[];
  active: BoatState[];
}

/** What the puzzle's boats can offer: the trinkets the puzzle needs, plus harmless extras. */
export function boatPlanOf(puzzle: Pick<PuzzleData, 'boatOfferedItems' | 'boatOfferedItem' | 'safeBoatItems' | 'boatTradeMap'>) {
  const required =
    Array.isArray(puzzle.boatOfferedItems) && puzzle.boatOfferedItems.length > 0
      ? [...puzzle.boatOfferedItems]
      : [puzzle.boatOfferedItem || 'comb'];
  const junk =
    Array.isArray(puzzle.safeBoatItems) && puzzle.safeBoatItems.length > 0
      ? puzzle.safeBoatItems.filter(id => !required.includes(id))
      : [];
  return { required, junk, cycleLen: required.length + (junk.length > 0 ? 1 : 0), tradeMap: puzzle.boatTradeMap || {} };
}

/** The fish a boat asks for its trinket. */
export function boatReqFor(puzzle: Pick<PuzzleData, 'boatTradeMap'>, offeredItem: string): string {
  return (puzzle.boatTradeMap || {})[offeredItem] || getBoatReqFishForTrinket(offeredItem);
}

/**
 * What the `spawnIndex`-th boat offers (0-based, counted before this boat). Every cycle sails the required
 * trinkets (preferring ones the player still lacks) and, when the puzzle has extras, one extra.
 * `draw` takes the next item from the required / extras shuffle bag.
 */
export function pickBoatOffer(
  puzzle: Pick<PuzzleData, 'puzzleEntities' | 'boatOfferedItems' | 'boatOfferedItem' | 'safeBoatItems' | 'boatTradeMap'>,
  spawnIndex: number,
  inventory: readonly string[],
  defeated: readonly string[],
  draw: (bag: 'required' | 'junk') => string
): { offeredItem: string; reqItem: string; isRight: boolean } {
  const plan = boatPlanOf(puzzle);
  const posInCycle = spawnIndex % plan.cycleLen;
  const isPrimary = plan.junk.length === 0 || posInCycle < plan.required.length;
  const count = spawnIndex + 1;
  let offeredItem: string;
  if (isPrimary) {
    const invCounts: Record<string, number> = {};
    inventory.forEach(id => { invCounts[id] = (invCounts[id] || 0) + 1; });
    const neededCounts: Record<string, number> = {};
    puzzle.puzzleEntities
      .filter(e => !defeated.includes(e.id))
      .forEach(ent => (ent.requires || []).forEach(req => { neededCounts[req] = (neededCounts[req] || 0) + 1; }));
    const stillNeeded = plan.required.filter(id => (neededCounts[id] || 0) > (invCounts[id] || 0));
    offeredItem =
      stillNeeded.length > 0 && stillNeeded.length < plan.required.length
        ? stillNeeded[count % stillNeeded.length]
        : draw('required');
  } else {
    offeredItem = draw('junk');
  }
  return { offeredItem, reqItem: boatReqFor(puzzle, offeredItem), isRight: count % 2 === 1 };
}

/** A boat's x at `clockMs` (it crosses from one side to the other in `BOAT_LIFETIME_MS`). */
export function boatXAt(boat: Pick<BoatState, 'isRight'>, elapsedMs: number): number {
  const progress = Math.min(1, Math.max(0, elapsedMs / BOAT_LIFETIME_MS));
  return boat.isRight ? -20 + progress * 140 : 120 - progress * 140;
}

function shuffled(items: readonly string[], rng: RngState): [string[], RngState] {
  const out = [...items];
  let r = rng;
  for (let i = out.length - 1; i > 0; i--) {
    const [v, next] = nextRandom(r);
    r = next;
    const j = Math.floor(v * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, r];
}

export function boatsOf(state: GameState): BoatScheduleState | null {
  return (state.levelState.boats as BoatScheduleState | undefined) ?? null;
}

function tickBoats(state: GameState, events: EngineEvent[]): void {
  let boats = boatsOf(state);
  if (!boats) return;
  const now = state.clockMs;
  const alive = boats.active.filter(b => now - b.spawnedAtMs < BOAT_LIFETIME_MS);
  if (alive.length === boats.active.length && now < boats.nextSpawnAtMs) return;
  if (state.status !== 'playing') {
    // The game is over: no new boats, but the schedule keeps its beat (an undo can bring the game back).
    let next = boats.nextSpawnAtMs;
    while (now >= next) next += BOAT_SPAWN_INTERVAL_MS;
    state.levelState.boats = { ...boats, active: alive, nextSpawnAtMs: next };
    return;
  }
  boats = { ...boats, active: alive, requiredBag: [...boats.requiredBag], junkBag: [...boats.junkBag] };
  const plan = boatPlanOf(state.puzzle);
  while (now >= boats.nextSpawnAtMs) {
    const at: number = boats.nextSpawnAtMs;
    const current: BoatScheduleState = boats;
    const offer = pickBoatOffer(state.puzzle, current.spawnCount, state.inventory, state.defeated, bag => {
      const key = bag === 'required' ? 'requiredBag' : 'junkBag';
      if (current[key].length === 0) {
        const [fresh, rng] = shuffled(bag === 'required' ? plan.required : plan.junk, state.rng);
        state.rng = rng;
        current[key] = fresh;
      }
      return current[key].pop() as string;
    });
    const boat: BoatState = { id: current.spawnCount + 1, spawnedAtMs: at, ...offer };
    boats = {
      ...current,
      spawnCount: current.spawnCount + 1,
      nextSpawnAtMs: at + BOAT_SPAWN_INTERVAL_MS,
      active: [...current.active.slice(-(MAX_BOATS - 1)), boat].filter(b => now - b.spawnedAtMs < BOAT_LIFETIME_MS)
    };
    events.push({ type: 'LevelEvent', name: 'boatSpawned', data: { ...boat } });
  }
  state.levelState.boats = boats;
}

/** The boat with `boatId` on the water at the state's clock, if any. */
export function findBoat(state: GameState, boatId: unknown): BoatState | null {
  const boats = boatsOf(state);
  if (!boats || typeof boatId !== 'number') return null;
  return boats.active.find(b => b.id === boatId && state.clockMs - b.spawnedAtMs < BOAT_LIFETIME_MS) ?? null;
}

// ─── Module wiring ──────────────────────────────────────────────────────────────

/** The time-based part of a new game's level state. */
export function initialSeaTimeState(sea: SeaConfig, init: LevelState): LevelState {
  const out: LevelState = {};
  if (sea.hasDolphin) out.dolphin = (init.dolphin as DolphinState | undefined) ?? { ...INITIAL_DOLPHIN };
  if (sea.fishSchools) out.fish = (init.fish as FishSchoolState | undefined) ?? INITIAL_FISH_SCHOOL;
  if (sea.hasBoats) {
    out.boats =
      (init.boats as BoatScheduleState | undefined) ??
      ({ spawnCount: 0, nextSpawnAtMs: BOAT_FIRST_SPAWN_MS, requiredBag: [], junkBag: [], active: [] } satisfies BoatScheduleState);
  }
  return out;
}

/** `resumeSaved` for the sea levels: a new clock, new boats and new fish; the dolphin goes on where it was. */
export function resumeSavedSea(state: GameState, sea: SeaConfig): GameState {
  const dolphin = dolphinOf(state);
  const { boats: _boats, fish: _fish, ...levelState } = state.levelState;
  return {
    ...state,
    clockMs: 0,
    levelState: {
      ...levelState,
      outOfAir: null,
      ...initialSeaTimeState(
        sea,
        dolphin ? { dolphin: { ...dolphin, startedAtMs: dolphin.startedAtMs - state.clockMs } } : {}
      )
    }
  };
}

/** `resumeUndone` for the sea levels: boats and fish go on; the dolphin returns to where it was at that step. */
export function resumeUndoneSea(restored: GameState, current: GameState): GameState {
  const dolphin = dolphinOf(restored);
  const fish = fishSchoolOf(current);
  return {
    ...restored,
    clockMs: current.clockMs,
    rng: { ...current.rng },
    levelState: {
      ...restored.levelState,
      ...(current.levelState.boats ? { boats: current.levelState.boats } : {}),
      ...(fish ? { fish: { ...fish, chase: null } } : {}),
      ...(dolphin
        ? { dolphin: { ...dolphin, startedAtMs: dolphin.startedAtMs + current.clockMs - restored.clockMs } }
        : {})
    }
  };
}

/** `tick` for the sea levels: the dolphin shuttle, the boats and the fish move on with the simulated clock. */
export function seaTick(state: GameState, _dtMs: number, ctx: ActionContext, sea: SeaConfig): StepResult {
  if (!sea.hasDolphin && !sea.hasBoats && !sea.fishSchools) return { state, events: [], undoable: false };
  const s = copyState(state);
  const events: EngineEvent[] = [];
  if (sea.hasDolphin) tickDolphin(s, events, ctx.level);
  if (sea.hasBoats) tickBoats(s, events);
  if (sea.fishSchools) tickFish(s, sea);
  return { state: s, events, undoable: false };
}
