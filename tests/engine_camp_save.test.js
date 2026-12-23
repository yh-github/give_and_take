// Engine Phase 2 (docs/HEADLESS_ENGINE_PLAN.md): camp chest / world item actions, undo, and save/load of
// `GameState` including the migration of v1/v2 save files.
import { describe, it, expect } from 'vitest';
import {
  createGameState,
  getLevelDefinition,
  popUndo,
  pushUndo,
  restoreGameState,
  serializeGameState,
  step
} from '../src/engine/index.ts';
import { createSavePayload, migrateSavePayload, SAVE_STATE_VERSION } from '../src/logic/saveState.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const river = getLevelDefinition('home_village');
const riverPuzzle = loadFrozenPuzzle('home_village');
const camp = riverPuzzle.geometry?.campPos || river.campPos;
const village = (init = {}) => createGameState(river, riverPuzzle, init);
const afield = { x: 25, y: 38, zone: 2 };

describe('camp actions', () => {
  it('goToCamp walks back and stashes the offered item in the chest with engine uids', () => {
    const start = village({ inventory: ['apple', 'bread'], hero: afield, unlockedZones: [1, 2] });
    const res = step(start, { type: 'goToCamp', offer: ['apple'] });
    expect(res.rejected).toBeUndefined();
    expect(res.undoable).toBe(true);
    expect(res.state.hero).toMatchObject({ x: camp.x, y: camp.y, zone: 1 });
    expect(res.state.inventory).toEqual(['bread']);
    expect(res.state.campItems).toEqual([expect.objectContaining({ uid: 'engine_1', id: 'apple', inChest: true })]);
    expect(res.events.map(ev => ev.type)).toEqual(['HeroMoved', 'ItemsReleased']);
    // Same input, same ids: nothing comes from the clock.
    expect(step(start, { type: 'goToCamp', offer: ['apple'] })).toEqual(res);
  });

  it('goToCamp at camp with nothing to stash is a no-op that is not an undo step', () => {
    const res = step(village(), { type: 'goToCamp', openChest: true });
    expect(res).toMatchObject({ events: [], undoable: false });
    expect(res.rejected).toBeUndefined();
  });

  it('without a chest the item is left next to the camp, placed by the seeded RNG', () => {
    const noChest = { ...river, mechanics: { ...river.mechanics, hasCampChest: false } };
    const start = createGameState(noChest, riverPuzzle, { inventory: ['apple'], hero: afield });
    const res = step(start, { type: 'goToCamp', offer: ['apple'] }, noChest);
    expect(res.state.inventory).toEqual([]);
    const [dropped] = res.state.campItems;
    expect(dropped).toMatchObject({ uid: 'engine_1', id: 'apple' });
    expect(dropped.inChest).toBeUndefined();
    expect(Math.abs(dropped.x - camp.x)).toBeLessThanOrEqual(7);
    expect(res.state.rng).not.toEqual(start.rng);
    expect(step(start, { type: 'goToCamp', offer: ['apple'] }, noChest)).toEqual(res);
  });

  it('chest store / take: only at camp, all copies on request, and a full backpack refuses', () => {
    expect(step(village({ inventory: ['apple'], hero: afield }), { type: 'chestStore', itemId: 'apple' }).rejected)
      .toEqual({ reason: 'not_at_camp' });
    expect(step(village({ inventory: [] }), { type: 'chestStore', itemId: 'apple' }).rejected)
      .toEqual({ reason: 'not_in_inventory' });

    const stored = step(village({ inventory: ['apple', 'apple', 'bread'] }), { type: 'chestStore', itemId: 'apple', all: true });
    expect(stored.state.inventory).toEqual(['bread']);
    expect(stored.state.campItems.map(ci => ci.uid)).toEqual(['engine_1', 'engine_2']);
    expect(stored.events).toEqual([{ type: 'ItemsReleased', item: 'apple', count: 2, items: stored.state.campItems }]);

    const full = { ...stored.state, inventory: ['bread', 'gold', 'sword', 'shield'] };
    expect(step(full, { type: 'chestTake', itemId: 'apple' }).rejected).toEqual({ reason: 'inventory_full' });
    expect(step(stored.state, { type: 'chestTake', itemId: 'gold' }).rejected).toEqual({ reason: 'chest_empty' });

    const taken = step(stored.state, { type: 'chestTake', itemId: 'apple' });
    expect(taken.state.inventory).toEqual(['bread', 'apple']);
    expect(taken.state.campItems).toHaveLength(1);
    expect(taken.events).toEqual([{ type: 'ItemsCollected', item: 'apple', count: 1, uids: ['engine_1'] }]);
  });

  it('pickUpItem walks to a world item and collects it; chest items and full backpacks are refused', () => {
    const lying = { uid: 'engine_7', id: 'gold', x: 30, y: 40, zone: 2 };
    const inChest = { uid: 'engine_8', id: 'apple', x: camp.x, y: camp.y, inChest: true };
    const start = village({ inventory: ['bread'], campItems: [lying, inChest] });
    const res = step(start, { type: 'pickUpItem', uid: 'engine_7' });
    expect(res.state.hero).toMatchObject({ x: 30, y: 40, zone: 2 });
    expect(res.state.inventory).toEqual(['bread', 'gold']);
    expect(res.state.campItems).toEqual([inChest]);
    expect(res.undoable).toBe(true);
    expect(step(start, { type: 'pickUpItem', uid: 'engine_8' }).rejected?.reason).toBe('unknown_entity');
    const full = { ...start, inventory: ['bread', 'apple', 'sword', 'shield'] };
    expect(step(full, { type: 'pickUpItem', uid: 'engine_7' }).rejected).toEqual({ reason: 'inventory_full', entityId: 'engine_7' });
  });

  it('dropItem is a level rule (Under the Sea) and unsupported elsewhere', () => {
    expect(step(village({ inventory: ['apple'] }), { type: 'dropItem', itemId: 'apple' }).rejected)
      .toEqual({ reason: 'unsupported' });
    const sea = getLevelDefinition('underwater');
    const seaPuzzle = loadFrozenPuzzle('underwater');
    const deep = createGameState(sea, seaPuzzle, { inventory: ['comb'], hero: { x: 50, y: 60, zone: 1 } });
    const res = step(deep, { type: 'dropItem', itemId: 'comb' });
    expect(res.state.inventory).toEqual([]);
    expect(res.state.campItems).toHaveLength(1);
    expect(res.state.campItems[0].uid).toBe('engine_1');
  });
});

describe('undo stack', () => {
  it('pushes the state a step started from and pops back to it', () => {
    const start = village({ inventory: ['apple'] });
    const stored = step(start, { type: 'chestStore', itemId: 'apple' });
    const stack = pushUndo([], { state: start, extra: 'view' });
    expect(stack).toHaveLength(1);
    const popped = popUndo(stack);
    expect(popped.entry.state).toBe(start);
    expect(popped.entry.extra).toBe('view');
    expect(popped.stack).toEqual([]);
    expect(popUndo([])).toBeNull();
    expect(stored.state.inventory).toEqual([]);
  });
});

describe('save / load', () => {
  it('a saved GameState restores to the same state (round trip through JSON)', () => {
    const played = step(village({ inventory: ['apple', 'bread'], hero: afield }), { type: 'goToCamp', offer: ['apple'] }).state;
    const saved = JSON.parse(JSON.stringify(serializeGameState(played)));
    const restored = restoreGameState(river, riverPuzzle, saved, { seed: played.seed, settings: played.settings });
    expect(restored).toEqual(played);
    // The uid counter carries on, so the next stash does not reuse an id.
    const next = step(restored, { type: 'chestStore', itemId: 'bread' });
    expect(next.state.campItems.map(ci => ci.uid)).toEqual(['engine_1', 'engine_2']);
  });

  it('restoring never re-mints an engine uid already lying in the world', () => {
    const restored = restoreGameState(river, riverPuzzle, {
      inventory: ['bread'],
      campItems: [{ uid: 'engine_41', id: 'apple', x: camp.x, y: camp.y, inChest: true }, { uid: 1765000000000.5, id: 'gold', x: 1, y: 2 }],
      defeated: [],
      unlockedZones: [1]
    });
    expect(restored.uidCounter).toBe(41);
    expect(step(restored, { type: 'chestStore', itemId: 'bread' }).state.campItems[2].uid).toBe('engine_42');
  });

  it('migrates a v2 save (flat fields + historyStack) without touching it, and passes v3 through', () => {
    const v2 = {
      version: 2,
      levelId: 'home_village',
      targetSteps: 4,
      numDiggers: 0,
      puzzle: riverPuzzle,
      inventory: ['apple'],
      campItems: [{ uid: 1765000000000.25, id: 'gold', x: camp.x, y: camp.y, inChest: true }],
      defeated: ['troll'],
      unlockedZones: [1, 2],
      pathHistory: [{ ...camp, zone: 1 }, { ...afield }],
      historyStack: [{
        inventory: ['apple', 'gold'],
        defeated: ['troll'],
        unlockedZones: [1, 2],
        campItems: [],
        pathHistory: [{ ...camp, zone: 1 }],
        envItemState: 'active',
        inkFogEntities: ['octopus_1']
      }],
      buriedEntities: []
    };
    const frozen = JSON.stringify(v2);
    const v3 = migrateSavePayload(v2);
    expect(JSON.stringify(v2)).toBe(frozen);
    expect(v3.inventory).toBeUndefined();
    expect(v3.historyStack).toBeUndefined();
    expect(v3.game).toMatchObject({
      inventory: ['apple'],
      campItems: v2.campItems,
      defeated: ['troll'],
      unlockedZones: [1, 2],
      hero: { x: afield.x, y: afield.y, zone: 2, form: 'human' }
    });
    expect(v3.pathHistory).toEqual(v2.pathHistory);
    expect(v3.history).toHaveLength(1);
    expect(v3.history[0].game.inventory).toEqual(['apple', 'gold']);
    expect(v3.history[0].view).toEqual({
      pathHistory: [{ ...camp, zone: 1 }],
      envItemState: 'active',
      inkFogEntities: ['octopus_1']
    });

    // Loads into the engine.
    const state = restoreGameState(river, riverPuzzle, v3.game);
    expect(state.inventory).toEqual(['apple']);
    expect(state.campItems[0].uid).toBe(1765000000000.25);

    // A current save is returned as is; createSavePayload writes the newest version.
    expect(migrateSavePayload(v3)).toBe(v3);
    const fresh = createSavePayload({ levelId: 'home_village', targetSteps: 4, numDiggers: 0, puzzle: riverPuzzle, game: v3.game, history: v3.history });
    expect(fresh.version).toBe(SAVE_STATE_VERSION);
    expect(fresh.game).toEqual(v3.game);
    expect(fresh.history).toEqual(v3.history);
  });
});
