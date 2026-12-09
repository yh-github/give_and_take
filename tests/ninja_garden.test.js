import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import STRINGS from '../src/strings.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { isPointInVisibilityPolygon } from '../src/logic/visibility.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  FLOOR_PICKUP_SPOTS,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  LOW_COVER_PROPS,
  SANCTUARY_SPECS,
  WATER_BUFFALO_HERD,
  entities as GARDEN_ENTITIES,
  getNinjaGardenObstacleSegments
} from '../src/levels/ninja_garden/data.ts';
import {
  clampGardenDarkStep,
  computeBrazierLightPolygons,
  computeGardenWalkDurationMs,
  computeMoonlightPolygon,
  computeSweepLightPolygon,
  createInitialCritters,
  fleeNinjasFromLight,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  hopCritters,
  isGardenPointClickable,
  isNinjaCatchableAtSpot,
  isPointIlluminatedForSparkle,
  isPointInBrazierLight,
  scatterHiddenNinjas
} from '../src/levels/ninja_garden/logic.ts';
import { gardenYToZ } from '../src/levels/ninja_garden/components.tsx';
import { NINJA_GARDEN_PRESETS } from '../src/levels/ninja_garden/presets.ts';

describe('Ninja Stone Garden V3 Logic & Raycast Generator', () => {
  it('generates solvable procedural V3 Give & Take chains with variety across seeds', () => {
    const level = LEVEL_REGISTRY.ninja_garden;
    expect(level.mechanics.screens).toBe(2.14);
    expect(level.mechanics.isVertical).toBe(true);

    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    expect(segments.length).toBeGreaterThanOrEqual(40);
    expect(WATER_BUFFALO_HERD).toHaveLength(4);

    // Data consistency & i18n coverage
    const altarTemplate = GARDEN_ENTITIES.find(e => e.id === 'shrine_lantern_altar');
    const altarSpec = SANCTUARY_SPECS.find(s => s.id === 'shrine_lantern_altar');
    expect(altarTemplate?.name).toBe(altarSpec?.name);
    const summitBoulderSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_top_boulder');
    expect(summitBoulderSpot?.zone).toBe(3);

    for (const lang of ['en', 'he']) {
      for (const itemId of ['moon_shard', 'gold_koban', 'brass_mirror', 'stone_seal', 'shinobi_scroll', 'smoke_pouch', 'stone_token']) {
        expect(STRINGS[lang].items[itemId], `${lang}.items.${itemId}`).toBeTruthy();
      }
      for (const shrineId of ['shrine_monolith', 'shrine_koi_basin', 'shrine_lantern_altar', 'shrine_komainu']) {
        expect(STRINGS[lang].entities[shrineId], `${lang}.entities.${shrineId}`).toBeTruthy();
      }
    }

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

    // Multiple seeds produce varied procedural trade graphs & sanctuary subsets
    const signatures = new Set();
    for (let i = 0; i < 6; i++) {
      const p = generateLevelPuzzle(level, 5, 1, `procedural-variety-${i}`);
      expect(p).toBeTruthy();
      const sig = p.puzzleEntities
        .filter(e => e.id.startsWith('shrine_') || e.id.startsWith('ninja_'))
        .map(e => `${e.id}:${(e.requires || []).join('+')}=>${e.reward}`)
        .join('|');
      signatures.add(sig);
    }
    expect(signatures.size).toBeGreaterThanOrEqual(3);
  });

  it('casts real 2D raycast shadows, gates dark click reach, and scales deliberate walk speed', () => {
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

    // Infinite-range raycast reflections tint shiny points by light source across the whole map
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
    const occluded = getPointReflectionState(
      { x: 38.2, y: 9.8 },
      [],
      null,
      false,
      segments,
      GARDEN_SCREENS
    );
    expect(occluded.lit).toBe(false);
    expect(DEFAULT_LIT_BRAZIERS).toEqual(['toro_pavilion']);

    // Every floor pickup (shiny OR matte) becomes directly illuminated when all garden Tōrōs are lit
    for (const pSpot of FLOOR_PICKUP_SPOTS) {
      expect(isPointInBrazierLight(pSpot, allLitPolys, GARDEN_SCREENS), `${pSpot.id} should be clearly lit with all Tōrōs ON`).toBe(true);
    }

    // Preset adaptMoves have been raised (+1 step) so darkness lingers longer
    expect(NINJA_GARDEN_PRESETS.easy.adaptMoves).toBe(3);
    expect(NINJA_GARDEN_PRESETS.normal.adaptMoves).toBe(3);
    expect(NINJA_GARDEN_PRESETS.hard.adaptMoves).toBe(4);

    // Darkness click reachability: distant unseen summit is blocked while dazzled at camp,
    // nearby dark steps work, lit Tōrō zones are always clickable, and adapted reach expands
    const campPos = { x: 14, y: 90.7 };
    expect(isGardenPointClickable({ x: 50, y: 12 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS)).toBe(false);
    expect(isGardenPointClickable({ x: 24, y: 86 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS)).toBe(true);
    // Mid-distance (~42 units) is blocked when dazzled (0/3), allowed when scotopic (3/3)
    expect(isGardenPointClickable({ x: 14, y: 71 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS)).toBe(false);
    expect(isGardenPointClickable({ x: 14, y: 71 }, campPos, [], null, 3, 3, false, GARDEN_SCREENS)).toBe(true);
    // Lit Tōrō target is always clickable regardless of distance
    expect(isGardenPointClickable({ x: 26, y: 13.6 }, campPos, summitPoly, null, 0, 3, false, GARDEN_SCREENS)).toBe(true);

    // Walk duration scales deliberately with vertical distance
    const shortWalk = computeGardenWalkDurationMs({ x: 14, y: 90 }, { x: 20, y: 88 }, GARDEN_SCREENS);
    const longWalk = computeGardenWalkDurationMs({ x: 14, y: 90 }, { x: 50, y: 10 }, GARDEN_SCREENS);
    expect(shortWalk).toBeGreaterThanOrEqual(320);
    expect(longWalk).toBeGreaterThan(shortWalk);
    expect(longWalk).toBeLessThanOrEqual(1800);

    // Top stairs illumination via Stairway Lantern Monk (`monk_stairs_top`)
    const stairsMonkPolys = computeBrazierLightPolygons(['monk_stairs_top'], segments, GARDEN_SCREENS);
    for (const stairPt of [{ x: 50, y: 19 }, { x: 50, y: 24 }, { x: 50, y: 29 }]) {
      expect(isPointInBrazierLight(stairPt, stairsMonkPolys, GARDEN_SCREENS)).toBe(true);
    }

    // New stone props & clickable Lantern Monks are present
    expect(GARDEN_PROPS.some(p => p.kind === 'stone_jizo')).toBe(true);
    expect(LOW_COVER_PROPS.some(p => p.kind === 'iwakura')).toBe(true);
    expect(GARDEN_BRAZIERS.some(b => b.id === 'monk_stairs_top' && b.kind === 'lantern_monk')).toBe(true);

    // Option A cautious dark-step clamping
    const clampedDazzled = clampGardenDarkStep({ x: 50, y: 12 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS);
    expect(clampedDazzled.clamped).toBe(true);
    expect(Math.hypot(clampedDazzled.point.x - campPos.x, (clampedDazzled.point.y - campPos.y) * GARDEN_SCREENS)).toBeLessThanOrEqual(30);
    const clampedScotopic = clampGardenDarkStep({ x: 50, y: 12 }, campPos, [], null, 3, 3, false, GARDEN_SCREENS);
    expect(clampedScotopic.clamped).toBe(true);
    expect(
      Math.hypot(clampedScotopic.point.x - campPos.x, (clampedScotopic.point.y - campPos.y) * GARDEN_SCREENS)
    ).toBeGreaterThan(
      Math.hypot(clampedDazzled.point.x - campPos.x, (clampedDazzled.point.y - campPos.y) * GARDEN_SCREENS)
    );
    const litTarget = clampGardenDarkStep({ x: 26, y: 13.6 }, campPos, summitPoly, null, 0, 3, false, GARDEN_SCREENS);
    expect(litTarget.clamped).toBe(false);
    expect(litTarget.point).toEqual({ x: 26, y: 13.6 });
  });

  it('unifies light-fleeing behavior, smoke-bomb relocation, and Z-index layering below darkness veil', () => {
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

    // Unified rule: ALL ninjas duck/flee under Tōrō light OR Light Sweep (`ducked`, never catchable in light)
    expect(getNinjaPeekPhase('ninja_1', shadowSpot, 5000, 0, true).state).toBe('ducked');
    expect(getNinjaPeekPhase('ninja_1', shadowSpot, 5000, 0, false, 2200, 2400, true).state).toBe('ducked');
    expect(isNinjaCatchableAtSpot(shadowSpot, litWestPolys, 3, 3, true, GARDEN_SCREENS, false)).toBe(false);
    expect(isNinjaCatchableAtSpot(shadowSpot, [], 3, 3, true, GARDEN_SCREENS, true)).toBe(false);

    expect(getNinjaPeekPhase('ninja_2', coverSpot, 5000, 0, true).state).toBe('ducked');
    expect(isNinjaCatchableAtSpot(coverSpot, litWestPolys, 3, 3, false, GARDEN_SCREENS)).toBe(false);
    expect(getNinjaEyeGlintStrength(coverSpot, litWestPolys, 3, 3, 'ducked', GARDEN_SCREENS)).toBe(0);

    // Turning on a Tōrō flushes ninjas caught inside its cone to unlit spots with `light_flee` ghosts
    const { fledIds, nextSlotMap: fledSlotMap, vanishGhosts: fleeGhosts } = fleeNinjasFromLight(
      ['ninja_1', 'ninja_2'],
      { ninja_1: shadowSpot.id, ninja_2: coverSpot.id },
      litWestPolys,
      'flee-test',
      GARDEN_SCREENS
    );
    expect(fledIds).toEqual(['ninja_1', 'ninja_2']);
    expect(fleeGhosts).toHaveLength(2);
    expect(fleeGhosts.every(g => g.reason === 'light_flee')).toBe(true);
    for (const nid of fledIds) {
      const destSpot = HIDING_SPOTS.find(s => s.id === fledSlotMap[nid]);
      expect(destSpot).toBeTruthy();
      expect(isPointInBrazierLight(destSpot, litWestPolys, GARDEN_SCREENS)).toBe(false);
    }

    // Shared Z-index sorter keeps all ground props strictly below darkness veil (`185`)
    for (const y of [0, 5.5, 50, 89.5, 100]) {
      expect(gardenYToZ(y)).toBeLessThan(185);
    }

    // Eye reflections ONLY appear for creatures lurking in unlit darkness
    const farMoonRefl = getPointReflectionState({ x: 35, y: 69.6 }, [], null, false, segments, GARDEN_SCREENS);
    expect(farMoonRefl.lit).toBe(true);
    expect(getNinjaEyeGlintStrength(shadowSpot, litWestPolys, 0, 3, 'ducked', GARDEN_SCREENS, false, farMoonRefl, true)).toBe(0);
    expect(getNinjaEyeGlintStrength(coverSpot, litWestPolys, 3, 3, 'peeking', GARDEN_SCREENS, true, farMoonRefl, false)).toBe(0);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 0, 3, 'peeking', GARDEN_SCREENS, false, farMoonRefl, false)).toBe(0);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 0, 3, 'peeking', GARDEN_SCREENS, false, farMoonRefl, true)).toBeGreaterThanOrEqual(0.75);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 3, 3, 'peeking', GARDEN_SCREENS, false, farMoonRefl, false)).toBeGreaterThanOrEqual(0.68);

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
