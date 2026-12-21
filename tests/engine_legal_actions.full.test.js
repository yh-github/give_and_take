// Property test (docs/HEADLESS_ENGINE_PLAN.md §4): random playthroughs driven by `legalActions` on every level.
// Every action it offers is accepted, every entity the engine would let the hero use is offered, and the state
// invariants hold along the way.
import { describe, it, expect } from 'vitest';
import { createGameState, legalActions, step, tick } from '../src/engine/index.ts';
import { MAX_UNIQUE_ITEMS } from '../src/constants.ts';
import LEVEL_LOGIC_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { createRNG } from '../src/logic/rng.ts';

const RUNS = 10;
const MAX_STEPS = 60;

/** Entities a click (with any single held item, or everything asked for) makes progress on. */
function usableEntityIds(state, level) {
  const held = [...new Set(state.inventory)];
  const usable = [];
  for (const entity of state.puzzle.puzzleEntities) {
    const asked = [...new Set(entity.requires || [])].filter(id => held.includes(id));
    const offers = [[], ...held.map(id => [id]), asked];
    const progresses = offers.some(offer => {
      const { rejected, state: next } = step(state, { type: 'interact', entityId: entity.id, offer }, level);
      return !rejected && (
        next.status !== state.status ||
        next.defeated.length !== state.defeated.length ||
        next.inventory.length !== state.inventory.length ||
        next.hero.form !== state.hero.form
      );
    });
    if (progresses) usable.push(entity.id);
  }
  return usable;
}

describe('legalActions along random playthroughs', () => {
  for (const levelId of Object.keys(LEVEL_LOGIC_REGISTRY)) {
    it(`${levelId}: offers exactly what step accepts, and the invariants hold`, () => {
      const level = LEVEL_LOGIC_REGISTRY[levelId];
      const puzzle = generateLevelPuzzle(level, 5, 1, `legal-actions-${levelId}`);
      expect(puzzle).not.toBeNull();
      const problems = new Set();
      let checked = 0;
      for (let run = 0; run < RUNS; run++) {
        const rng = createRNG(`legal-${levelId}-${run}`);
        let state = createGameState(level, puzzle);
        for (let i = 0; i < MAX_STEPS && state.status === 'playing'; i++) {
          const actions = legalActions(state, level);
          for (const action of actions) {
            checked++;
            const { rejected } = step(state, action, level);
            if (rejected) problems.add(`refused (${rejected.reason}): ${JSON.stringify(action)}`);
          }
          if (!state.levelState.outOfAir) {
            const offered = new Set(actions.map(a => a.entityId));
            for (const id of usableEntityIds(state, level)) {
              if (!offered.has(id)) problems.add(`not offered: ${id} with [${state.inventory}]`);
            }
          }
          if (new Set(state.inventory).size > MAX_UNIQUE_ITEMS) problems.add(`bag over capacity: ${state.inventory}`);
          if (state.levelState.air < 0) problems.add(`negative air: ${state.levelState.air}`);
          if (actions.length === 0) break;
          state = step(state, actions[Math.floor(rng() * actions.length)], level).state;
          if (rng() < 0.2) state = tick(state, 3000, level).state;
        }
      }
      expect([...problems].slice(0, 5)).toEqual([]);
      expect(checked).toBeGreaterThan(0);
    });
  }
});
