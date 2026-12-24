// "Down the River" without a screen: puzzles, landings, the ride by the clock, and that nobody gets stuck.
import { describe, expect, it } from 'vitest';
import { createGameState, getLevelDefinition, legalActions, step, tick } from '../src/engine/index.ts';
import { solutionToActions } from '../src/engine/replay.ts';
import { rideCourse } from '../src/levels/home_island/island/raftCourse.ts';
import { sampleAt } from '../src/levels/home_island/island/raftRideEngine.ts';
import { KEPT, LANDINGS, landingOfEntity, mapNodes, raftId, shoreSpot } from '../src/levels/river_ride/data.ts';
import { RIVER_RIDE_PRESETS } from '../src/levels/river_ride/presets.ts';
import { landingOf, REST_MS, rideOf } from '../src/levels/river_ride/rules.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';

const level = getLevelDefinition('river_ride');
const presets = Object.values(RIVER_RIDE_PRESETS);
const puzzleOf = ({ id, targetSteps, numDiggers }, seed = 0) => generateLevelPuzzle(level, targetSteps, numDiggers, `river-${id}-${seed}`, null);
const act = (state, action) => {
  const result = step(state, action, level);
  expect(result.rejected, JSON.stringify(action)).toBeUndefined();
  return result.state;
};
/** Lets the clock run while the ride lasts. The pilot answers with where to be across the river, or `null` for not steering. */
function ride(state, pilot = () => null, grabs = false) {
  const names = [];
  for (let i = 0; i < 4000 && rideOf(state) && state.status === 'playing'; i++) {
    const now = rideOf(state);
    const want = now.phase === 'riding' ? pilot(now) : null;
    if (want !== null) {
      const off = want - now.across;
      const { nx, ny } = sampleAt(rideCourse(), now.s);
      const way = Math.max(-1, Math.min(1, off * 6));
      state = act(state, { type: 'steer', x: nx * way, y: ny * way });
    }
    if (grabs && now.phase === 'crashed' && now.busyMs <= 0 && now.spilled[0]) state = act(state, { type: 'grab', id: now.spilled[0].id });
    const result = tick(state, 50, level);
    state = result.state;
    names.push(...result.events.flatMap(e => (e.type === 'LevelEvent' ? [e.name] : [])));
  }
  return { state, names };
}
/** Around the next rock, then to the smooth water. */
const goodPilot = ({ s }) => {
  const { ledges, rocks } = rideCourse();
  const ledge = ledges.find(l => l.s + l.height > s);
  const rock = rocks.find(r => r.s > s);
  if (rock && rock.s - s < 420 && (!ledge || rock.s < ledge.s)) return rock.across > 0 ? rock.across - 0.62 : rock.across + 0.62;
  return ledge?.gap ?? 0;
};
const launchFrom = (landing, puzzle = puzzleOf(RIVER_RIDE_PRESETS.normal), spare = []) => {
  const state = createGameState(level, puzzle, { inventory: [KEPT, 'wood', 'rope', ...spare], levelState: { landing } });
  return act(state, { type: 'interact', entityId: raftId(landing), offer: ['wood', 'rope'] });
};

describe('the puzzles', () => {
  it.each(presets.map(p => [p.id, p]))('%s: exact length, right the first time, from nothing but the axe', (_, preset) => {
    for (let seed = 0; seed < 6; seed++) {
      const puzzle = puzzleOf(preset, seed);
      expect(puzzle.steps).toBe(preset.targetSteps);
      expect(puzzle.startItems).toEqual([KEPT]);
      expect(puzzle.diagnostics.generation.attempts).toBe(1);
      expect(puzzle.puzzleEntities.filter(e => e.id.startsWith('dog_'))).toHaveLength(preset.numDiggers);
      // Every landing is mended with what is there
      const visited = puzzle.solution.map(s => landingOfEntity(s.entityId));
      expect(visited).toEqual([...visited].sort());
      expect(new Set(visited).size).toBe(LANDINGS.length);
    }
  });
});

describe('the ride', () => {
  it('breaks the raft at every ledge for one who never steers, who loses all but the axe and still gets to the sea', () => {
    const puzzle = puzzleOf(RIVER_RIDE_PRESETS.expert);
    let state = createGameState(level, puzzle);
    const landings = [];
    for (const action of solutionToActions(level.id, puzzle).filter(a => a.type !== 'skipRide')) {
      state = act(state, action);
      if (!rideOf(state)) continue;
      const result = ride(state);
      state = result.state;
      if (state.status === 'won') break;
      expect(result.names).toContain('rideCrashed');
      expect(state.inventory).toEqual([KEPT]);
      landings.push(landingOf(state));
    }
    expect(landings).toEqual([1, 2, 3]);
    expect(state).toMatchObject({ status: 'won', outcome: 'sea' });
  });

  it.each(['easy', 'normal', 'hard', 'expert'])('%s: a good pilot gets from the pool to the sea on one raft', (id) => {
    const { state, names } = ride(launchFrom(0, puzzleOf(RIVER_RIDE_PRESETS[id])), goodPilot);
    expect(names.filter(n => n === 'rideCrashed')).toEqual([]);
    expect(names.filter(n => n === 'rideCleanLanding')).toHaveLength(3);
    expect(state.status).toBe('won');
  });

  it('needs more than holding to one side', () => {
    for (const side of [-1, 0, 1]) expect(ride(launchFrom(0), () => side * 0.6).names, side).toContain('rideCrashed');
  });

  it('loses a loose good to a rock, but neither the axe nor a rope', () => {
    const [rock] = rideCourse().rocks.filter(r => r.s > rideCourse().launches.pool);
    let state = launchFrom(0, undefined, ['apple']);
    for (let i = 0; i < 400 && rideOf(state).s < rock.s + 30; i++) {
      const { across, s } = rideOf(state);
      const { nx, ny } = sampleAt(rideCourse(), s);
      const way = Math.sign(rock.across - across);
      state = tick(act(state, { type: 'steer', x: nx * way, y: ny * way }), 50, level).state;
    }
    expect(state.inventory).toEqual([KEPT]);
  });

  it('lets a spare rope in the backpack take the blow', () => {
    const { state, names } = ride(launchFrom(2, undefined, ['rope']));
    expect(names).toContain('rideRopeSnapped');
    expect(names).not.toContain('rideCrashed');
    expect(state.status).toBe('won');
    expect(state.inventory).not.toContain('rope');
  });

  it('lets one save some of what was spilled', () => {
    const { state } = ride(launchFrom(0, undefined, ['flower', 'flower']), () => null, true);
    expect(landingOf(state)).toBe(1);
    expect(state.inventory[0]).toBe(KEPT);
    expect(state.inventory.length).toBeGreaterThan(1);
  });

  it('skipping it costs everything, like never steering', () => {
    const skipped = act(launchFrom(1, undefined, ['flower']), { type: 'skipRide' });
    const drifted = ride(launchFrom(1, undefined, ['flower'])).state;
    for (const state of [skipped, drifted]) {
      expect(state.inventory).toEqual([KEPT]);
      expect(landingOf(state)).toBe(2);
      expect(rideOf(state)).toBeNull();
    }
    expect(skipped.hero).toEqual(drifted.hero);
  });

  it('allows nothing else meanwhile, and goes on from a save', () => {
    const state = launchFrom(0);
    expect(step(state, { type: 'interact', entityId: 'forage_apple_0', offer: [] }, level).rejected).toBeTruthy();
    expect(legalActions(state, level)).toContainEqual({ type: 'skipRide' });
    const copy = JSON.parse(JSON.stringify(state));
    expect(tick(copy, 700, level).state).toEqual(tick(state, 700, level).state);
  });
});

it('nobody gets stuck: whoever traded a rope away can trade for it again after a while', () => {
  const puzzle = puzzleOf(RIVER_RIDE_PRESETS.normal);
  let state = createGameState(level, puzzle);
  const trade = solutionToActions(level.id, puzzle).find(a => a.type === 'interact' && !/^(forage|trunk|raft)_/.test(a.entityId));
  const { requires } = puzzle.puzzleEntities.find(e => e.id === trade.entityId);
  state = act({ ...state, inventory: [KEPT, ...requires] }, trade);
  expect(state.defeated).toContain(trade.entityId);
  expect(tick(state, REST_MS - 100, level).state.defeated).toContain(trade.entityId);
  const rested = tick(state, REST_MS + 100, level).state;
  expect(rested.defeated).not.toContain(trade.entityId);
  act({ ...rested, inventory: [KEPT, ...requires] }, trade);
});

it('only the raft at the landing one was washed up at can be mended', () => {
  const state = createGameState(level, puzzleOf(RIVER_RIDE_PRESETS.easy), { inventory: [KEPT, 'wood', 'rope'] });
  expect(step(state, { type: 'interact', entityId: raftId(1), offer: ['wood', 'rope'] }, level).rejected).toBeTruthy();
});

it('one climbs out near the raft, and not on top of anybody', () => {
  LANDINGS.forEach((_, i) => {
    const at = shoreSpot(i);
    const away = ({ x, y }) => Math.hypot(x - at.x, y - at.y);
    expect(away(mapNodes.find(n => n.id === raftId(i))), LANDINGS[i]).toBeLessThan(45);
    for (const node of mapNodes) expect(away(node), `${LANDINGS[i]} ${node.id}`).toBeGreaterThan(12);
  });
});
