/**
 * Down the river. A mended raft sets off at once, and the ride (`raftRideEngine.ts`) goes on with the clock: steering,
 * ledges, and what one grabs after a crash. Ashore everything is the ordinary trading game.
 *
 * The solver takes nobody for a good pilot: for it every launch ends in a crash at the next ledge with all but the axe
 * lost. Whatever goes better can only help. Nobody gets stuck: things grow back, and after a while everyone who has
 * traded trades again.
 */
import { copyState, declareVictory, rejectWith, unchanged } from '../../engine/results.ts';
import type { ActionHandler, EngineEvent, GameState, LevelRules, StepResult } from '../../engine/types.ts';
import { homeIslandRules } from '../home_island/rules.ts';
import { rideCourse, type Pilot } from '../home_island/island/raftCourse.ts';
import { createRide, MAX_TIES, stepRide, tickRide, type RideEvent, type RideState } from '../home_island/island/raftRideEngine.ts';
import { KEPT, landingOfEntity, LANDINGS, raftId, shoreSpot } from './data.ts';

/** After this long somebody who has traded is ready to do so again. */
export const REST_MS = 60_000;
/** The ride is played in steps no longer than this, however slow the clock is. */
const RIDE_STEP_MS = 50;
const ROPE = 'rope';

/** The ride under way, or `null` ashore. */
export const rideOf = (state: GameState): RideState | null => (state.levelState.ride as RideState | null | undefined) ?? null;
/** At which of the `LANDINGS` the raft lies. */
export const landingOf = (state: GameState): number => Number(state.levelState.landing ?? 0);
const landingOfRaft = (entityId: string) => LANDINGS.findIndex((_, i) => raftId(i) === entityId);
const restingOf = (state: GameState) => (state.levelState.resting as Record<string, number> | undefined) ?? {};

/** The river is the same for everyone; how well one has to steer goes with the puzzle. */
const courseFor = ({ puzzle }: GameState) => {
  const steps = Number(puzzle.steps ?? 0);
  const pilot: Pilot = steps <= 12 ? 'easy' : steps < 16 ? 'normal' : 'hard';
  return rideCourse(pilot);
};

const tiesIn = (bag: readonly string[]) => Math.min(MAX_TIES, bag.filter((id) => id === ROPE).length);

/** The bag of the ride is the backpack, and a spare rope in it holds the raft together. */
const boarded = (state: GameState, ride: RideState): RideState =>
  ({ ...ride, bag: state.inventory, raft: { ...ride.raft, ties: tiesIn(state.inventory) } });

/** Takes over what the ride has become, and tells it in the engine's own events. */
function settle(state: GameState, ride: RideState, told: readonly RideEvent[]): StepResult {
  const s = copyState(state);
  const events: EngineEvent[] = [];
  let next: RideState | null = { ...ride, bag: [] };
  for (const event of told) {
    if (event.type === 'Got') {
      s.inventory.push(event.item);
      events.push({ type: 'ItemsGranted', entityId: 'river', item: event.item, count: 1 });
    } else if (event.type === 'RopeSnapped') {
      s.inventory.splice(s.inventory.indexOf(ROPE), 1);
      events.push({ type: 'ItemsConsumed', entityId: 'river', items: [ROPE] });
    } else if (event.type === 'Bumped') {
      if (event.item) {
        s.inventory.splice(s.inventory.indexOf(event.item), 1);
        events.push({ type: 'ItemsConsumed', entityId: 'river', items: [event.item] });
      }
    } else if (event.type === 'Crashed') {
      const lost = s.inventory.filter((id) => id !== KEPT);
      s.inventory = s.inventory.filter((id) => id === KEPT);
      events.push({ type: 'ItemsConsumed', entityId: 'river', items: lost });
    } else if (event.type === 'Ashore') {
      const landing = LANDINGS.findIndex((id) => id === event.camp);
      s.levelState.landing = landing;
      const to = { ...shoreSpot(landing), zone: 1 };
      s.hero = { ...s.hero, ...to };
      events.push({ type: 'HeroMoved', to, isCarried: true });
      next = null;
    } else if (event.type === 'Finished') {
      declareVictory(s, events, raftId(LANDINGS.length - 1), 'sea');
    }
    events.push({ type: 'LevelEvent', name: `ride${event.type}` });
  }
  s.levelState.ride = next;
  return { state: s, events, undoable: false };
}

function sail(state: GameState, dtMs: number): StepResult {
  let current = state;
  const events: EngineEvent[] = [];
  for (let left = dtMs; left > 0; left -= RIDE_STEP_MS) {
    const ride = rideOf(current);
    if (!ride || ride.phase === 'done') break;
    const { state: next, events: told } = tickRide(boarded(current, ride), Math.min(left, RIDE_STEP_MS), courseFor(state));
    const settled = settle(current, next, told);
    current = settled.state;
    events.push(...settled.events);
  }
  return { state: current, events, undoable: false };
}

const onRide = (play: (state: GameState, ride: RideState, action: Record<string, unknown>) => StepResult): ActionHandler =>
  (state, action) => {
    const ride = rideOf(state);
    return ride && ride.phase !== 'done' ? play(state, ride, action) : rejectWith(state, 'unsupported');
  };

const steerOrGrab = (state: GameState, ride: RideState, action: Record<string, unknown>): StepResult => {
  const asked = action.type === 'grab'
    ? { type: 'grab' as const, id: Number(action.id) }
    : { type: 'steer' as const, x: Number(action.x) || 0, y: Number(action.y) || 0 };
  const { state: next, events, rejected } = stepRide(boarded(state, ride), asked, courseFor(state));
  if (rejected) return rejectWith(state, rejected === 'bag_full' ? 'inventory_full' : 'on_cooldown');
  return settle(state, next, events);
};

/** Not steering at all: the raft breaks at the next ledge, and everything is gone. Below the last one is the sea. */
const skipRide = onRide((state, ride) => {
  if (ride.phase === 'crashed') return settle(state, ride, [{ type: 'Ashore', camp: ride.raft.camp }]);
  const { ledges, end } = courseFor(state);
  const ledge = ledges.findIndex((l) => l.s + l.height > ride.s);
  if (ledge < 0) return settle(state, { ...ride, phase: 'done', s: end }, [{ type: 'Finished' }]);
  return settle(state, ride, [{ type: 'Crashed', ledge }, { type: 'Ashore', camp: ledges[ledge].camp }]);
});

const RIDE_ACTIONS = new Set(['steer', 'grab', 'skipRide', 'heroAt']);

export const riverRideRules: LevelRules = {
  ...homeIslandRules,
  id: 'river_ride',
  zone2GatekeeperId: undefined,
  // Nobody guards anything here
  ignoresZones: true,

  initLevelState: (puzzle, level, init) => ({
    ...homeIslandRules.initLevelState!(puzzle, level, init),
    landing: init.landing ?? 0,
    ride: init.ride ?? null,
    resting: init.resting ?? {}
  }),

  /** A raft lies only where one was washed ashore. */
  isAbsent: (state, entity) => landingOfRaft(entity.id) >= 0 && (landingOfRaft(entity.id) !== landingOf(state) || rideOf(state) !== null),

  beforeAction: (state, action) => (rideOf(state) && !RIDE_ACTIONS.has(action.type) ? { reason: 'on_cooldown' } : null),

  canInteract(state, entity, level, options) {
    if (rideOf(state)) return { reason: 'on_cooldown' };
    // Nothing taken along survives the next ledge, so the solver stays at the landing it is at
    const isElsewhere = landingOfEntity(entity.id) !== landingOf(state);
    if (isElsewhere && (options?.abstract || landingOfRaft(entity.id) >= 0)) return { reason: 'on_cooldown', entityId: entity.id };
    return homeIslandRules.canInteract!(state, entity, level, options);
  },

  afterTrade({ state, entity, options }) {
    const at = landingOfRaft(entity.id);
    if (at < 0) return;
    if (options?.abstract) {
      state.inventory = [KEPT];
      state.levelState.landing = at + 1;
      // Whom one traded with upstream no longer matters
      state.defeated = state.defeated.filter((id) => landingOfRaft(id) >= 0);
      return;
    }
    const ride = createRide(LANDINGS[at], { built: true });
    state.levelState.ride = { ...stepRide(ride, { type: 'launch', camp: LANDINGS[at] }, courseFor(state)).state, bag: [] };
  },

  // The sea is reached by riding there.
  isVictory: () => false,
  victoryOutcome: () => 'sea',

  afterAction(before, action, result, ctx) {
    const after = homeIslandRules.afterAction!(before, action, result, ctx);
    if (ctx.options?.abstract || action.type !== 'interact') return after;
    const traded = after.events.flatMap((e) => (e.type === 'EntityDefeated' && landingOfRaft(e.entityId) < 0 ? [e.token] : []));
    if (traded.length === 0) return after;
    const state = copyState(after.state);
    const ready = state.clockMs + REST_MS;
    state.levelState.resting = { ...restingOf(state), ...Object.fromEntries(traded.map((id) => [id, ready])) };
    return { ...after, state };
  },

  tick(state, dtMs, ctx) {
    const grown = homeIslandRules.tick!(state, dtMs, ctx).state;
    const rested = Object.entries(restingOf(grown)).filter(([, at]) => at <= grown.clockMs).map(([id]) => id);
    if (rested.length === 0) return rideOf(grown) ? sail(grown, dtMs) : unchanged(grown);
    const s = copyState(grown);
    s.defeated = s.defeated.filter((id) => !rested.includes(id));
    s.levelState.resting = Object.fromEntries(Object.entries(restingOf(s)).filter(([id]) => !rested.includes(id)));
    const events: EngineEvent[] = rested.map((id) => ({ type: 'DefeatsRevoked', entityId: id, tokens: [id] }));
    const sailed = rideOf(s) ? sail(s, dtMs) : unchanged(s);
    return { ...sailed, events: [...events, ...sailed.events] };
  },

  actions: { steer: onRide(steerOrGrab), grab: onRide(steerOrGrab), skipRide },

  legalActions(state) {
    const ride = rideOf(state);
    if (!ride || ride.phase === 'done') return [];
    return [{ type: 'skipRide' }, ...(ride.busyMs > 0 ? [] : ride.spilled.map(({ id }) => ({ type: 'grab', id })))];
  },

  /** "Show Solution" crashes at every ledge, like the solver. */
  expandSolutionStep: (actions, entity) => (landingOfRaft(entity.id) >= 0 ? [...actions, { type: 'skipRide' }] : actions)
};
