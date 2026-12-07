import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { isPointInVisibilityPolygon } from '../src/logic/visibility.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  FLOOR_PICKUP_SPOTS,
  GARDEN_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  WATER_BUFFALO_HERD,
  getNinjaGardenObstacleSegments
} from '../src/levels/ninja_garden/data.ts';
import {
  computeBrazierLightPolygons,
  computeMoonlightPolygon,
  computeSweepLightPolygon,
  createInitialCritters,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  hopCritters,
  isNinjaCatchableAtSpot,
  isPointIlluminatedForSparkle,
  isPointInBrazierLight,
  scatterHiddenNinjas
} from '../src/levels/ninja_garden/logic.ts';

describe('Ninja Stone Garden V3 Logic & Raycast Generator', () => {
  it('generates solvable V3 Give & Take chains with ninjas, shiny/matte pickups, and multiple sanctuaries', () => {
    const level = LEVEL_REGISTRY.ninja_garden;
    expect(level.mechanics.screens).toBe(2.14);
    expect(level.mechanics.isVertical).toBe(true);

    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    expect(segments.length).toBeGreaterThanOrEqual(40);
    expect(WATER_BUFFALO_HERD).toHaveLength(4);

    for (const [steps, expectedCount] of [
      [3, 3],
      [5, 5],
      [7, 7]
    ]) {
      const puzzle = generateLevelPuzzle(level, steps, 1, `ng-v3-seed-${steps}`);
      expect(puzzle).toBeTruthy();
      const ninjas = puzzle.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
      const shrines = puzzle.puzzleEntities.filter(e => e.id.startsWith('shrine_'));
      const pickups = puzzle.puzzleEntities.filter(e => e.id.startsWith('pickup_'));
      const goal = puzzle.puzzleEntities.find(e => e.id === puzzle.goalEntityId);

      expect(ninjas).toHaveLength(expectedCount);
      expect(shrines.length).toBeGreaterThanOrEqual(2);
      expect(pickups.some(p => p.isShiny)).toBe(true);
      expect(pickups.some(p => !p.isShiny)).toBe(true);
      // Every ninja and stone sanctuary participates in real multi-hop chains (zero free handouts)
      expect(ninjas.every(n => (n.requires || []).length > 0)).toBe(true);
      expect(shrines.every(s => (s.requires || []).length > 0)).toBe(true);
      // Pure Ninjas & Stones theme (zero plants/candles/sakura shrines)
      const allIds = puzzle.puzzleEntities.map(e => `${e.id}:${e.reward || ''}`);
      expect(allIds.join(',')).not.toMatch(/lotus_flower|bamboo_shoot|incense_stick|shrine_sakura/);
      // Caught ninjas meditate right beside where they were spotted (easy recognition)
      for (const n of ninjas) {
        const spot = HIDING_SPOTS.find(s => s.id === n.hidingSpotId);
        expect(spot).toBeTruthy();
        expect(typeof n.meditateX).toBe('number');
        expect(typeof n.meditateY).toBe('number');
        expect(Math.hypot(n.meditateX - spot.x, n.meditateY - spot.y)).toBeLessThanOrEqual(10.5);
      }

      const totalStones = puzzle.puzzleEntities.reduce(
        (sum, ent) => sum + (ent.reward === 'stone_token' ? (ent.rewardCount ?? 1) : 0),
        0
      );
      expect(goal?.id).toBe('zen_cairn');
      expect(goal?.maxPhases).toBe(totalStones);
      expect(puzzle.solution.length).toBeGreaterThan(expectedCount);

      expect(ninjas.some(n => n.hidingKind === 'behind')).toBe(true);
      expect(ninjas.some(n => n.hidingKind === 'shadow')).toBe(true);

      const distinctTerraces = new Set(
        ninjas.map(n => HIDING_SPOTS.find(s => s.id === n.hidingSpotId)?.terrace).filter(Boolean)
      );
      expect(distinctTerraces.size).toBeGreaterThanOrEqual(2);
    }
  });

  it('casts real 2D raycast shadows under Moonlight, fixed Tōrōs, and Hero Quick Light Sweep', () => {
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
      const inMoonlight = isPointInVisibilityPolygon({ x: spot.x, y: spot.y * GARDEN_SCREENS }, moonPoly);
      expect(inMoonlight, `${spot.id} should be shaded from overhead moonlight`).toBe(false);

      const litByAnyToro = isPointInBrazierLight(spot, allLitPolys, GARDEN_SCREENS);
      expect(litByAnyToro, `${spot.id} should be reachable when its nearby Tōrō is ON`).toBe(true);
    }

    // Hero Quick Light Sweep cone reaches unobstructed points & sparkles shiny pickups
    const sweepPoly = computeSweepLightPolygon({ x: 30, y: 13.6 }, segments, GARDEN_SCREENS);
    expect(isPointIlluminatedForSparkle({ x: 37, y: 11.2 }, [], sweepPoly, false, GARDEN_SCREENS)).toBe(true);
    // Lightning reveals shinies cleanly across any coordinate
    expect(isPointIlluminatedForSparkle({ x: 85, y: 88 }, [], null, true, GARDEN_SCREENS)).toBe(true);
    // Infinite-range raycast reflections tint shiny points by light source across the whole map:
    // Summit Tōrō at (26, 13.6) reflects warm amber clear down onto Terrace 1 at (35, 69.6)!
    const summitPoly = computeBrazierLightPolygons(['toro_summit_west'], segments, GARDEN_SCREENS);
    const farAmberRefl = getPointReflectionState(
      { x: 35, y: 69.6 },
      summitPoly,
      null,
      false,
      segments,
      GARDEN_SCREENS
    );
    expect(farAmberRefl.lit).toBe(true);
    expect(farAmberRefl.tint).toBe('amber');
    // Unobstructed in darkness catches silver Moonlight tint instead
    const moonRefl = getPointReflectionState(
      { x: 35, y: 69.6 },
      [],
      null,
      false,
      segments,
      GARDEN_SCREENS
    );
    expect(moonRefl.lit).toBe(true);
    expect(moonRefl.tint).toBe('moon');
    // Blocked inside obelisk shadow (zero direct ray from west summit or moonlight)
    const occluded = getPointReflectionState(
      { x: 38.2, y: 9.8 },
      [],
      null,
      false,
      segments,
      GARDEN_SCREENS
    );
    expect(occluded.lit).toBe(false);
    expect(DEFAULT_LIT_BRAZIERS.length).toBe(3);

    // Every floor pickup (shiny OR matte) becomes directly illuminated when all garden Tōrōs are lit
    for (const pSpot of FLOOR_PICKUP_SPOTS) {
      expect(isPointInBrazierLight(pSpot, allLitPolys, GARDEN_SCREENS), `${pSpot.id} should be clearly lit with all Tōrōs ON`).toBe(true);
    }
  });

  it('enforces shadow/sweep expose vs. cover ducking, buffalo spots, and terrace-locked vanishes', () => {
    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const shadowSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_shadow_nw');
    const coverSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_ob_nw_left');
    const buffaloSpot = HIDING_SPOTS.find(s => s.method === 'buffalo_herd');
    expect(shadowSpot).toBeTruthy();
    expect(coverSpot).toBeTruthy();
    expect(buffaloSpot).toBeTruthy();

    const litWestPolys = computeBrazierLightPolygons(['toro_summit_west'], segments, GARDEN_SCREENS);
    expect(isPointInBrazierLight(shadowSpot, litWestPolys, GARDEN_SCREENS)).toBe(true);
    expect(isPointInBrazierLight(coverSpot, litWestPolys, GARDEN_SCREENS)).toBe(true);

    // Shadow spot exposed by Tōrō OR Light Sweep (`inSweepLight`)
    expect(getNinjaPeekPhase('ninja_1', shadowSpot, 5000, 0, true).state).toBe('exposed_light');
    expect(getNinjaPeekPhase('ninja_1', shadowSpot, 5000, 0, false, 2200, 2400, true).state).toBe('exposed_light');
    expect(isNinjaCatchableAtSpot(shadowSpot, [], 0, 2, true, GARDEN_SCREENS, true)).toBe(true);

    // Cover spot DUCKS under Tōrō light (`ducked`)
    expect(getNinjaPeekPhase('ninja_2', coverSpot, 5000, 0, true).state).toBe('ducked');
    expect(isNinjaCatchableAtSpot(coverSpot, litWestPolys, 3, 2, false, GARDEN_SCREENS)).toBe(false);
    expect(getNinjaEyeGlintStrength(coverSpot, litWestPolys, 3, 2, 'ducked', GARDEN_SCREENS)).toBe(0);

    // Eye reflections ONLY appear for creatures lurking in unlit darkness (clearly lit targets have 0 artificial glare)
    const farMoonRefl = getPointReflectionState({ x: 35, y: 69.6 }, [], null, false, segments, GARDEN_SCREENS);
    expect(farMoonRefl.lit).toBe(true);
    // Directly inside light cone or sweep -> NO eye glare overlay
    expect(getNinjaEyeGlintStrength(shadowSpot, litWestPolys, 0, 2, 'exposed_light', GARDEN_SCREENS, false, farMoonRefl, true)).toBe(0);
    expect(getNinjaEyeGlintStrength(coverSpot, litWestPolys, 2, 2, 'peeking', GARDEN_SCREENS, true, farMoonRefl, false)).toBe(0);
    // Dazzled after leaving light (heroInLight=false, adapt=0 < 2): nearly blind -> no dim glints in dark
    expect(getNinjaEyeGlintStrength(coverSpot, [], 0, 2, 'peeking', GARDEN_SCREENS, false, farMoonRefl, false)).toBe(0);
    // Standing near light source (heroInLight=true) catches distant specular reflection rays in darkness
    expect(getNinjaEyeGlintStrength(coverSpot, [], 0, 2, 'peeking', GARDEN_SCREENS, false, farMoonRefl, true)).toBeGreaterThanOrEqual(0.75);
    // Dark-adapted in darkness (heroInLight=false, adapt=2 >= 2) resolves shadows & eye glints again
    expect(getNinjaEyeGlintStrength(coverSpot, [], 2, 2, 'peeking', GARDEN_SCREENS, false, farMoonRefl, false)).toBeGreaterThanOrEqual(0.68);

    // Unlit cover peeks periodically and strictly stays within same terrace on scatter
    const unlitPolys = computeBrazierLightPolygons([], segments, GARDEN_SCREENS);
    const { nextSlotMap, vanishGhosts } = scatterHiddenNinjas(
      ['ninja_1', 'ninja_2'],
      { ninja_1: shadowSpot.id, ninja_2: coverSpot.id },
      unlitPolys,
      'scatter-v3-test',
      [shadowSpot.id],
      GARDEN_SCREENS
    );
    expect(nextSlotMap.ninja_1).not.toBe(shadowSpot.id);
    const newSpot1 = HIDING_SPOTS.find(s => s.id === nextSlotMap.ninja_1);
    expect(newSpot1?.terrace).toBe(shadowSpot.terrace);
    expect(vanishGhosts).toHaveLength(2);
    expect(vanishGhosts[0].x).toBe(shadowSpot.x);

    // Critter startle vs natural wander
    const critters = createInitialCritters(2, 'ng-c');
    expect(critters).toHaveLength(2);
    const startled = hopCritters(critters, 'ng-c-hop', critters[0].id, { startled: true, nowMs: 1000 });
    expect(startled[0].perchId).not.toBe(critters[0].perchId);
    expect(startled[0].isStartled).toBe(true);
    expect(startled[0].moveDurationMs).toBeGreaterThanOrEqual(1750);

    const wander = hopCritters(critters, 'ng-c-wander', critters[1].id, { startled: false, nowMs: 2000 });
    expect(wander[1].isStartled).toBe(false);
    expect(wander[1].moveDurationMs).toBeGreaterThanOrEqual(2500);
  });
});
