import { describe, it, expect } from 'vitest';
import { MAX_TIES, createRide, stepRide, tickRide } from '../src/levels/home_island/island/raftRideEngine.ts';

/** A straight river, 200 wide, flowing down the screen: a lesson, the falls, then two ledges. */
const course = {
  samples: Array.from({ length: 501 }, (_, i) => ({ s: i * 10, nx: -1, ny: 0, half: 130, bend: 0, onFall: false })),
  ledges: [
    { s: 500, height: 40, gap: -0.4, lesson: true, camp: 'yard' },
    { s: 1000, height: 100, gap: null, lesson: false, camp: 'pool' },
    { s: 2500, height: 40, gap: 0.4, lesson: false, camp: 'village' },
    { s: 3800, height: 40, gap: -0.4, lesson: false, camp: 'delta' }
  ],
  launches: { yard: 100, pool: 1160, village: 2600, delta: 3900 },
  goods: [{ id: 'g', s: 1500, across: 0, item: 'apple' }],
  rocks: [],
  gapHalf: 0.3,
  aimPace: 0.72,
  end: 4900
};

const act = (state, ...actions) => actions.reduce((s, a) => {
  const r = stepRide(s, a, course);
  expect(r.rejected, JSON.stringify(a)).toBeUndefined();
  return r.state;
}, state);
const mended = (camp, spare = 0) => {
  const rope = [{ type: 'gather', camp, item: 'flower' }, { type: 'trade', camp }];
  return [...rope, { type: 'gather', camp, item: 'wood' }, { type: 'mend', camp },
    ...Array.from({ length: spare }, () => [...rope, { type: 'mend', camp }]).flat(), { type: 'launch', camp }];
};

/** Rides until ashore or done. `pilot` answers with a steering direction on the screen. */
function ride(state, pilot = () => 0, grab = false) {
  const events = [];
  for (let i = 0; i < 20000 && (state.phase === 'riding' || state.phase === 'crashed'); i++) {
    if (state.phase === 'riding') state = stepRide(state, { type: 'steer', x: pilot(state), y: 0 }, course).state;
    else if (grab && state.spilled.length) state = stepRide(state, { type: 'grab', id: state.spilled[0].id }, course).state;
    const r = tickRide(state, 16, course);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events, types: events.map((e) => e.type) };
}
const aim = (state) => {
  const next = course.ledges.find((l) => l.s + l.height > state.s);
  const off = (next && next.s - state.s < 800 ? next.gap ?? 0 : 0) - state.across;
  return Math.abs(off) < 0.05 ? 0 : -Math.sign(off);
};

describe('Raft ride', () => {
  it('needs an axe, wood and rope to build', () => {
    expect(stepRide(createRide('yard', { bag: [] }), { type: 'gather', camp: 'yard', item: 'wood' }, course).rejected).toBe('needs_axe');
    expect(stepRide(createRide('yard'), { type: 'launch', camp: 'yard' }, course).rejected).toBe('needs_wood');
    expect(act(createRide('yard'), ...mended('yard'))).toMatchObject({ phase: 'riding', bag: ['axe'], raft: { built: true, ties: 0 } });
  });

  it('shows how it works at the first ledge without harm, and breaks everyone at the falls', () => {
    for (const pilot of [() => 0, aim]) {
      const { state, types } = ride(act(createRide('yard'), ...mended('yard', MAX_TIES)), pilot);
      expect(types.slice(0, 2)).toEqual([pilot === aim ? 'CleanLanding' : 'Shaken', 'Crashed']);
      expect(state).toMatchObject({ phase: 'ashore', bag: ['axe'], raft: { camp: 'pool', built: false, ties: 0 } });
    }
  });

  it('gets a good pilot from the pool to the sea without a crash', () => {
    const { state, types } = ride(act(createRide('pool'), ...mended('pool')), aim);
    expect(state).toMatchObject({ phase: 'done', crashes: 0 });
    expect(types.filter((t) => t === 'CleanLanding')).toHaveLength(2);
    expect(state.bag).toContain('apple');
  });

  it('lets a spare rope take each blow', () => {
    const { state, types } = ride(act(createRide('pool'), ...mended('pool', 2)));
    expect(types.filter((t) => t === 'RopeSnapped')).toHaveLength(2);
    expect(state).toMatchObject({ phase: 'done', crashes: 0 });
  });

  it('spills everything but the axe, and leaves time to save some of it but not all', () => {
    const start = act(createRide('pool', { bag: ['axe', 'flower', 'flower', 'flower', 'wood', 'wood', 'rope', 'rope'] }), { type: 'mend', camp: 'pool' }, { type: 'launch', camp: 'pool' });
    const { state, events } = ride(start, () => 0, true);
    expect(state.bag[0]).toBe('axe');
    expect(state.bag.length).toBeGreaterThan(2);
    expect(events.some((e) => e.type === 'Lost')).toBe(true);
    // The raft's own rope is gone for good
    expect(ride(act(createRide('pool'), ...mended('pool')), () => 0, true).state.bag).not.toContain('rope');
    // Too slow: all gone
    expect(ride(start).state.bag).toEqual(['axe']);
  });

  it('can always be finished by someone who never steers and saves nothing', () => {
    let state = createRide('yard');
    const camps = [];
    while (state.phase !== 'done' && camps.length < 9) {
      camps.push(state.raft.camp);
      state = ride(act(state, ...mended(state.raft.camp))).state;
    }
    expect(state.phase).toBe('done');
    // No ledge has to be done twice
    expect(camps).toEqual(['yard', 'pool', 'village', 'delta']);
  });

  it('is plain data, and the same ride for the same steering', () => {
    const start = act(createRide('pool'), ...mended('pool'));
    expect(JSON.parse(JSON.stringify(start))).toEqual(start);
    expect(ride(start, aim).state).toEqual(ride(JSON.parse(JSON.stringify(start)), aim).state);
  });
});

