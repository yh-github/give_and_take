// Fish schools, the hero's position and the garden's pace as engine state (docs/HEADLESS_ENGINE_PLAN.md): what used
// to be decided by timers and `Math.random()` in the View's hooks.
import { describe, it, expect } from 'vitest';
import { FISH_SPAWN_INTERVAL_MS } from '../src/constants.ts';
import { createGameState, getLevelDefinition, restoreGameState, serializeGameState, step, tick } from '../src/engine/index.ts';
import { KELP_COOLDOWN_MS, fishSchoolOf } from '../src/levels/sea_shared/fish.ts';
import { airOf } from '../src/levels/sea_shared/rules.ts';
import { getSchoolFishPosition } from '../src/logic/underwater.ts';
import { reefKelpHabitats } from '../src/levels/underwater/data.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const underwater = getLevelDefinition('underwater');
const puzzle = loadFrozenPuzzle('underwater');
const start = (init = {}) => createGameState(underwater, puzzle, { seed: 'fish', ...init });
const wait = (state, ms) => tick(state, ms).state;
const fishOf = state => fishSchoolOf(state).active;
const flush = (state, habitatId) => step(state, { type: 'flushKelp', habitatId });
const eventNames = result => result.events.map(e => (e.type === 'LevelEvent' ? e.name : e.type));

/** A fish flushed out of the shallow kelp, and the hero waiting a little ahead of it. */
function heroNextToFish() {
  const { state } = flush(wait(start(), 50), 'kelp_shallow');
  const fish = fishOf(state).at(-1);
  const at = getSchoolFishPosition(fish, state.clockMs);
  return { state: step(state, { type: 'heroAt', x: at.x + 4, y: at.y, zone: 1 }).state, fish, at };
}

describe('fish schools', () => {
  it('fill the water on the first tick and get a newcomer every interval, the same ones for the same seed', () => {
    const first = wait(start(), 50);
    expect(fishOf(start())).toHaveLength(0);
    expect(fishOf(first).map(f => f.type)).toEqual(['fish', 'fish', 'gold_fish', 'blowfish', 'blowfish']);
    const known = new Set(fishOf(first).map(f => f.id));
    const later = wait(first, FISH_SPAWN_INTERVAL_MS);
    expect(fishOf(later).filter(f => !known.has(f.id))).toHaveLength(1);
    expect(fishOf(wait(wait(start(), 50), FISH_SPAWN_INTERVAL_MS))).toEqual(fishOf(later));
    expect(fishOf(wait(start({ seed: 'other' }), 50))).not.toEqual(fishOf(first));
  });

  it('do not touch the random stream of the rest of the game', () => {
    expect(wait(start(), 50).rng).toEqual(start().rng);
  });

  it('swim on after a save', () => {
    const state = wait(start(), 700);
    const loaded = restoreGameState(underwater, puzzle, JSON.parse(JSON.stringify(serializeGameState(state))), { seed: state.seed });
    expect(fishOf(wait(loaded, 5000))).toEqual(fishOf(wait(state, 5000)));
  });
});

describe('kelp beds', () => {
  it('give up their fish, then need a rest', () => {
    const flushed = flush(wait(start(), 50), 'kelp_deep');
    expect(eventNames(flushed)).toEqual(['kelpFlushed']);
    const bed = reefKelpHabitats.find(h => h.id === 'kelp_deep');
    expect(fishOf(flushed.state).at(-1)).toMatchObject({ type: bed.fishType, startX: bed.x });
    expect(airOf(flushed.state, underwater)).toBe(airOf(start(), underwater));
    expect(flush(wait(flushed.state, KELP_COOLDOWN_MS - 1), 'kelp_deep').rejected.reason).toBe('on_cooldown');
    expect(flush(wait(flushed.state, KELP_COOLDOWN_MS), 'kelp_deep').rejected).toBeUndefined();
  });

  it('keep the fish they gave up before the first tick', () => {
    const { state } = flush(start(), 'kelp_shallow');
    const { id } = fishOf(state)[0];
    expect(fishOf(wait(state, 50)).map(f => f.id)).toContain(id);
    expect(fishOf(wait(state, 50))).toHaveLength(6);
  });
});

describe('catching a school fish', () => {
  it('takes a fish within reach that is still there on arrival', () => {
    const { state, fish, at } = heroNextToFish();
    const chase = step(state, { type: 'chaseFish', fishId: fish.id });
    expect(eventNames(chase)).toEqual([]);
    const caught = step(chase.state, { type: 'catchFish', fishId: fish.id, ...at });
    expect(caught.rejected).toBeUndefined();
    expect(caught.state.inventory).toEqual([fish.type]);
    expect(fishOf(caught.state).map(f => f.id)).not.toContain(fish.id);
  });

  it('startles a distant one, and the swim there still costs air', () => {
    const { state, fish, at } = heroNextToFish();
    const far = step(state, { type: 'heroAt', x: 90, y: 60, zone: 1 }).state;
    const chase = step(far, { type: 'chaseFish', fishId: fish.id });
    expect(chase.events).toMatchObject([{ name: 'fishSpooked', data: { fishId: fish.id } }]);
    const missed = step(chase.state, { type: 'catchFish', fishId: fish.id, ...at });
    expect(missed.rejected.reason).toBe('got_away');
    expect(missed.state.inventory).toEqual([]);
    expect(missed.state.hero).toMatchObject(at);
    expect(airOf(missed.state, underwater)).toBe(airOf(far, underwater) - 1);
  });

  it('needs a chase: nobody can name a fish and have it', () => {
    const { state, fish, at } = heroNextToFish();
    const result = step(state, { type: 'catchFish', fishId: fish.id, ...at });
    expect(result.rejected).toBeDefined();
    expect(result.state.inventory).toEqual([]);
  });

  it('lets the timing ring decide when it is played', () => {
    const { state, fish, at } = heroNextToFish();
    const hooked = step(state, { type: 'chaseFish', fishId: fish.id, ring: true }).state;
    const land = reeledIn => step(hooked, { type: 'catchFish', fishId: fish.id, reeledIn, ...at }).state;
    expect(land(true).inventory).toEqual([fish.type]);
    expect(land(false).inventory).toEqual([]);
    for (const state of [land(true), land(false)]) expect(fishOf(state).map(f => f.id)).not.toContain(fish.id);
  });

  it('is refused at the start when the backpack has no room', () => {
    const full = { inventory: ['pearl', 'comb', 'boot', 'mirror'] };
    const { state } = flush(wait(start(full), 50), 'kelp_shallow');
    const result = step(state, { type: 'chaseFish', fishId: fishOf(state).at(-1).id });
    expect(result.rejected.reason).toBe('inventory_full');
  });

  it('landing on top of a fish startles it instead', () => {
    const { state, fish, at } = heroNextToFish();
    const moved = step(state, { type: 'moveTo', ...at });
    expect(eventNames(moved)).toContain('fishSpooked');
    expect(moved.state.inventory).toEqual([]);
    expect(fishOf(moved.state).find(f => f.id === fish.id).isSpooked).toBe(true);
  });
});

describe('what the View reports', () => {
  it('heroAt moves the hero for free, and says nothing new twice', () => {
    const state = start();
    const moved = step(state, { type: 'heroAt', x: 12, y: 34, zone: 2 });
    expect(moved).toMatchObject({ events: [], undoable: false });
    expect(moved.state.hero).toMatchObject({ x: 12, y: 34, zone: 2 });
    expect(moved.state.levelState).toBe(state.levelState);
    expect(step(moved.state, { type: 'heroAt', x: 12, y: 34, zone: 2 }).state).toBe(moved.state);
    expect(step(state, { type: 'heroAt', x: Number.NaN, y: 1, zone: 1 }).rejected).toBeDefined();
  });

  it('heroPace: nothing hops while a caught ninja makes an offer', () => {
    const garden = getLevelDefinition('ninja_garden');
    const state = createGameState(garden, loadFrozenPuzzle('ninja_garden'));
    const waiting = step(state, { type: 'heroPace', walking: false, offerPending: true }).state;
    const places = s => JSON.stringify(s.levelState.critters);
    expect(places(tick(waiting, 60000).state)).toBe(places(state));
    const resumed = step(tick(waiting, 60000).state, { type: 'heroPace', walking: false, offerPending: false }).state;
    let later = resumed;
    for (let i = 0; i < 60; i++) later = tick(later, 1000).state;
    expect(places(later)).not.toBe(places(state));
  });
});
