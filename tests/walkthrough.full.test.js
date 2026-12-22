// "Show Solution" plays the actions of `planWalkthrough` on the live engine: on every level and preset they must win,
// without a refusal, a drowning or loot left on the floor.
import { describe, it, expect } from 'vitest';
import { createGameState, planWalkthrough, step } from '../src/engine/index.ts';
import LEVEL_LOGIC_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';

const SEEDS = 5;
const LANTERNFISH_AT = { x: 60, y: 332 };

describe('planWalkthrough wins every generated puzzle', () => {
  for (const [levelId, calls] of Object.entries(LEVEL_PRESET_CALLS)) {
    for (const call of calls) {
      it(`${levelId} ${call.presetId}`, () => {
        const level = LEVEL_LOGIC_REGISTRY[levelId];
        const needsLight = levelId === 'shipwreck_v2';
        for (let i = 0; i < SEEDS; i++) {
          const puzzle = generateLevelPuzzle(level, call.targetSteps, call.numDiggers, `walkthrough-${i}`, call.settings);
          const actions = planWalkthrough(level, puzzle, needsLight ? { lanternfishAt: LANTERNFISH_AT } : {});
          expect(actions, `seed ${i}`).not.toBeNull();
          if (needsLight) expect(actions[0], `seed ${i}`).toMatchObject({ type: 'catchFish', fishType: 'blowfish' });
          let state = createGameState(level, puzzle);
          for (const action of actions) {
            const result = step(state, action, level);
            expect(result.rejected, `seed ${i} ${JSON.stringify(action)}`).toBeUndefined();
            expect(result.state.levelState.outOfAir ?? null).toBeNull();
            state = result.state;
          }
          expect(state.status, `seed ${i}`).toBe('won');
        }
      }, 60000);
    }
  }
});
