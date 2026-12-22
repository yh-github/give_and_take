// Engine Phase 4 (docs/HEADLESS_ENGINE_PLAN.md): the `sea_shared` rules module beyond the characterization
// scenarios: air events and drowning, the air button, map swims, the dolphin shuttle and roaming boats on the
// simulated clock (`tick`), the strongroom chest, sea configuration, and saves carrying air.
import { describe, it, expect } from 'vitest';
import {
  createGameState,
  getLevelDefinition,
  getLevelRules,
  restoreGameState,
  serializeGameState,
  step,
  tick
} from '../src/engine/index.ts';
import { chargeAir } from '../src/levels/sea_shared/air.ts';
import { STRONGROOM_CHEST_CLICKS, airOf, outOfAirOf, strongroomChestPos } from '../src/levels/sea_shared/rules.ts';
import {
  BOAT_FIRST_SPAWN_MS,
  DOLPHIN_DIVE_MS,
  DOLPHIN_RISE_MS,
  boatXAt,
  boatsOf,
  dolphinDepthAt,
  dolphinFromSave,
  dolphinOf,
  pickBoatOffer,
  savedDolphinName
} from '../src/levels/sea_shared/time.ts';
import { BOAT_SPAWN_INTERVAL_MS } from '../src/constants.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const underwater = getLevelDefinition('underwater');
const shipwreck = getLevelDefinition('shipwreck');
const uwPuzzle = loadFrozenPuzzle('underwater');
const swPuzzle = loadFrozenPuzzle('shipwreck');
const uw = (init = {}) => createGameState(underwater, uwPuzzle, init);
const sw = (init = {}) => createGameState(shipwreck, swPuzzle, init);

describe('sea_shared: air', () => {
  it('starts with full air and reports every change as an AirChanged event', () => {
    const start = uw({ inventory: ['boot', 'fish', 'fish', 'fish'] });
    expect(airOf(start, underwater)).toBe(20);
    const refused = step(start, { type: 'interact', entityId: 'mermaid_1', offer: ['fish'] });
    expect(refused.rejected?.reason).toBe('requirements_unmet');
    // Four items carried: 1 + (4 - 3) air.
    expect(refused.events).toContainEqual({ type: 'AirChanged', from: 20, to: 18, reason: 'cost' });
    const gift = step(refused.state, { type: 'interact', entityId: 'mermaid_2', offer: ['boot'] });
    expect(gift.events).toContainEqual({ type: 'AirChanged', from: 18, to: 20, reason: 'refill' });
  });

  it('a drowning hero blocks every action but the modal, and the modal is not an undo step', () => {
    const start = uw({ inventory: ['fish', 'comb'], hero: { x: 50, y: 40, zone: 1 }, levelState: { air: 1 } });
    const drowned = step(start, { type: 'moveTo', x: 50, y: 60 });
    expect(drowned.undoable).toBe(true);
    expect(outOfAirOf(drowned.state)).toMatchObject({ items: ['fish', 'comb'], lostAtSea: false, dropPos: { x: 50, y: 60 } });
    expect(drowned.events).toContainEqual({ type: 'LevelEvent', name: 'outOfAir', data: { lostAtSea: false } });
    expect(step(drowned.state, { type: 'goToCamp' }).rejected?.reason).toBe('out_of_air_pending');
    const resolved = step(drowned.state, { type: 'confirmOutOfAir', keep: 'comb' });
    expect(resolved.undoable).toBe(false);
    expect(resolved.state.inventory).toEqual(['comb']);
    expect(resolved.state.hero).toMatchObject({ x: 50, y: 14, zone: 1 });
    expect(airOf(resolved.state, underwater)).toBe(20);
    expect(outOfAirOf(resolved.state)).toBeNull();
  });

  it('Ship Wreck: drowning outside the hull is lost at sea and starts the level over', () => {
    const start = sw({ form: 'human', inventory: ['pearl'], defeated: ['sea_witch'], levelState: { air: 1 } });
    const drowned = step(start, { type: 'moveTo', x: 10, y: 10 });
    expect(outOfAirOf(drowned.state)?.lostAtSea).toBe(true);
    const restarted = step(drowned.state, { type: 'confirmOutOfAir', keep: null });
    expect(restarted.events).toEqual([{ type: 'LevelEvent', name: 'lostAtSea' }]);
    expect(restarted.state).toMatchObject({ inventory: swPuzzle.startItems, defeated: [], hero: { form: 'merman' } });
    expect(airOf(restarted.state, shipwreck)).toBe(20);
  });

  it('the air button: Under the Sea swims to the camp, Ship Wreck humans to the air pocket, mermen need none', () => {
    const deep = uw({ hero: { x: 40, y: 70, zone: 2 }, levelState: { air: 5 } });
    const up = step(deep, { type: 'swimToSurface' });
    expect(up).toMatchObject({ undoable: true, state: { hero: { x: 50, y: 14, zone: 1 } } });
    expect(airOf(up.state, underwater)).toBe(20);
    expect(step(up.state, { type: 'swimToSurface' }).state).toBe(up.state);

    expect(step(sw(), { type: 'swimToSurface' }).rejected?.reason).toBe('requires_human');
    const human = sw({ form: 'human', levelState: { air: 3 } });
    const pocket = step(human, { type: 'swimToSurface' });
    expect(shipwreck.mechanics.hasAir && getLevelRules('shipwreck').sea.hull.isInAirPocket(pocket.state.hero.x, pocket.state.hero.y)).toBe(true);
    expect(airOf(pocket.state, shipwreck)).toBe(20);
  });

  it('chargeAir is the one rule: refill zones, vents, mermen and the per-item cost', () => {
    const base = { level: underwater, air: 10, isMerman: false, campPos: underwater.campPos, inventory: ['a', 'b', 'c', 'd', 'e'], dropPos: { x: 50, y: 50 } };
    expect(chargeAir({ ...base, at: { x: 50, y: 50 } })).toMatchObject({ air: 7, cost: 3, refilled: false });
    expect(chargeAir({ ...base, at: { x: 50, y: 50 }, preMoveItemCount: 2 })).toMatchObject({ air: 9, cost: 1 });
    expect(chargeAir({ ...base, at: { x: 50, y: 18 } })).toMatchObject({ air: 20, refilled: true, surfaced: true });
    expect(chargeAir({ ...base, at: { x: 50, y: 50 }, isVent: true })).toMatchObject({ air: 20, refilled: true, surfaced: false });
    expect(chargeAir({ ...base, at: { x: 50, y: 50 }, isMerman: true })).toMatchObject({ air: 10, cost: 0 });
    expect(chargeAir({ ...base, air: 3, at: { x: 50, y: 50 } }).outOfAir).toMatchObject({ lostAtSea: false });
  });

  it('air survives a save and a restore', () => {
    const tired = step(uw({ inventory: ['fish'] }), { type: 'moveTo', x: 30, y: 60 }).state;
    const restored = restoreGameState(underwater, uwPuzzle, JSON.parse(JSON.stringify(serializeGameState(tired))));
    expect(airOf(restored, underwater)).toBe(airOf(tired, underwater));
    expect(airOf(restored, underwater)).toBe(19);
  });
});

describe('sea_shared: time (tick)', () => {
  it('the dolphin carries the hero down and back up on the simulated clock, surfacing refills air', () => {
    let state = uw({ inventory: ['fish', 'fish'], levelState: { air: 9 } });
    const ride = step(state, { type: 'interact', entityId: 'dolphin_1', offer: ['fish'] });
    expect(dolphinOf(ride.state)).toMatchObject({ phase: 'diving', carriesHero: true });
    state = ride.state;
    expect(dolphinDepthAt(dolphinOf(state), state.clockMs + DOLPHIN_DIVE_MS / 2)).toBeCloseTo(40, 0);
    let t = tick(state, DOLPHIN_DIVE_MS - 1);
    expect(dolphinOf(t.state).phase).toBe('diving');
    t = tick(t.state, 1);
    expect(dolphinOf(t.state).phase).toBe('deep');
    expect(t.state.hero).toMatchObject({ x: 50, y: 58, zone: 2 });
    const back = step(t.state, { type: 'interact', entityId: 'dolphin_1', offer: ['fish'] });
    expect(dolphinOf(back.state)).toMatchObject({ phase: 'rising', carriesHero: true });
    const up = tick(back.state, DOLPHIN_RISE_MS);
    expect(up.state.hero).toMatchObject({ x: 50, y: 20, zone: 1 });
    expect(airOf(up.state, underwater)).toBe(20);
    expect(up.events).toContainEqual({ type: 'AirChanged', from: 9, to: 20, reason: 'refill' });
  });

  it('a deep dolphin swims back up alone when the hero swims elsewhere', () => {
    const deep = uw({ levelState: { dolphin: { phase: 'deep', fromY: 58, startedAtMs: 0, carriesHero: false } } });
    const moved = step(deep, { type: 'interact', entityId: 'crab_z3_0', offer: [] });
    expect(dolphinOf(moved.state)).toMatchObject({ phase: 'rising', carriesHero: false });
  });

  it('boats sail on a schedule from the state RNG, offer what the puzzle needs, and can be traded with by id', () => {
    const start = uw({ inventory: ['fish', 'gold_fish'] });
    expect(boatsOf(start).active).toEqual([]);
    const first = tick(start, BOAT_FIRST_SPAWN_MS);
    expect(boatsOf(first.state).active).toHaveLength(1);
    const later = tick(first.state, BOAT_SPAWN_INTERVAL_MS * 3);
    const boats = boatsOf(later.state).active;
    expect(boats.length).toBeGreaterThan(1);
    for (const b of boats) expect(b.reqItem).toBe(uwPuzzle.boatTradeMap[b.offeredItem]);
    // Deterministic: the same state and clock give the same boats.
    expect(boatsOf(tick(tick(start, BOAT_FIRST_SPAWN_MS).state, BOAT_SPAWN_INTERVAL_MS * 3).state)).toEqual(boatsOf(later.state));

    const boat = boats.find(b => later.state.inventory.includes(b.reqItem));
    expect(boat).toBeTruthy();
    {
      const traded = step(later.state, { type: 'boatTrade', boatId: boat.id });
      expect(traded.rejected).toBeUndefined();
      expect(traded.state.inventory).toContain(boat.offeredItem);
      expect(traded.state.hero.x).toBeCloseTo(Math.max(10, Math.min(90, boatXAt(boat, later.state.clockMs - boat.spawnedAtMs))));
      expect(boatsOf(traded.state).active.some(b => b.id === boat.id)).toBe(false);
    }
    expect(step(later.state, { type: 'boatTrade', boatId: 999 }).rejected?.reason).toBe('unknown_entity');
  });

  it('sendDolphinUp calls a waiting deep dolphin back, and does nothing otherwise', () => {
    const deep = uw({ clockMs: 700, levelState: { dolphin: { phase: 'deep', fromY: 58, startedAtMs: 0, carriesHero: false } } });
    const sent = step(deep, { type: 'sendDolphinUp' });
    expect(sent.undoable).toBe(false);
    expect(dolphinOf(sent.state)).toEqual({ phase: 'rising', fromY: 58, startedAtMs: 700, carriesHero: false });
    const again = step(sent.state, { type: 'sendDolphinUp' });
    expect(dolphinOf(again.state)).toEqual(dolphinOf(sent.state));
    const home = tick(sent.state, DOLPHIN_RISE_MS);
    expect(dolphinOf(home.state).phase).toBe('surface');
    // Nobody rode it: the hero stays put.
    expect(home.state.hero).toEqual(deep.hero);
  });

  it('a quiet tick keeps every level state entry as it is, so the View has nothing to redraw', () => {
    const { state } = tick(uw(), BOAT_FIRST_SPAWN_MS);
    const quiet = tick(state, 50);
    expect(quiet.events).toEqual([]);
    expect(quiet.state.clockMs).toBe(state.clockMs + 50);
    for (const key of Object.keys(state.levelState)) expect(quiet.state.levelState[key]).toBe(state.levelState[key]);
  });

  it('no boats sail after the win, and the schedule keeps its beat for an undo', () => {
    const won = { ...uw(), status: 'won' };
    const later = tick(won, BOAT_FIRST_SPAWN_MS + BOAT_SPAWN_INTERVAL_MS * 2);
    expect(boatsOf(later.state).active).toEqual([]);
    expect(boatsOf(later.state).nextSpawnAtMs).toBe(BOAT_FIRST_SPAWN_MS + BOAT_SPAWN_INTERVAL_MS * 3);
  });

  it('a reopened save starts a new clock and boat schedule; the dolphin ride goes on where it was', () => {
    const sailing = tick(uw({ inventory: ['fish'], levelState: { air: 9 } }), BOAT_FIRST_SPAWN_MS).state;
    const riding = tick(step(sailing, { type: 'interact', entityId: 'dolphin_1', offer: ['fish'] }).state, 500).state;
    const resumed = getLevelRules('underwater').resumeSaved(riding);
    expect(resumed.clockMs).toBe(0);
    expect(boatsOf(resumed)).toMatchObject({ spawnCount: 0, nextSpawnAtMs: BOAT_FIRST_SPAWN_MS, active: [] });
    expect(airOf(resumed, underwater)).toBe(airOf(riding, underwater));
    expect(dolphinDepthAt(dolphinOf(resumed), 0)).toBeCloseTo(dolphinDepthAt(dolphinOf(riding), riding.clockMs));
    expect(dolphinOf(tick(resumed, DOLPHIN_DIVE_MS - 500).state).phase).toBe('deep');
  });

  it('an undo returns air and dolphin, but the clock and the boats go on', () => {
    const before = tick(uw({ inventory: ['fish'], levelState: { air: 9 } }), BOAT_FIRST_SPAWN_MS).state;
    const swum = step(before, { type: 'moveTo', x: 30, y: 60 }).state;
    const now = tick(swum, BOAT_SPAWN_INTERVAL_MS).state;
    const undone = getLevelRules('underwater').resumeUndone(before, now);
    expect(airOf(undone, underwater)).toBe(9);
    expect(undone.hero).toEqual(before.hero);
    expect(undone.clockMs).toBe(now.clockMs);
    expect(undone.rng).toEqual(now.rng);
    expect(boatsOf(undone)).toBe(boatsOf(now));
    expect(dolphinOf(undone).phase).toBe('surface');
  });

  it('dolphins from old saves, by name and depth', () => {
    expect(dolphinFromSave('idle_deep', 58, 0)).toMatchObject({ phase: 'deep', carriesHero: false });
    expect(dolphinFromSave('diving', 40, 0)).toEqual({ phase: 'diving', fromY: 40, startedAtMs: 0, carriesHero: true });
    expect(dolphinFromSave('rising', 30, 0)).toMatchObject({ phase: 'rising', fromY: 30, carriesHero: false });
    expect(dolphinFromSave(undefined, undefined, 0)).toMatchObject({ phase: 'surface', fromY: 22 });
    for (const name of ['idle_surface', 'diving', 'idle_deep', 'rising']) {
      expect(savedDolphinName(dolphinFromSave(name, undefined, 0))).toBe(name);
    }
  });

  it('pickBoatOffer prefers a trinket the player still lacks', () => {
    // mermaid_1 wants a locket; the player has the boot and comb already (mermaids 2 and 3 still want them).
    const offer = pickBoatOffer(uwPuzzle, 1, ['boot', 'comb'], [], () => 'drawn');
    expect(offer.offeredItem).toBe('locket');
    expect(offer.reqItem).toBe('gold_fish');
  });
});

describe('sea_shared: Ship Wreck v2 strongroom', () => {
  const v2 = getLevelDefinition('shipwreck_v2');
  const puzzle = generateLevelPuzzle(LEVEL_REGISTRY.shipwreck_v2, 6, 2, 'strongroom-test', null);

  it('is locked until the guardian is satisfied, then the third click wins', () => {
    const human = createGameState(v2, puzzle, { form: 'human', hero: { x: 20, y: 300, zone: 1 } });
    const locked = step(human, { type: 'openStrongroom' });
    expect(locked.rejected).toEqual({ reason: 'requirements_unmet', entityId: 'marooned_spirit' });
    expect(locked.events[0]).toMatchObject({ type: 'HeroMoved', entityId: 'marooned_spirit' });

    let state = createGameState(v2, puzzle, { form: 'human', defeated: ['marooned_spirit'] });
    for (let i = 1; i <= STRONGROOM_CHEST_CLICKS; i++) {
      const click = step(state, { type: 'openStrongroom' });
      expect(click.rejected).toBeUndefined();
      state = click.state;
      expect(state.status).toBe(i === STRONGROOM_CHEST_CLICKS ? 'won' : 'playing');
    }
    expect(state.hero).toMatchObject(strongroomChestPos(state));
    expect(step(createGameState(v2, puzzle), { type: 'openStrongroom' }).rejected?.reason).toBe('requires_human');
  });
});

describe('sea_shared: configuration the View reads', () => {
  it('names features, not levels', () => {
    const uwSea = getLevelRules('underwater').sea;
    const swSea = getLevelRules('shipwreck').sea;
    const v2Sea = getLevelRules('shipwreck_v2').sea;
    expect(uwSea).toMatchObject({ hasSurface: true, hull: null, hasBoats: true, hasDolphin: true, canDropItems: true, witchTurnsInto: 'merman', fishSchools: 'reef', goalWitchCameo: true });
    expect(swSea).toMatchObject({ hasSurface: false, hasBoats: false, witchTurnsInto: 'human', fishSchools: null, strongroom: null });
    expect(v2Sea).toMatchObject({ fishSchools: 'trench', strongroom: { guardianId: 'marooned_spirit' } });
    expect(swSea.view.torchRadius(null, [])).toBe(44);
    expect(v2Sea.view.torchRadius({ x: 0, y: 0 }, ['blowfish', 'blowfish'])).toBe(70);
    expect(getLevelRules('home_village').sea).toBeUndefined();
  });
});
