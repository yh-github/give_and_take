import { describe, expect, it } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { checkConstraints, getExemptionReason, LEVEL_CONSTRAINTS } from '../src/logic/constraints.ts';
import {
  collectGenerationDiagnostics,
  recordAttempt,
  recordRepair,
  recordSolve,
  recordWrapperRetry,
  withGenerationDiagnostics
} from '../src/logic/generationDiagnostics.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { groupByCoordinates, isMapDataContradiction, sweepPreset } from './levelCheck/sweep.ts';

const { shipwreck, home_village: homeVillage } = LEVEL_REGISTRY;
const NORMAL = { targetSteps: 6, numDiggers: 2, settings: null };

let generated = null;
/** A copy to break, of one freshly generated puzzle. */
const makePuzzle = () => {
  generated ??= generateLevelPuzzle(shipwreck, NORMAL.targetSteps, NORMAL.numDiggers, 'constraints-test');
  return structuredClone(generated);
};
const violationsOf = (puzzle, id, level = shipwreck, request = NORMAL) =>
  checkConstraints(puzzle, level, request).get(id);

describe('Constraint registry', () => {
  it('finds nothing wrong with a generated Ship Wreck puzzle', () => {
    const violations = [...checkConstraints(makePuzzle(), shipwreck, NORMAL).values()].flat();
    expect(violations).toEqual([]);
  });

  it('detects each kind of violation', () => {
    const isTrader = e => e.reward && e.requires?.length;

    const selfTrade = makePuzzle();
    const greedy = selfTrade.puzzleEntities.find(isTrader);
    greedy.requires = [greedy.reward];
    expect(violationsOf(selfTrade, 'valid_trades')).toHaveLength(1);

    const beside = makePuzzle();
    const pickup = beside.puzzleEntities.find(e => e.isPreset && e.reward);
    const consumer = beside.puzzleEntities.find(e => e.requires?.includes(pickup.reward));
    Object.assign(consumer, { x: pickup.x + 1, y: pickup.y });
    expect(violationsOf(beside, 'free_item_separation')[0].points).toEqual([
      { x: pickup.x, y: pickup.y },
      { x: consumer.x, y: consumer.y }
    ]);
    expect(violationsOf(beside, 'entity_spacing')).toHaveLength(1);

    const outside = makePuzzle();
    Object.assign(outside.puzzleEntities.find(isTrader), { x: -20, y: 50 });
    expect(violationsOf(outside, 'reachability')).toHaveLength(1);

    const inWall = makePuzzle();
    const wallPoint = inWall.puzzleEntities.find(isTrader);
    // On the midship bulkhead of the hull.
    Object.assign(wallPoint, { x: 52, y: 39 });
    expect(violationsOf(inWall, 'wall_margin')).toHaveLength(1);

    const missingItem = makePuzzle();
    missingItem.puzzleEntities.find(e => e.isGoal).requires = ['unicorn_horn'];
    expect(violationsOf(missingItem, 'required_items_obtainable')[0].message).toContain('unicorn_horn');
    expect(violationsOf(missingItem, 'solvable')).toHaveLength(1);

    const brokenSolution = makePuzzle();
    brokenSolution.solution = [{ entityId: 'nobody' }];
    expect(violationsOf(brokenSolution, 'solvable')).toHaveLength(1);
    expect(violationsOf(brokenSolution, 'mandatory_entities_used')).toHaveLength(1);

    const request = { targetSteps: 12, settings: null };
    expect(violationsOf({ ...makePuzzle(), steps: 5 }, 'step_band', homeVillage, request)).toHaveLength(1);
    expect(violationsOf({ ...makePuzzle(), steps: 13 }, 'step_band', homeVillage, request)).toHaveLength(0);
  });

  it('declares why a constraint does not apply and leaves it out of the result', () => {
    const separation = LEVEL_CONSTRAINTS.find(c => c.id === 'free_item_separation');
    expect(getExemptionReason(separation, homeVillage, NORMAL)).toBe('tutorial level');
    expect(getExemptionReason(separation, shipwreck, { targetSteps: 4 })).toBe('Easy difficulty');
    expect(getExemptionReason(separation, shipwreck, NORMAL)).toBeNull();
    expect(checkConstraints(makePuzzle(), shipwreck, NORMAL).has('step_band')).toBe(false);
  });
});

describe('Generation diagnostics', () => {
  it('attaches the recorded work to the puzzle, with nested generators adding to the outer one', () => {
    const puzzle = withGenerationDiagnostics(() => {
      recordAttempt();
      recordWrapperRetry();
      return withGenerationDiagnostics(() => {
        recordAttempt();
        recordSolve(false);
        recordSolve(true);
        recordRepair('pickup_swap');
        recordRepair('pickup_swap');
        return { diagnostics: { routeMode: 'loop_wins' } };
      });
    });
    expect(puzzle.diagnostics).toEqual({
      routeMode: 'loop_wins',
      generation: {
        attempts: 2,
        solverCalls: 2,
        rejectedSolves: 1,
        wrapperRetries: 1,
        repairs: [{ id: 'pickup_swap', count: 2 }]
      }
    });
  });

  it('reports the work behind a null puzzle, and stops recording after an error', () => {
    const { result, generation } = collectGenerationDiagnostics(() => withGenerationDiagnostics(() => {
      recordAttempt();
      return null;
    }));
    expect(result).toBeNull();
    expect(generation.attempts).toBe(1);

    expect(() => withGenerationDiagnostics(() => {
      recordAttempt();
      throw new Error('no level');
    })).toThrow('no level');
    recordAttempt();
    expect(collectGenerationDiagnostics(() => null).generation.attempts).toBe(0);
  });

  it('is filled in by every generator that runs on the main thread', () => {
    for (const levelId of ['home_village', 'waterfall_cove', 'underwater', 'shipwreck', 'shipwreck_v2', 'ninja_garden', 'sweet_alien_planet']) {
      const { generation } = generateLevelPuzzle(LEVEL_REGISTRY[levelId], 5, 1, 'diagnostics-test').diagnostics;
      expect(generation.attempts, levelId).toBeGreaterThan(0);
      // Sweet Alien Planet builds its solution with the puzzle: nothing runs out there, so there is nothing to search.
      if (levelId !== 'sweet_alien_planet') expect(generation.solverCalls, levelId).toBeGreaterThan(0);
    }
  });
});

describe('Level Checker sweep', () => {
  const violation = (x, y) => ({ message: `at ${x},${y}`, points: [{ x, y }] });
  const seed = (first, final = []) => ({
    first: new Map([['entity_spacing', first]]),
    final: new Map([['entity_spacing', final]])
  });

  it('flags coordinates that fail on several seeds as map-data contradictions', () => {
    const fixed = violation(10, 20);
    const groups = groupByCoordinates([
      seed([fixed, fixed], [fixed]),
      seed([fixed]),
      seed([violation(33, 44)]),
      seed([])
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ coordinates: '(10,20)', seeds: 2, finalSeeds: 1 });
    expect(isMapDataContradiction(groups[0], 4)).toBe(true);
    expect(isMapDataContradiction(groups[1], 4)).toBe(false);
    // Two hits in a hundred seeds are chance, not a pattern.
    expect(isMapDataContradiction(groups[0], 100)).toBe(false);
  });

  it('counts a generation that throws as a failure', () => {
    const call = { presetId: 'broken', targetSteps: 6, numDiggers: 2, settings: null };
    const original = shipwreck.generatePuzzle;
    shipwreck.generatePuzzle = () => {
      throw new Error('boom');
    };
    try {
      const row = sweepPreset('shipwreck', call, 2);
      expect(row.failures).toHaveLength(2);
      expect(row.failures[0]).toContain('boom');
    } finally {
      shipwreck.generatePuzzle = original;
    }
  });
});
