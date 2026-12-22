import { describe, expect, it } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { findSillyFreeItemPairs } from '../src/logic/antiSilliness.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { evaluateEntityTrade, isValidEntityTrade, sanitizePuzzleEntities } from '../src/logic/rules.ts';
import { buildHomeVillageLayout, buildHomeVillageNodes } from '../src/levels/home_village/data.ts';
import { RIVER_KNOB_DEFS } from '../src/levels/home_village/presets.ts';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';

const generate = (levelId, presetId, k) => {
  const { targetSteps, numDiggers, settings } = LEVEL_PRESET_CALLS[levelId].find(c => c.presetId === presetId);
  const seed = `level-check-${levelId}-${presetId}-${k}`;
  return generateLevelPuzzle(LEVEL_REGISTRY[levelId], targetSteps, numDiggers, seed, settings);
};

/** The first candidate was right: nothing was regenerated and the solver rejected nothing. */
const FIRST_TRY = { attempts: 1, solverCalls: 1, rejectedSolves: 0, wrapperRetries: 0 };

describe('False-profit trades', () => {
  const trap = { id: 't', zone: 3, requires: ['pearl', 'doubloon'], reqType: 'AND', reward: 'doubloon', isFalseProfit: true };

  it('may ask for the item they give only when declared, costing something else, and never paying a profit', () => {
    expect(isValidEntityTrade(trap)).toBe(true);
    expect(isValidEntityTrade({ ...trap, isFalseProfit: undefined })).toBe(false);
    expect(isValidEntityTrade({ ...trap, rewardCount: 2 })).toBe(false);
    expect(isValidEntityTrade({ ...trap, reqType: 'OR' })).toBe(false);
    expect(isValidEntityTrade({ ...trap, requires: ['doubloon'] })).toBe(false);
    expect(sanitizePuzzleEntities([trap], [])[0].requires).toEqual(['pearl', 'doubloon']);
  });

  it.each(['hard', 'expert'])('Under the Sea %s: the coin trap takes a relic and gains no coins', presetId => {
    const traps = generate('underwater', presetId, 0).puzzleEntities.filter(e => e.isFalseProfit);
    expect(traps).toHaveLength(1);
    const [relic] = traps[0].requires.filter(id => id !== 'doubloon');
    const inventory = [relic, 'doubloon', 'doubloon'];
    const trade = evaluateEntityTrade(inventory, traps[0]);
    expect(trade.canDefeat).toBe(true);
    expect(trade.nextInventory).toEqual(['doubloon', 'doubloon']);
  });
});

describe('Generators satisfy their constraints without retrying', () => {
  // Crowded seabeds where the mounds had no spot away from the doubloon buyers, so the puzzle was regenerated.
  it.each([['hard', 96], ['hard', 172], ['hard', 410], ['expert', 217]])('Under the Sea %s, seed %i', (presetId, k) => {
    const puzzle = generate('underwater', presetId, k);
    expect(puzzle.diagnostics.generation).toMatchObject(FIRST_TRY);
    expect(findSillyFreeItemPairs(puzzle.puzzleEntities, LEVEL_REGISTRY.underwater)).toEqual([]);
  });

  it.each(['normal', 'hard', 'expert'])('Ship Wreck v2 %s', presetId => {
    for (let k = 0; k < 10; k++) {
      const puzzle = generate('shipwreck_v2', presetId, k);
      expect(puzzle.diagnostics.generation, `seed ${k}`).toMatchObject(FIRST_TRY);
      expect(findSillyFreeItemPairs(puzzle.puzzleEntities, LEVEL_REGISTRY.shipwreck_v2)).toEqual([]);
    }
  });

  it.each(['easy', 'normal', 'hard', 'expert'])('Home Village %s', presetId => {
    for (let k = 0; k < 10; k++) {
      expect(generate('home_village', presetId, k).diagnostics.generation, `seed ${k}`).toMatchObject(FIRST_TRY);
    }
  });

  it('Home Village: every steps setting the slider offers is honoured', () => {
    const { min, max } = RIVER_KNOB_DEFS.targetSteps;
    for (let steps = min; steps <= max; steps++) {
      const puzzle = generateLevelPuzzle(LEVEL_REGISTRY.home_village, steps, 0, `slider-${steps}`, null);
      expect(puzzle.steps, `setting ${steps}`).toBe(steps + 1);
      expect(puzzle.diagnostics.generation, `setting ${steps}`).toMatchObject(FIRST_TRY);
    }
  });

  it.each(['easy', 'normal', 'hard', 'expert'])('Ninja Garden %s', presetId => {
    for (let k = 0; k < 10; k++) {
      expect(generate('ninja_garden', presetId, k).diagnostics.generation, `seed ${k}`).toMatchObject(FIRST_TRY);
    }
  });

  it('Home Village keeps its fixed spots apart at every size', () => {
    for (const steps of [8, 10, 12, 14]) {
      const layout = buildHomeVillageLayout(steps);
      const nodes = buildHomeVillageNodes(layout);
      const spots = [...nodes.northTreeNodes, ...nodes.northTraderNodes, ...nodes.northForageNodes, nodes.raftGoalNode];
      spots.forEach((a, i) => {
        for (const b of spots.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, (a.y - b.y) * layout.screens), `${steps}: ${a.x} / ${b.x}`).toBeGreaterThanOrEqual(8);
        }
      });
    }
  });
});
