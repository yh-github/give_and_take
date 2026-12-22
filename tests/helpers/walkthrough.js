import { expect } from 'vitest';
import { createGameState, planWalkthrough, replaySolution, step } from '../../src/engine/index.ts';
import LEVEL_LOGIC_REGISTRY from '../../src/levels/logicRegistry.ts';
import { generateLevelPuzzle } from '../../src/logic/generator.ts';

/** Slow to generate, so not in `npm test`. A level that is not listed here is tested there. */
export const WALKTHROUGHS_IN_FULL_SUITE = ['waterfall_cove', 'underwater', 'deep_cave', 'underground'];

const LANTERNFISH_AT = { x: 60, y: 332 };

/** Plays the "Show Solution" actions on the live engine: they must win without a refusal, a drowning or loot left behind. */
export function expectWalkthroughWins(levelId, puzzle, label) {
  const level = LEVEL_LOGIC_REGISTRY[levelId];
  const needsLight = levelId === 'shipwreck_v2';
  const actions = planWalkthrough(level, puzzle, needsLight ? { lanternfishAt: LANTERNFISH_AT } : {});
  expect(actions, label).not.toBeNull();
  if (needsLight) expect(actions[0], label).toMatchObject({ type: 'catchFish', fishType: 'blowfish' });
  let state = createGameState(level, puzzle);
  for (const action of actions) {
    const result = step(state, action, level);
    expect(result.rejected, `${label} ${JSON.stringify(action)}`).toBeUndefined();
    expect(result.state.levelState.outOfAir ?? null).toBeNull();
    state = result.state;
  }
  expect(state.status, label).toBe('won');
}

/** The engine accepts the solution of a freshly generated puzzle, without preset settings. */
export function expectReplayWins(levelId) {
  const level = LEVEL_LOGIC_REGISTRY[levelId];
  for (const steps of [3, 5]) {
    const puzzle = generateLevelPuzzle(level, steps, 1, `phase6-cert-${levelId}`);
    expect(puzzle, `${steps} steps`).not.toBeNull();
    const { won, failure } = replaySolution(level, puzzle, { allowSurfacing: true });
    expect(won, `${steps} steps: ${failure}`).toBe(true);
  }
}
