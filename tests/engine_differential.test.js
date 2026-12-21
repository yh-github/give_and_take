// Differential fuzz (docs/HEADLESS_ENGINE_PLAN.md Phase 1): random clicks on every frozen fixture must give the
// same outcome on the engine as on the legacy driver (today's GameInstance rules from the pure helpers).
// Air is not modelled by the engine until Phase 4, so a run stops where the legacy driver runs out of air.
import { describe, it, expect } from 'vitest';
import { legacyDriver } from './scenarios/legacyDriver.ts';
import { engineDriver } from './scenarios/engineDriver.ts';
import { createRNG } from '../src/logic/rng.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const LEVELS = ['home_village', 'underground', 'underwater', 'deep_cave', 'shipwreck', 'ninja_garden'];
const RUNS = 12;
const STEPS = 40;

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

function randomAction(rng, puzzle, observed) {
  if (observed.historyDepth > 0 && rng() < 0.08) return { type: 'undo' };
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
  historyDepth: o.historyDepth
});

describe('engine vs legacy driver on random clicks', () => {
  for (const levelId of LEVELS) {
    it(`${levelId}: ${RUNS} runs × ${STEPS} random clicks agree step by step`, () => {
      const puzzle = loadFrozenPuzzle(levelId);
      const fixture = { level: levelId, puzzle: 'frozen' };
      let compared = 0;
      let progressed = 0;
      const reasons = new Set();
      for (let run = 0; run < RUNS; run++) {
        const rng = createRNG(`${levelId}-${run}`);
        let legacy = legacyDriver.init(fixture, {});
        let engine = engineDriver.init(fixture, {});
        for (let i = 0; i < STEPS; i++) {
          const before = legacyDriver.observe(legacy);
          const action = randomAction(rng, puzzle, before);
          const l = legacyDriver.step(legacy, action);
          const e = engineDriver.step(engine, action);
          legacy = l.state;
          engine = e.state;
          const lo = legacyDriver.observe(legacy);
          if (lo.outOfAir || l.rejected === 'not_enough_air') break;
          const where = `${levelId} run ${run} step ${i} ${JSON.stringify(action)}`;
          expect(e.rejected ?? null, where).toBe(l.rejected ?? null);
          expect(comparable(engineDriver.observe(engine)), where).toEqual(comparable(lo));
          compared++;
          if (lo.defeated.length > before.defeated.length) progressed++;
          reasons.add(l.rejected ?? 'accepted');
          if (lo.status === 'won') break;
        }
      }
      // The fuzz is not vacuous: many steps compared, trades happen, and refusals of several kinds occur.
      expect(compared).toBeGreaterThan(RUNS * 5);
      expect(progressed).toBeGreaterThan(RUNS);
      expect(reasons.size).toBeGreaterThanOrEqual(3);
    });
  }
});
