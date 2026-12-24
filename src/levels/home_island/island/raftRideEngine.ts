/**
 * The raft ride, without a screen: steering, ledges, crashes, what floats away, and mending the raft on the bank.
 * Plain state in, plain state out; `RaftLayer.tsx` draws it. The design is in `docs/RIVER_ISLAND_LEVEL_PLAN.md`.
 *
 * Missing the smooth water at a ledge is a crash, unless a spare rope tied to the raft takes the blow. The great
 * falls are a crash for everyone. A crash costs time and goods, never the game: the axe stays on the belt, and wood
 * and rope can be had again at every camp.
 */
import { canFitInInventory } from '../../../logic/rules.ts';

export interface RideSample {
  s: number;
  /** Unit vector to the right-hand bank, as seen on the screen. */
  nx: number;
  ny: number;
  half: number;
  bend: number;
  onFall: boolean;
}

export interface RideLedge {
  s: number;
  height: number;
  /** Where the smooth water is, -1 left bank .. 1 right bank. Null: there is none, everyone crashes. */
  gap: number | null;
  /** The first one only shakes the raft. */
  lesson: boolean;
  /** Where one is washed ashore. */
  camp: string;
}

export interface RideCourse {
  samples: readonly RideSample[];
  ledges: readonly RideLedge[];
  /** Where a raft from each camp enters the river. */
  launches: Readonly<Record<string, number>>;
  goods: readonly { id: string; s: number; across: number; item: string }[];
  rocks: readonly { s: number; across: number; r: number }[];
  /** How far from the middle of the smooth water still counts, in half river widths. */
  gapHalf: number;
  /** Pace on the last stretch before a ledge, as a share of the usual one. */
  aimPace: number;
  end: number;
}

export interface Spilled { id: number; item: string; leftMs: number; totalMs: number }

export interface RideState {
  phase: 'ashore' | 'riding' | 'crashed' | 'done';
  bag: string[];
  raft: { camp: string; built: boolean; ties: number };
  s: number;
  across: number;
  drift: number;
  steer: { x: number; y: number };
  ridingMs: number;
  picked: string[];
  spilled: Spilled[];
  /** The hero is busy swimming after something. */
  busyMs: number;
  crashes: number;
}

export type RideAction =
  | { type: 'gather'; camp: string; item: 'wood' | 'flower' }
  | { type: 'trade'; camp: string }
  | { type: 'mend'; camp: string }
  | { type: 'launch'; camp: string }
  /** A direction on the screen; (0, 0) lets the raft drift. */
  | { type: 'steer'; x: number; y: number }
  | { type: 'grab'; id: number };

export type RideEvent =
  | { type: 'Got'; item: string }
  | { type: 'Built' }
  | { type: 'RopeTied'; ties: number }
  | { type: 'Launched' }
  | { type: 'CleanLanding' }
  | { type: 'Shaken' }
  /** Ran into a rock. What lay loose on the raft may be gone. */
  | { type: 'Bumped'; item: string | null }
  | { type: 'RopeSnapped'; ties: number }
  | { type: 'Crashed'; ledge: number }
  | { type: 'Lost'; item: string }
  | { type: 'Ashore'; camp: string }
  | { type: 'Finished' };

export type RideRejection = 'wrong_phase' | 'bag_full' | 'needs_axe' | 'needs_trade_goods' | 'needs_wood' | 'needs_rope' | 'no_raft_here' | 'raft_full' | 'busy' | 'gone';

export interface RideResult { state: RideState; events: RideEvent[]; rejected?: RideRejection }

export const MAX_TIES = 2;
const RAFT_HALF = 46;
/** What a rock does: throws the raft aside, and slows it down as if it had just set off. */
const [BUMP_DRIFT, BUMP_MS] = [1.7, 500];
const PACE = 300;
const FALL_PACE = 620;
const GRAB_MS = 850;
/** What the rope trader takes. Both grow back, so there is always a way to more rope. */
const TRADE_GOODS = ['flower', 'apple'];
/** How long things stay within reach after a crash. Rope soaks through first; logs float well. */
const AFLOAT_MS: Record<string, number> = { rope: 2600, wood: 5200 };
const OTHERS_AFLOAT_MS = 3900;

export function createRide(camp: string, { bag = ['axe'], built = false }: { bag?: string[]; built?: boolean } = {}): RideState {
  return {
    phase: 'ashore', bag: [...bag], raft: { camp, built, ties: 0 }, s: 0, across: 0, drift: 0, steer: { x: 0, y: 0 },
    ridingMs: 0, picked: [], spilled: [], busyMs: 0, crashes: 0
  };
}

export function sampleAt({ samples }: RideCourse, s: number): RideSample {
  let [lo, hi] = [0, samples.length - 1];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s < s) lo = mid + 1;
    else hi = mid;
  }
  return samples[lo];
}

const without = (bag: readonly string[], item: string) => {
  const i = bag.indexOf(item);
  return i < 0 ? [...bag] : [...bag.slice(0, i), ...bag.slice(i + 1)];
};

export function stepRide(state: RideState, action: RideAction, course: RideCourse): RideResult {
  const no = (rejected: RideRejection): RideResult => ({ state, events: [], rejected });
  const { bag, raft } = state;

  if (action.type === 'steer') {
    return state.phase === 'riding' ? { state: { ...state, steer: { x: action.x, y: action.y } }, events: [] } : no('wrong_phase');
  }
  if (action.type === 'grab') {
    if (state.phase !== 'crashed') return no('wrong_phase');
    if (state.busyMs > 0) return no('busy');
    const thing = state.spilled.find((p) => p.id === action.id);
    if (!thing) return no('gone');
    if (!canFitInInventory(bag, [], thing.item).fits) return no('bag_full');
    return {
      state: { ...state, bag: [...bag, thing.item], spilled: state.spilled.filter((p) => p !== thing), busyMs: GRAB_MS },
      events: [{ type: 'Got', item: thing.item }]
    };
  }

  if (state.phase !== 'ashore') return no('wrong_phase');
  if (action.type === 'gather') {
    if (action.item === 'wood' && !bag.includes('axe')) return no('needs_axe');
    if (!canFitInInventory(bag, [], action.item).fits) return no('bag_full');
    return { state: { ...state, bag: [...bag, action.item] }, events: [{ type: 'Got', item: action.item }] };
  }
  if (action.type === 'trade') {
    const pay = TRADE_GOODS.find((item) => bag.includes(item));
    if (!pay) return no('needs_trade_goods');
    if (!canFitInInventory(bag, [pay], 'rope').fits) return no('bag_full');
    return { state: { ...state, bag: [...without(bag, pay), 'rope'] }, events: [{ type: 'Got', item: 'rope' }] };
  }
  if (action.camp !== raft.camp) return no('no_raft_here');
  if (action.type === 'mend') {
    if (!raft.built) {
      if (!bag.includes('wood')) return no('needs_wood');
      if (!bag.includes('rope')) return no('needs_rope');
      return { state: { ...state, bag: without(without(bag, 'wood'), 'rope'), raft: { ...raft, built: true, ties: 0 } }, events: [{ type: 'Built' }] };
    }
    if (raft.ties >= MAX_TIES) return no('raft_full');
    if (!bag.includes('rope')) return no('needs_rope');
    const ties = raft.ties + 1;
    return { state: { ...state, bag: without(bag, 'rope'), raft: { ...raft, ties } }, events: [{ type: 'RopeTied', ties }] };
  }
  if (!raft.built) return no(bag.includes('wood') ? 'needs_rope' : 'needs_wood');
  return {
    state: { ...state, phase: 'riding', s: course.launches[raft.camp], across: 0, drift: 0, steer: { x: 0, y: 0 }, ridingMs: 0 },
    events: [{ type: 'Launched' }]
  };
}

/** Everything but the axe goes into the water. Of the raft only a log is left: its rope has snapped, so a crash always costs one. */
function crash(state: RideState, ledge: number, course: RideCourse, events: RideEvent[]): RideState {
  const loose = ['wood', ...state.bag.filter((item) => item !== 'axe')];
  events.push({ type: 'Crashed', ledge });
  return {
    ...state,
    phase: 'crashed',
    s: course.ledges[ledge].s + course.ledges[ledge].height + 20,
    bag: state.bag.filter((item) => item === 'axe'),
    raft: { camp: course.ledges[ledge].camp, built: false, ties: 0 },
    spilled: loose.map((item, id) => {
      const totalMs = (AFLOAT_MS[item] ?? OTHERS_AFLOAT_MS) + (id % 3) * 250;
      return { id, item, leftMs: totalMs, totalMs };
    }),
    busyMs: 0,
    crashes: state.crashes + 1
  };
}

export function tickRide(state: RideState, dtMs: number, course: RideCourse): RideResult {
  const events: RideEvent[] = [];
  if (state.phase === 'crashed') {
    const spilled = state.spilled.map((p) => ({ ...p, leftMs: p.leftMs - dtMs }));
    for (const p of spilled) if (p.leftMs <= 0) events.push({ type: 'Lost', item: p.item });
    const left = spilled.filter((p) => p.leftMs > 0);
    const next = { ...state, spilled: left, busyMs: Math.max(0, state.busyMs - dtMs) };
    if (left.length > 0 || next.busyMs > 0) return { state: next, events };
    events.push({ type: 'Ashore', camp: state.raft.camp });
    return { state: { ...next, phase: 'ashore' }, events };
  }
  if (state.phase !== 'riding') return { state, events };

  const dt = dtMs / 1000;
  const at = sampleAt(course, state.s);
  // Slower where one has to aim, and a gentle start
  const ahead = course.ledges.find((l) => l.s > state.s);
  const aiming = ahead && ahead.gap !== null && ahead.s - state.s < 700 ? course.aimPace : 1;
  const speed = at.onFall ? FALL_PACE : PACE * aiming * Math.min(1.5, Math.max(0.8, 105 / at.half)) * Math.min(1, 0.3 + state.ridingMs / 2500);
  const s = state.s + speed * dt;
  // Leaning towards where one points, while the water carries the raft to the outside of a bend
  const wish = Math.max(-1, Math.min(1, (state.steer.x * at.nx + state.steer.y * at.ny) * 1.3)) * 0.95 - at.bend * 0.16;
  const drift = at.onFall ? 0 : state.drift + (wish - state.drift) * Math.min(1, dt * 5);
  const reach = Math.max(0.1, 1 - RAFT_HALF / at.half);
  const across = Math.max(-reach, Math.min(reach, state.across + drift * dt));
  let next: RideState = { ...state, s, across, drift, ridingMs: state.ridingMs + dtMs };

  for (const good of course.goods) {
    if (next.picked.includes(good.id) || Math.abs(good.s - s) > 40 || Math.abs(good.across - across) > 0.34) continue;
    if (!canFitInInventory(next.bag, [], good.item).fits) continue;
    next = { ...next, picked: [...next.picked, good.id], bag: [...next.bag, good.item] };
    events.push({ type: 'Got', item: good.item });
  }

  const rock = course.rocks.find((r) => state.s < r.s && s >= r.s && Math.abs(r.across - across) * at.half < RAFT_HALF * 0.8 + r.r);
  if (rock) {
    // The axe hangs on the belt and ropes hold the raft together, so they stay
    const item = next.bag.find((id) => id !== 'axe' && id !== 'rope') ?? null;
    next = {
      ...next, bag: item ? without(next.bag, item) : next.bag, drift: across < rock.across ? -BUMP_DRIFT : BUMP_DRIFT, ridingMs: Math.min(next.ridingMs, BUMP_MS)
    };
    events.push({ type: 'Bumped', item });
  }

  // One falls first and crashes below, so a ledge counts at its foot
  const passed = course.ledges.findIndex((l) => state.s < l.s + l.height && s >= l.s + l.height);
  if (passed >= 0) {
    const { gap, lesson } = course.ledges[passed];
    if (gap !== null && Math.abs(across - gap) <= course.gapHalf) events.push({ type: 'CleanLanding' });
    else if (lesson) events.push({ type: 'Shaken' });
    else if (gap !== null && next.raft.ties > 0) {
      const ties = next.raft.ties - 1;
      next = { ...next, raft: { ...next.raft, ties } };
      events.push({ type: 'RopeSnapped', ties });
    } else return { state: crash(next, passed, course, events), events };
  }
  if (s >= course.end) {
    next = { ...next, phase: 'done' };
    events.push({ type: 'Finished' });
  }
  return { state: next, events };
}
