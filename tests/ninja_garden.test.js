import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { isPointInVisibilityPolygon } from '../src/logic/visibility.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  GARDEN_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  getNinjaGardenObstacleSegments
} from '../src/levels/ninja_garden/data.ts';
import {
  computeBrazierLightPolygons,
  computeMoonlightPolygon,
  createInitialCritters,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  hopCritters,
  isNinjaCatchableAtSpot,
  isPointInBrazierLight,
  scatterHiddenNinjas
} from '../src/levels/ninja_garden/logic.ts';

describe('Ninja Stone Garden V2 Logic & Raycast Generator', () => {
  it('configures 2.5 vertical screens with raycast obstacle hulls and generates multi-terrace puzzles', () => {
    const level = LEVEL_REGISTRY.ninja_garden;
    expect(level.mechanics.screens).toBe(2.5);
    expect(level.mechanics.isVertical).toBe(true);

    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    expect(segments.length).toBeGreaterThanOrEqual(40);

    for (const [steps, expectedCount] of [
      [3, 3],
      [5, 5],
      [7, 7]
    ]) {
      const puzzle = generateLevelPuzzle(level, steps, 1, `ng-v2-seed-${steps}`);
      expect(puzzle).toBeTruthy();
      const ninjas = puzzle.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
      const goal = puzzle.puzzleEntities.find(e => e.id === puzzle.goalEntityId);

      expect(ninjas).toHaveLength(expectedCount);
      expect(goal?.id).toBe('zen_cairn');
      expect(goal?.maxPhases).toBe(expectedCount);
      expect(puzzle.solution.length).toBeGreaterThan(expectedCount);

      expect(ninjas.some(n => n.hidingKind === 'behind')).toBe(true);
      expect(ninjas.some(n => n.hidingKind === 'shadow')).toBe(true);
      const distinctMethods = new Set(ninjas.map(n => n.hidingMethod));
      expect(distinctMethods.size).toBe(expectedCount >= 5 ? Math.min(6, expectedCount) : expectedCount);

      const distinctTerraces = new Set(
        ninjas.map(n => HIDING_SPOTS.find(s => s.id === n.hidingSpotId)?.terrace).filter(Boolean)
      );
      expect(distinctTerraces.size).toBeGreaterThanOrEqual(2);
    }
  });

  it('casts real 2D raycast shadows under Moonlight and fixed Tōrō stone lanterns', () => {
    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const moonPoly = computeMoonlightPolygon(segments, GARDEN_SCREENS);
    const allLitPolys = computeBrazierLightPolygons(
      GARDEN_BRAZIERS.map(b => b.id),
      segments,
      GARDEN_SCREENS
    );

    const shadowSpots = HIDING_SPOTS.filter(s => s.kind === 'shadow');
    expect(shadowSpots.length).toBeGreaterThanOrEqual(6);

    for (const spot of shadowSpots) {
      // Every ground_shadow spot must sit inside a real Moonlight shadow (occluded by a prop)
      const inMoonlight = isPointInVisibilityPolygon({ x: spot.x, y: spot.y * GARDEN_SCREENS }, moonPoly);
      expect(inMoonlight, `${spot.id} should be shaded from overhead moonlight`).toBe(false);

      // Every ground_shadow spot can be flooded by at least one nearby fixed Tōrō lantern when ON
      const litByAnyToro = isPointInBrazierLight(spot, allLitPolys, GARDEN_SCREENS);
      expect(litByAnyToro, `${spot.id} should be reachable when its nearby Tōrō is ON`).toBe(true);
    }

    // Raycast obstacle occlusion test: obelisk_t3_nw (x=36,y=21) blocks rays between toro_summit_west (26,26) and far NE
    const westPolys = computeBrazierLightPolygons(['toro_summit_west'], segments, GARDEN_SCREENS);
    expect(isPointInBrazierLight({ x: 43, y: 17 }, westPolys, GARDEN_SCREENS)).toBe(false);
    expect(DEFAULT_LIT_BRAZIERS.length).toBe(3);
  });

  it('enforces distinct shadow vs. cover light responses, hide-and-peek cycles, and sleight-of-hand vanishes', () => {
    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const shadowSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_shadow_nw');
    const coverSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_ob_nw_left');
    expect(shadowSpot).toBeTruthy();
    expect(coverSpot).toBeTruthy();

    // Turning on West Summit Tōrō hits both spots with real raycast light
    const litWestPolys = computeBrazierLightPolygons(['toro_summit_west'], segments, GARDEN_SCREENS);
    expect(isPointInBrazierLight(shadowSpot, litWestPolys, GARDEN_SCREENS)).toBe(true);
    expect(isPointInBrazierLight(coverSpot, litWestPolys, GARDEN_SCREENS)).toBe(true);

    // Shadow-hiding ninja IS exposed/catchable by Tōrō light (`exposed_light`) even without dark adaptation!
    const shadowLitPhase = getNinjaPeekPhase('ninja_1', shadowSpot, 5000, 0, true);
    expect(shadowLitPhase.state).toBe('exposed_light');
    expect(isNinjaCatchableAtSpot(shadowSpot, litWestPolys, 0, 2, true, GARDEN_SCREENS)).toBe(true);

    // Cover-hiding ninja DUCKS completely when Tōrō light is ON (`ducked` -> uncatchable + zero eyes)
    const coverLitPhase = getNinjaPeekPhase('ninja_2', coverSpot, 5000, 0, true);
    expect(coverLitPhase.state).toBe('ducked');
    expect(isNinjaCatchableAtSpot(coverSpot, litWestPolys, 3, 2, false, GARDEN_SCREENS)).toBe(false);
    expect(getNinjaEyeGlintStrength(coverSpot, litWestPolys, 3, 2, 'ducked', GARDEN_SCREENS)).toBe(0);

    // When Tōrō is turned OFF, cover ninja alternates between `hidden` and `peeking`, and respects post-scatter cooldown
    const unlitPolys = computeBrazierLightPolygons([], segments, GARDEN_SCREENS);
    expect(getNinjaPeekPhase('ninja_2', coverSpot, 5000, 6500, false).state).toBe('hidden');

    const statesObserved = new Set();
    for (let t = 0; t <= 6000; t += 200) {
      statesObserved.add(getNinjaPeekPhase('ninja_2', coverSpot, t, 0, false, 2000, 2000).state);
    }
    expect(statesObserved.has('hidden')).toBe(true);
    expect(statesObserved.has('peeking')).toBe(true);
    expect(isNinjaCatchableAtSpot(coverSpot, unlitPolys, 2, 2, true, GARDEN_SCREENS)).toBe(true);
    expect(isNinjaCatchableAtSpot(coverSpot, unlitPolys, 1, 2, true, GARDEN_SCREENS)).toBe(false);

    // Sleight-of-hand scatter keeps spots valid and reports `vanishGhosts` ONLY at OLD coordinates
    const { nextSlotMap, vanishGhosts } = scatterHiddenNinjas(
      ['ninja_1', 'ninja_2'],
      { ninja_1: shadowSpot.id, ninja_2: coverSpot.id },
      unlitPolys,
      'scatter-v2-test',
      [shadowSpot.id],
      GARDEN_SCREENS
    );
    expect(nextSlotMap.ninja_1).not.toBe(shadowSpot.id);
    expect(nextSlotMap.ninja_1).not.toBe(nextSlotMap.ninja_2);
    expect(vanishGhosts).toHaveLength(2);
    expect(vanishGhosts[0].x).toBe(shadowSpot.x);
    expect(vanishGhosts[0].y).toBe(shadowSpot.y);

    // Critters record natural start/end perches and slow duration (startled vs. casual wander)
    const critters = createInitialCritters(2, 'ng-c');
    expect(critters).toHaveLength(2);
    const startled = hopCritters(critters, 'ng-c-hop', critters[0].id, { startled: true, nowMs: 1000 });
    expect(startled[0].perchId).not.toBe(critters[0].perchId);
    expect(startled[0].prevPerchId).toBe(critters[0].perchId);
    expect(startled[0].isStartled).toBe(true);
    expect(startled[0].moveDurationMs).toBeGreaterThanOrEqual(1750);

    const wander = hopCritters(critters, 'ng-c-wander', critters[1].id, { startled: false, nowMs: 2000 });
    expect(wander[1].isStartled).toBe(false);
    expect(wander[1].moveDurationMs).toBeGreaterThanOrEqual(2500);
  });
});
