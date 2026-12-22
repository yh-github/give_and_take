/**
 * Fish schools on the sea levels as deterministic state (docs/HEADLESS_ENGINE_PLAN.md §2.3): who swims where, when a
 * new one comes, what startles it and whether the hero catches it. `tick` moves the schedule on; a fish's position is
 * a pure function of its state and the clock (`getSchoolFishPosition`), so the View only draws it.
 *
 * All times are simulated (`GameState.clockMs`). The schools have their own random stream, so watching the fish never
 * changes what the boats offer.
 */
import { FISH_SPAWN_INTERVAL_MS } from '../../constants.ts';
import { copyState, rejectWith } from '../../engine/results.ts';
import { createRngState, nextRandom } from '../../engine/rng.ts';
import type { ActionHandler, EngineEvent, GameState, RngState, SeaConfig } from '../../engine/types.ts';
import { canFitInInventory } from '../../logic/rules.ts';
import {
  canDirectGrabFish,
  createSpookedFishState,
  findInterceptedFish,
  getSchoolFishPosition,
  shouldSpookFishFromPoint
} from '../../logic/underwater.ts';
import type { Point2D, SchoolFishState } from '../../types/index.ts';
import { reefKelpHabitats } from '../underwater/data.ts';

/** Entity id used in events for a school fish. */
export const SCHOOL_FISH_ID = 'school_fish';
/** Fish kept in the water at once. */
const MAX_FISH = 12;
/** A fish leaves the state this long after its swim ends. */
const FISH_LINGER_MS = 400;
export const KELP_COOLDOWN_MS = 2500;
/** The trench stays empty (and dark) this long after its lanternfish has gone. */
const TRENCH_GAP_MS = 6500;

type FishType = 'fish' | 'gold_fish' | 'blowfish';

/** The fish the hero swims after, from the tap until arrival. */
export interface FishChase {
  fish: SchoolFishState;
  /** `true`: close enough at the tap to grab it. `false`: it was startled and the swim is in vain. */
  inReach: boolean;
  /** The catch is settled by the timing-ring mini-game instead of by where the fish is on arrival. */
  ring: boolean;
}

export interface FishSchoolState {
  active: SchoolFishState[];
  nextId: number;
  /** `null` until the first tick fills the water. */
  nextSpawnAtMs: number | null;
  /** Trench: the lane of the next fish, and when the last one was still around. */
  lane: number;
  lastActiveMs: number;
  /** Kelp bed id → when it can be shaken again. */
  kelpReadyAtMs: Record<string, number>;
  chase: FishChase | null;
  rng: RngState | null;
}

export function fishSchoolOf(state: GameState): FishSchoolState | null {
  return (state.levelState.fish as FishSchoolState | undefined) ?? null;
}

export const INITIAL_FISH_SCHOOL: FishSchoolState = {
  active: [],
  nextId: 1,
  nextSpawnAtMs: null,
  lane: 0,
  lastActiveMs: 0,
  kelpReadyAtMs: {},
  chase: null,
  rng: null
};

const endOfSwim = (fish: SchoolFishState) => (fish.spawnTime ?? 0) + Math.round((fish.speed ?? 10) * 1000) + FISH_LINGER_MS;

const swimsOut = (type: string, isRight: boolean) =>
  type === 'blowfish' ? (isRight ? 128 : -28) : isRight ? 115 : -15;

/** Random draws from the school's own stream (`school` is a working copy). */
function drawFrom(school: FishSchoolState): () => number {
  return () => {
    const [value, rng] = nextRandom(school.rng!);
    school.rng = rng;
    return value;
  };
}

function reefFish(school: FishSchoolState, atMs: number, fixedType?: FishType, fixedY?: number): SchoolFishState {
  const random = drawFrom(school);
  let type = fixedType;
  if (!type) {
    const roll = random();
    type = roll < 0.48 ? 'fish' : roll < 0.8 ? 'gold_fish' : 'blowfish';
  }
  let y = fixedY;
  if (y === undefined) {
    if (type === 'fish') y = 18 + random() * 16;
    else if (type === 'gold_fish') y = 30 + random() * 22;
    else y = random() < 0.65 ? 76 + random() * 19 : 54 + random() * 22;
  }
  const speed = type === 'fish' ? 10 + random() * 5 : type === 'gold_fish' ? 9 + random() * 3 : 11 + random() * 3;
  const isRight = random() > 0.5;
  return {
    id: `fish_${school.nextId++}`,
    type,
    y,
    depth: 3,
    isRight,
    speed,
    spawnTime: atMs,
    startX: type === 'blowfish' ? (isRight ? -26 : 126) : isRight ? -12 : 112,
    endX: swimsOut(type, isRight),
    isSpooked: false,
    spookCount: 0
  };
}

/** The trench's lanternfish swims in from off screen on the left, turns around and leaves again, on two lanes. */
function trenchFish(school: FishSchoolState, atMs: number): SchoolFishState {
  const lane = school.lane++ % 2;
  const startY = lane === 0 ? 220 : 285;
  return {
    id: `fish_${school.nextId++}`,
    type: 'blowfish',
    y: startY,
    depth: 3,
    isRight: true,
    speed: 20 + drawFrom(school)() * 4,
    spawnTime: atMs,
    startX: -30,
    endX: -30,
    turnaroundX: 62,
    startY,
    endY: lane === 0 ? 305 : 360,
    isSpooked: false,
    spookCount: 0
  };
}

/** Moves the schools on to `state.clockMs` (`state` is a working copy). */
export function tickFish(state: GameState, sea: SeaConfig): void {
  const before = fishSchoolOf(state);
  if (!before || !sea.fishSchools) return;
  const now = state.clockMs;
  const isTrench = sea.fishSchools === 'trench';
  const isFirst = before.nextSpawnAtMs === null;
  if (!isFirst && now < before.nextSpawnAtMs! && !before.active.some(f => now >= endOfSwim(f))) return;

  const school: FishSchoolState = { ...before, rng: before.rng ?? createRngState(`fish:${state.seed ?? ''}`) };
  if (state.status !== 'playing') {
    // The game is over: no new fish, but the schedule keeps its beat (an undo can bring the game back).
    let next = school.nextSpawnAtMs ?? now;
    while (now >= next) next += FISH_SPAWN_INTERVAL_MS;
    state.levelState.fish = { ...school, nextSpawnAtMs: next, active: school.active.filter(f => now < endOfSwim(f)) };
    return;
  }
  if (isFirst) {
    school.active = isTrench
      ? [trenchFish(school, now)]
      : [
          ...school.active, // a kelp bed may have been shaken already
          reefFish(school, now, 'fish'),
          reefFish(school, now, 'fish'),
          reefFish(school, now, 'gold_fish'),
          reefFish(school, now, 'blowfish', 62),
          reefFish(school, now, 'blowfish', 88)
        ];
    school.lastActiveMs = now;
    school.nextSpawnAtMs = now + FISH_SPAWN_INTERVAL_MS;
  }
  while (now >= school.nextSpawnAtMs!) {
    const at: number = school.nextSpawnAtMs!;
    school.nextSpawnAtMs = at + FISH_SPAWN_INTERVAL_MS;
    if (isTrench) {
      for (const f of school.active) school.lastActiveMs = Math.max(school.lastActiveMs, Math.min(at, endOfSwim(f)));
      if (school.active.some(f => at < endOfSwim(f)) || at - school.lastActiveMs < TRENCH_GAP_MS) continue;
      school.active = [trenchFish(school, at)];
      school.lastActiveMs = at;
    } else {
      school.active = [...school.active.filter(f => at < endOfSwim(f)).slice(-(MAX_FISH - 1)), reefFish(school, at)];
    }
  }
  if (isTrench) {
    for (const f of school.active) school.lastActiveMs = Math.max(school.lastActiveMs, Math.min(now, endOfSwim(f)));
  }
  if (school.active.some(f => now >= endOfSwim(f))) school.active = school.active.filter(f => now < endOfSwim(f));
  state.levelState.fish = school;
}

const swimming = (school: FishSchoolState, fishId: unknown): SchoolFishState | undefined =>
  school.active.find(f => String(f.id) === String(fishId));

/** Startles `fish` (it darts off) in the working copy `state`, with the event that says where. */
function startle(state: GameState, fish: SchoolFishState, events: EngineEvent[]): void {
  const school = fishSchoolOf(state)!;
  const at = getSchoolFishPosition(fish, state.clockMs);
  const fleeing = createSpookedFishState(fish, state.clockMs);
  state.levelState.fish = { ...school, active: school.active.map(f => (f === fish ? fleeing : f)) };
  events.push({
    type: 'LevelEvent',
    name: 'fishSpooked',
    entityId: SCHOOL_FISH_ID,
    data: { fishId: fish.id, x: at.x, y: at.y, fleesRight: Boolean(fleeing.isRight) }
  });
}

/** The hero lands at `at` (in the working copy `state`): fish swimming into or right past that spot dart away. */
export function startleFishNear(state: GameState, at: Point2D, events: EngineEvent[]): void {
  const school = fishSchoolOf(state);
  if (!school) return;
  const isMerman = state.hero.form === 'merman';
  for (const fish of school.active) {
    if (shouldSpookFishFromPoint(fish, at, state.clockMs, isMerman)) startle(state, fish, events);
  }
}

/** `{ type: 'flushKelp', habitatId }`: shakes a kelp bed; its fish darts out into the open. */
export const flushKelp: ActionHandler = (state, action) => {
  const school = fishSchoolOf(state);
  const habitat = reefKelpHabitats.find(h => h.id === action.habitatId);
  if (!school || !habitat) return rejectWith(state, 'unknown_entity');
  const now = state.clockMs;
  if (now < (school.kelpReadyAtMs[habitat.id] ?? 0)) return rejectWith(state, 'on_cooldown', habitat.id);
  const type = habitat.fishType;
  const isRight = habitat.x < 50;
  const fish: SchoolFishState = {
    id: `kelp_fish_${school.nextId}`,
    type,
    y: Math.max(18, Math.min(type === 'blowfish' ? 95 : 62, habitat.y)),
    depth: 3,
    isRight,
    speed: type === 'gold_fish' ? 10 : 12,
    spawnTime: now,
    startX: habitat.x,
    endX: swimsOut(type, isRight),
    isSpooked: false,
    spookCount: 0
  };
  const s = copyState(state);
  s.levelState.fish = {
    ...school,
    nextId: school.nextId + 1,
    active: [...school.active.slice(-(MAX_FISH - 1)), fish],
    kelpReadyAtMs: { ...school.kelpReadyAtMs, [habitat.id]: now + KELP_COOLDOWN_MS }
  } satisfies FishSchoolState;
  return {
    state: s,
    events: [{ type: 'LevelEvent', name: 'kelpFlushed', entityId: habitat.id, data: { fishId: fish.id } }],
    undoable: false
  };
};

/**
 * `{ type: 'chaseFish', fishId, ring? }`: the hero sets out for a fish. Only one within arm's reach can be caught;
 * a distant one is startled and gets away. `ring`: the timing-ring mini-game decides instead. The swim ends with
 * `catchFish`.
 */
export const chaseFish: ActionHandler = (state, action) => {
  const school = fishSchoolOf(state);
  const fish = school && swimming(school, action.fishId);
  if (!school || !fish) return rejectWith(state, 'unknown_entity', SCHOOL_FISH_ID);
  if (!canFitInInventory(state.inventory, [], fish.type).fits) return rejectWith(state, 'inventory_full', SCHOOL_FISH_ID);
  const ring = Boolean(action.ring);
  const inReach = ring || canDirectGrabFish(fish, state.hero, state.clockMs, state.hero.form === 'merman');
  const s = copyState(state);
  const events: EngineEvent[] = [];
  if (!inReach) startle(s, fish, events);
  s.levelState.fish = { ...fishSchoolOf(s)!, chase: { fish, inReach, ring } } satisfies FishSchoolState;
  return { state: s, events, undoable: false };
};

/**
 * Ends the chase of `fishId` at `at`: `caught` is the fish in hand, or `null` when it got away. Returns `null` when
 * the hero is not after that fish. The caller moves the hero and hands out the fish.
 */
export function endChase(
  state: GameState,
  fishId: unknown,
  at: Point2D,
  reeledIn: boolean
): { caught: SchoolFishState | null; school: FishSchoolState } | null {
  const school = fishSchoolOf(state);
  const chase = school?.chase;
  if (!school || !chase || String(chase.fish.id) !== String(fishId)) return null;
  const done: FishSchoolState = { ...school, chase: null };
  if (chase.ring) {
    // The fish leaves the water either way: hooked, or off the line and gone.
    return { caught: reeledIn ? chase.fish : null, school: { ...done, active: withoutFish(school, fishId) } };
  }
  const live = chase.inReach ? swimming(school, fishId) : undefined;
  const caught = live ? findInterceptedFish([live], at, state.clockMs, state.hero.form === 'merman') : null;
  return { caught, school: done };
}

export const withoutFish = (school: FishSchoolState, fishId: unknown): SchoolFishState[] =>
  school.active.filter(f => String(f.id) !== String(fishId));
