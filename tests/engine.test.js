// Engine core (docs/HEADLESS_ENGINE_PLAN.md Phase 1): purity, determinism, events and level rules modules.
// Rule behaviour itself is characterized by the scenario catalog (tests/scenarios.test.js).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createGameState, getLevelDefinition, step, tick, nextRandom, createRngState } from '../src/engine/index.ts';
import { loadFrozenPuzzle, makeMinimalPuzzle } from './fixtures/puzzleFixtures.ts';
import { solutionToSteps } from './scenarios/solutionReplay.ts';

const deepFreeze = obj => {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
};

const village = (init = {}) => {
  const level = getLevelDefinition('home_village');
  return createGameState(level, loadFrozenPuzzle('home_village'), init);
};

describe('engine purity', () => {
  it('src/engine uses no React, DOM, timers, Date.now or Math.random', () => {
    const dir = path.resolve(import.meta.dirname, '..', 'src', 'engine');
    const forbidden = /\b(react|document|window|setTimeout|setInterval|requestAnimationFrame|Date\.now|Math\.random)\b/;
    for (const file of fs.readdirSync(dir)) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, file).not.toMatch(forbidden);
    }
  });

  it('never mutates its input and is deterministic (whole River solution on frozen states)', () => {
    const puzzle = loadFrozenPuzzle('home_village');
    let state = deepFreeze(createGameState(getLevelDefinition('home_village'), puzzle));
    for (const action of solutionToSteps('home_village', puzzle)) {
      const a = step(state, action);
      const b = step(state, action);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(a.rejected).toBeUndefined();
      state = deepFreeze(a.state);
    }
    expect(state.status).toBe('won');
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it('a won game refuses further actions; tick only advances the clock', () => {
    const won = { ...village(), status: 'won' };
    expect(step(won, { type: 'interact', entityId: 'troll' }).rejected).toEqual({ reason: 'game_over' });
    const t = tick(village(), 250);
    expect(t.state.clockMs).toBe(250);
    expect(t.events).toEqual([]);
  });

  it('RNG state is data and replays the same sequence', () => {
    const [a, r1] = nextRandom(createRngState('seed'));
    const [b] = nextRandom(r1);
    const [a2, r2] = nextRandom(createRngState('seed'));
    expect([a2, nextRandom(r2)[0]]).toEqual([a, b]);
    expect(a).not.toBe(b);
  });
});

describe('engine events', () => {
  it('a gatekeeper trade reports the walk, consumption, defeat and the unlocked zone', () => {
    const result = step(village({ inventory: ['flower', 'fish', 'mushroom'] }), {
      type: 'interact',
      entityId: 'troll',
      offer: ['flower', 'fish']
    });
    expect(result.undoable).toBe(true);
    expect(result.events.map(e => e.type)).toEqual(['HeroMoved', 'ItemsConsumed', 'EntityDefeated', 'ZoneUnlocked']);
    expect(result.events[1]).toEqual({ type: 'ItemsConsumed', entityId: 'troll', items: ['flower', 'fish'] });
    expect(result.events[3]).toEqual({ type: 'ZoneUnlocked', zone: 2, entityId: 'troll' });
    expect(result.state.unlockedZones).toEqual([1, 2]);
  });

  it('a locked zone names the blocking gatekeeper', () => {
    const result = step(village({ inventory: ['mushroom'] }), { type: 'interact', entityId: 'bear_na0', offer: ['mushroom'] });
    expect(result.rejected).toEqual({ reason: 'zone_locked', entityId: 'troll' });
    expect(result.events).toEqual([]);
  });

  it('a reward grants items and a refused trade still walks without an undo step', () => {
    const ok = step(village({ inventory: ['honey'] }), { type: 'interact', entityId: 'baker_dec_s3', offer: ['honey'] });
    expect(ok.events.find(e => e.type === 'ItemsGranted')).toEqual({
      type: 'ItemsGranted',
      entityId: 'baker_dec_s3',
      item: 'bread',
      count: 1
    });
    const refused = step(village({ inventory: ['apple'] }), { type: 'interact', entityId: 'farmer_dec_s2', offer: ['apple'] });
    expect(refused.rejected).toEqual({ reason: 'requirements_unmet', entityId: 'farmer_dec_s2' });
    expect(refused.undoable).toBe(false);
    expect(refused.events.map(e => e.type)).toEqual(['HeroMoved']);
  });

  it('inspecting nearby shows the bubble without walking; inspectInPlace forces it', () => {
    const near = village({ hero: { x: 0, y: 0 } });
    const troll = near.puzzle.puzzleEntities.find(e => e.id === 'troll');
    const atTroll = { ...near, hero: { ...near.hero, x: troll.x, y: troll.y } };
    expect(step(atTroll, { type: 'interact', entityId: 'troll' }).events).toEqual([
      { type: 'EntityInspected', entityId: 'troll', walked: false }
    ]);
    const far = step(near, { type: 'interact', entityId: 'troll' });
    expect(far.events.map(e => e.type)).toEqual(['HeroMoved', 'EntityInspected']);
    expect(step(near, { type: 'interact', entityId: 'troll', inspectInPlace: true }).undoable).toBe(false);
  });
});

describe('level rules: Waterfall Rapids', () => {
  const ent = (id, extra) => ({ id, name: id, emoji: '?', reqType: 'AND', reward: null, x: 50, y: 50, zone: 1, ...extra });
  const puzzle = makeMinimalPuzzle({
    startItems: ['axe'],
    goalEntityId: 'hidden_cavern',
    puzzleEntities: [
      ent('waterfall_ledge', { requires: [], isGatekeeper: true, unlocksZones: [2], x: 40, y: 30 }),
      ent('cave_dwarf', { requires: ['axe'], reward: 'lantern', zone: 2, x: 30, y: 20 }),
      ent('hidden_cavern', { requires: ['lantern'], keepRequires: ['lantern'], zone: 2, isGoal: true, x: 60, y: 20 }),
      ent('raft_outlet', { requires: ['driftwood', 'rope'], x: 70, y: 80 })
    ]
  });
  const level = getLevelDefinition('waterfall_cove');
  const fresh = init => createGameState(level, puzzle, init);

  it('the waterfall curtain opens the alcove and carries the hero behind it', () => {
    const r = step(fresh(), { type: 'interact', entityId: 'waterfall_ledge' });
    expect(r.state.unlockedZones).toEqual([1, 2]);
    expect(r.state.hero).toMatchObject({ x: 46, y: 23, zone: 2 });
    expect(r.events.at(-1)).toEqual({ type: 'HeroMoved', to: { x: 46, y: 23, zone: 2 }, entityId: 'waterfall_ledge' });
  });

  it('the cave dwarf\'s lantern leads straight into the hidden cavern (cave ending)', () => {
    const r = step(fresh({ unlockedZones: [1, 2] }), { type: 'interact', entityId: 'cave_dwarf', offer: ['axe'] });
    expect(r.state.status).toBe('won');
    expect(r.state.outcome).toBe('cave');
    expect(r.state.defeated).toEqual(['cave_dwarf', 'hidden_cavern']);
    expect(r.state.inventory).toEqual(['lantern']);
    expect(r.events.at(-1)).toEqual({ type: 'Victory', entityId: 'hidden_cavern', outcome: 'cave' });
  });

  it('the repaired raft is the sea ending', () => {
    const r = step(fresh({ inventory: ['driftwood', 'rope'] }), { type: 'interact', entityId: 'raft_outlet', offer: ['driftwood', 'rope'] });
    expect(r.state.outcome).toBe('sea');
    expect(r.events.at(-1)).toEqual({ type: 'Victory', entityId: 'raft_outlet', outcome: 'sea' });
  });

  it('the river fish is a level action', () => {
    const r = step(fresh(), { type: 'catchFish' });
    expect(r.state.inventory).toEqual(['axe', 'fish']);
    expect(r.undoable).toBe(true);
    expect(step(fresh(), { type: 'boatTrade' }).rejected).toEqual({ reason: 'unsupported' });
  });
});
