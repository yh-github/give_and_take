import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { HIDING_SPOTS } from '../src/levels/ninja_garden/data.ts';
import {
  createInitialCritters,
  getNinjaEyeGlintStrength,
  hopCritters,
  isNinjaCatchableAtSpot,
  scatterHiddenNinjas
} from '../src/levels/ninja_garden/logic.ts';

describe('Ninja Stone Garden Logic & Generator', () => {
  it('generates solvable 3, 5, and 7 ninja puzzles with mixed behind and shadow spots', () => {
    const level = LEVEL_REGISTRY.ninja_garden;

    for (const [steps, expectedCount] of [
      [3, 3],
      [5, 5],
      [7, 7]
    ]) {
      const puzzle = generateLevelPuzzle(level, steps, 1, `ng-seed-${steps}`);
      expect(puzzle).toBeTruthy();
      const ninjas = puzzle.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
      const goal = puzzle.puzzleEntities.find(e => e.id === puzzle.goalEntityId);

      expect(ninjas).toHaveLength(expectedCount);
      expect(goal?.id).toBe('zen_cairn');
      expect(goal?.maxPhases).toBe(expectedCount);
      expect(puzzle.solution.length).toBeGreaterThan(expectedCount);

      // Verify mix of both 2.5D behind-prop cover and cast-shadow hiding spots + varied methods
      expect(ninjas.some(n => n.hidingKind === 'behind')).toBe(true);
      expect(ninjas.some(n => n.hidingKind === 'shadow')).toBe(true);
      const distinctMethods = new Set(ninjas.map(n => n.hidingMethod));
      expect(distinctMethods.size).toBe(expectedCount >= 5 ? Math.min(6, expectedCount) : expectedCount);
    }
  });

  it('enforces Lantern OFF + dark-adaptation catch rules, eye glints, and scattering', () => {
    const shadowSpot = HIDING_SPOTS.find(s => s.kind === 'shadow');
    const behindSpot = HIDING_SPOTS.find(s => s.kind === 'behind');

    // Cannot catch while Handheld Lantern is ON
    expect(isNinjaCatchableAtSpot(shadowSpot, true, 2, 2, [])).toBe(false);
    expect(isNinjaCatchableAtSpot(behindSpot, true, 2, 2, [])).toBe(false);

    // Cannot catch until dark-adapted
    expect(isNinjaCatchableAtSpot(shadowSpot, false, 1, 2, [])).toBe(false);
    expect(isNinjaCatchableAtSpot(shadowSpot, false, 2, 2, [])).toBe(true);

    // Distant lantern light reveals eye glints beyond spook radius; close lantern clamps them shut
    expect(getNinjaEyeGlintStrength(shadowSpot, { x: shadowSpot.x, y: shadowSpot.y }, true, 0, 2, [])).toBe(0);
    expect(
      getNinjaEyeGlintStrength(shadowSpot, { x: shadowSpot.x + 35, y: shadowSpot.y }, true, 0, 2, [])
    ).toBeGreaterThan(0.5);

    // Scattering moves unfound ninjas to valid unused spots
    const { nextSlotMap, arcs } = scatterHiddenNinjas(
      ['ninja_1', 'ninja_2'],
      { ninja_1: shadowSpot.id, ninja_2: behindSpot.id },
      [],
      'scatter-test',
      [shadowSpot.id]
    );
    expect(nextSlotMap.ninja_1).not.toBe(shadowSpot.id);
    expect(nextSlotMap.ninja_1).not.toBe(nextSlotMap.ninja_2);
    expect(arcs.length).toBeGreaterThan(0);

    // Critters hop across perches cleanly
    const critters = createInitialCritters(2, 'ng-c');
    expect(critters).toHaveLength(2);
    const hopped = hopCritters(critters, 'ng-c-hop', critters[0].id);
    expect(hopped[0].perchId).not.toBe(critters[0].perchId);
  });
});
