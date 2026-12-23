// Differential fuzz (docs/HEADLESS_ENGINE_PLAN.md Phases 1–2): random clicks, camp/chest actions, drops and
// ninja catches on every frozen fixture must give the same outcome on the engine as on the legacy driver
// (today's GameInstance rules from the pure helpers), and every step's events must replay to its result.
// Since Phase 4 air is compared too: runs go on through drowning (the modal is resolved by keeping a random item).
// Run by engine_differential.test.js (few runs) and engine_differential.full.test.js (all runs).
import { describe, it, expect } from 'vitest';
import { legacyDriver } from '../scenarios/legacyDriver.ts';
import { engineDriver } from '../scenarios/engineDriver.ts';
import { createRNG } from '../../src/logic/rng.ts';
import { loadFrozenPuzzle } from '../fixtures/puzzleFixtures.ts';
import { applyEngineEvent, changesItemsOrProgress, step as engineStep } from '../../src/engine/index.ts';

/** The fields the engine's events describe (what the View shows piece by piece while animating). */
const owned = s => ({ inventory: s.inventory, campItems: s.campItems, defeated: s.defeated, unlockedZones: s.unlockedZones });

const LEVELS = ['home_village', 'underground', 'underwater', 'deep_cave', 'shipwreck', 'ninja_garden'];
const STEPS = 40;

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

/** Camp, chest and level actions (Phase 2), or `null` for an entity click. */
function randomItemAction(rng, levelId, puzzle, observed) {
  const held = [...new Set(observed.inventory)];
  const roll = rng();
  if (roll < 0.06) return { type: 'goToCamp', ...(held.length > 0 && rng() < 0.5 ? { offer: [pick(rng, held)] } : {}) };
  if (roll < 0.08) return { type: 'goToCamp', openChest: true };
  if (roll < 0.13 && held.length > 0) return { type: 'chestStore', itemId: pick(rng, held), all: rng() < 0.3 };
  if (roll < 0.18 && observed.chest.length > 0) return { type: 'chestTake', itemId: pick(rng, observed.chest), all: rng() < 0.3 };
  if (levelId === 'underwater' && roll < 0.22 && held.length > 0) return { type: 'dropItem', itemId: pick(rng, held) };
  if (levelId === 'ninja_garden' && roll < 0.26) {
    const ninjas = puzzle.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
    if (ninjas.length > 0) return { type: 'catchNinja', entityId: pick(rng, ninjas).id };
  }
  return null;
}

function randomAction(rng, levelId, puzzle, observed) {
  if (observed.outOfAir) {
    const held = [...new Set(observed.inventory)];
    return { type: 'confirmOutOfAir', keep: held.length > 0 && rng() < 0.8 ? pick(rng, held) : null };
  }
  if (levelId === 'underwater' && rng() < 0.08) {
    const fishType = pick(rng, ['fish', 'gold_fish', 'blowfish']);
    if (rng() < 0.5) return { type: 'catchFish', fishType, y: 20 + Math.floor(rng() * 70) };
    const held = [...new Set(observed.inventory)];
    if (held.length > 0) return { type: 'boatTrade', itemId: pick(rng, ['comb', 'boot', 'mirror']), reqItem: pick(rng, held) };
  }
  if (observed.historyDepth > 0 && rng() < 0.08) return { type: 'undo' };
  const itemAction = randomItemAction(rng, levelId, puzzle, observed);
  if (itemAction) return itemAction;
  const entity = pick(rng, puzzle.puzzleEntities);
  const held = [...new Set(observed.inventory)];
  const roll = rng();
  let offer = [];
  if (roll < 0.55) {
    // Offer what the entity asks for when held (makes trades happen), else a random held item.
    const wanted = (entity.requires || []).filter(r => held.includes(r));
    offer = entity.reqType === 'AND' ? [...new Set(wanted)] : wanted.slice(0, 1);
    if (offer.length === 0 && held.length > 0) offer = [pick(rng, held)];
  } else if (roll < 0.75 && held.length > 0) {
    offer = [pick(rng, held)];
  }
  const action = { type: 'interact', entityId: entity.id, offer };
  if (Array.isArray(entity.rockSegments) && entity.rockSegments.length > 0 && rng() < 0.7) {
    action.segment = Math.floor(rng() * entity.rockSegments.length);
  }
  return action;
}

const comparable = o => ({
  inventory: o.inventory,
  defeated: o.defeated,
  unlockedZones: o.unlockedZones,
  chest: o.chest,
  worldItems: o.worldItems,
  isTransformed: o.isTransformed,
  status: o.status,
  hero: o.hero,
  historyDepth: o.historyDepth,
  air: o.air,
  outOfAir: o.outOfAir
});

/** Declares the tests: runs 0 to RUNS - 1 on every level. */
export const describeEngineDifferential = RUNS => describe('engine vs legacy driver on random clicks', () => {
  for (const levelId of LEVELS) {
    it(`${levelId}: ${RUNS} runs × ${STEPS} random clicks agree step by step`, () => {
      const puzzle = loadFrozenPuzzle(levelId);
      const baseFixture = { level: levelId, puzzle: 'frozen' };
      let compared = 0;
      let progressed = 0;
      let replayedEvents = 0;
      let restarts = 0;
      const reasons = new Set();
      const actionTypes = new Set();
      for (let run = 0; run < RUNS; run++) {
        const rng = createRNG(`${levelId}-${run}`);
        // Ship Wreck starts as a merman (no air); every other run starts as a short-breathed human instead.
        const fixture = levelId === 'shipwreck' && run % 2 === 1
          ? { ...baseFixture, start: { isTransformed: false, air: 4 } }
          : baseFixture;
        let legacy = legacyDriver.init(fixture, {});
        let engine = engineDriver.init(fixture, {});
        for (let i = 0; i < STEPS; i++) {
          const before = legacyDriver.observe(legacy);
          const action = randomAction(rng, levelId, puzzle, before);
          let restarted = false;
          if (action.type !== 'undo') {
            // The View plays a step piece by piece by replaying its events over the state before it.
            const raw = engineStep(engine.game, action, engine.level);
            const folded = raw.events.reduce(applyEngineEvent, engine.game);
            // Lost at sea restarts the level: a new game, not something events describe.
            restarted = raw.events.some(ev => ev.type === 'LevelEvent' && ev.name === 'lostAtSea');
            if (!restarted) expect(owned(folded), `events of ${JSON.stringify(action)}`).toEqual(owned(raw.state));
            replayedEvents += raw.events.filter(changesItemsOrProgress).length;
            actionTypes.add(action.type);
          }
          const l = legacyDriver.step(legacy, action);
          const e = engineDriver.step(engine, action);
          legacy = l.state;
          engine = e.state;
          const lo = legacyDriver.observe(legacy);
          const where = `${levelId} run ${run} step ${i} ${JSON.stringify(action)}`;
          expect(e.rejected ?? null, where).toBe(l.rejected ?? null);
          if (restarted) {
            // Lost at sea: the app starts a new game (the legacy driver restarts from the scenario's start).
            restarts++;
            break;
          }
          expect(comparable(engineDriver.observe(engine)), where).toEqual(comparable(lo));
          compared++;
          if (lo.defeated.length > before.defeated.length) progressed++;
          reasons.add(l.rejected ?? 'accepted');
          if (lo.status === 'won') break;
        }
      }
      if (levelId === 'underwater' || levelId === 'shipwreck') {
        // Air is exercised: drowning happens and is resolved on both drivers.
        expect([...actionTypes]).toEqual(expect.arrayContaining(['confirmOutOfAir']));
        if (levelId === 'shipwreck') expect(restarts).toBeGreaterThan(0);
      }
      // The fuzz is not vacuous: many steps compared, trades happen, and refusals of several kinds occur.
      expect(compared).toBeGreaterThan(RUNS * 5);
      expect(progressed).toBeGreaterThan(RUNS);
      expect(reasons.size).toBeGreaterThanOrEqual(3);
      expect(replayedEvents).toBeGreaterThan(RUNS * 3);
      expect([...actionTypes]).toEqual(expect.arrayContaining(['interact', 'goToCamp', 'chestStore']));
    });
  }
});
