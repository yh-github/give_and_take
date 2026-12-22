// Difficulty metrics of the Level Checker (docs/HEADLESS_ENGINE_PLAN.md §5.5).
import { describe, expect, it } from 'vitest';
import { getLevelDefinition } from '../src/engine/index.ts';
import { measureDifficulty } from '../src/logic/difficultyMetrics.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { solvePuzzle } from '../src/logic/solver.ts';
import { formatLadder } from './levelCheck/report.ts';

const level = { id: 'difficulty_stub', name: 'stub', items: [], entities: [], mapNodes: [], mechanics: {} };

const trader = (id, requires, reward, extra = {}) =>
  ({ id, requires, reqType: 'AND', reward, zone: 1, x: 50, y: 50, ...extra });
const pickup = (id, reward) => trader(id, [], reward, { isPreset: true });
const goal = requires => trader('goal', requires, null, { isGoal: true });

function measure(startItems, puzzleEntities, options) {
  const { path, steps } = solvePuzzle(startItems, puzzleEntities, 'goal', level);
  return measureDifficulty({ startItems, puzzleEntities, goalEntityId: 'goal', solution: path, steps }, level, options);
}

const TRAP = [trader('good', ['a'], 'key'), trader('decoy', ['a'], 'junk'), goal(['key'])];

describe('measureDifficulty', () => {
  it('finds no choices in a straight chain', () => {
    expect(measure(['a'], [trader('t1', ['a'], 'b'), trader('t2', ['b'], 'c'), goal(['c'])])).toEqual({
      decisionPoints: 0, branchingFactor: 1, deadEnds: 0, traps: 0, itemsInFlight: 1, undecided: 0
    });
  });

  it('tells a trap from a detour', () => {
    expect(measure(['a'], TRAP)).toMatchObject({ decisionPoints: 1, branchingFactor: 2, deadEnds: 1, traps: 1 });
    const detour = [...TRAP, trader('way_back', ['junk'], 'a')];
    expect(measure(['a'], detour)).toMatchObject({ decisionPoints: 1, deadEnds: 0, traps: 0 });
  });

  it('counts a trap that stays open once, but every moment it can be sprung', () => {
    const entities = [
      trader('t1', ['b'], 'c'), trader('t2', ['c'], 'd'),
      trader('last', ['a', 'd'], 'key'), trader('decoy', ['a'], 'junk'), goal(['key'])
    ];
    expect(measure(['a', 'b'], entities)).toMatchObject({ deadEnds: 3, traps: 1, itemsInFlight: 2 });
  });

  it('counts giving a trader the wrong one of the items it accepts', () => {
    const entities = [
      trader('picky', ['a', 'b'], 'c', { reqType: 'OR' }), trader('t2', ['b'], 'd'), goal(['c', 'd'])
    ];
    expect(measure(['a', 'b'], entities)).toMatchObject({ deadEnds: 1, traps: 1 });
  });

  it('counts trades that need a free item still lying around, and does not carry free items', () => {
    const entities = [pickup('p1', 'a'), pickup('p2', 'x'), trader('t1', ['a'], 'b'), trader('t2', ['x'], 'c'), goal(['b', 'c'])];
    expect(measure([], entities)).toMatchObject({ decisionPoints: 1, branchingFactor: 1.5, itemsInFlight: 2 });
  });

  it('reports a trade it could not settle as undecided, not as a dead end', () => {
    expect(measure(['a'], [...TRAP, trader('way_back', ['junk'], 'a')], { maxProbeStates: 1 }))
      .toMatchObject({ deadEnds: 0, undecided: 1 });
  });

  it('refuses a solution that does not work', () => {
    const puzzle = { startItems: [], puzzleEntities: TRAP, goalEntityId: 'goal', steps: 1, solution: [{ entityId: 'good', usedItems: ['a'] }] };
    expect(() => measureDifficulty(puzzle, level)).toThrow(/refused at "good"/);
  });

  it('remembers the stones already placed in a portal when it looks ahead', () => {
    const portal = {
      ...goal(['a', 'c']), maxPhases: 2,
      portalSections: [{ index: 0, requiredItem: 'a' }, { index: 1, requiredItem: 'c' }]
    };
    const puzzle = {
      startItems: ['a', 'b'], goalEntityId: 'goal', steps: 2,
      puzzleEntities: [trader('t1', ['b'], 'c'), trader('decoy', ['b'], 'junk'), portal],
      solution: [
        { entityId: 'goal', segmentIndex: 0, usedItems: ['a'] },
        { entityId: 't1', usedItems: ['b'] },
        { entityId: 'goal', segmentIndex: 1, usedItems: ['c'] }
      ]
    };
    expect(measureDifficulty(puzzle, { ...level, id: 'ninja_garden' }))
      .toMatchObject({ decisionPoints: 1, deadEnds: 1, traps: 1 });
  });

  it('measures generated puzzles with fish, boats, a transformation and a Moon Gate', () => {
    const sea = getLevelDefinition('underwater');
    expect(measureDifficulty(generateLevelPuzzle(sea, 6, 2, 'difficulty'), sea))
      .toMatchObject({ decisionPoints: 8, traps: 1, undecided: 0 });
    const garden = getLevelDefinition('ninja_garden');
    const metrics = measureDifficulty(generateLevelPuzzle(garden, 5, 2, 'difficulty'), garden);
    expect(metrics.traps).toBeGreaterThan(0);
    expect(metrics.undecided).toBe(0);
  });
});

describe('the ladder section of the report', () => {
  const row = (levelId, presetId, steps, decisionPoints) => ({
    levelId, call: { presetId }, steps: [steps],
    difficulty: [{ decisionPoints, branchingFactor: steps, deadEnds: steps, traps: steps, itemsInFlight: steps, undecided: 0 }]
  });

  it('lists what falls or stays the same between neighbouring presets of one level', () => {
    expect(formatLadder([row('a', 'easy', 5, 4), row('a', 'normal', 6, 3), row('b', 'easy', 1, 1)]))
      .toEqual(['- a, easy → normal: **down**: decision points 4.0 → 3.0']);
    expect(formatLadder([row('a', 'easy', 5, 4), row('a', 'normal', 6, 5)])).toEqual(['Every metric rises with every preset.']);
  });
});
