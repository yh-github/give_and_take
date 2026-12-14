import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import STRINGS from '../src/strings.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { assessPuzzleDifficulty } from '../src/logic/solver.ts';
import { isPointInVisibilityPolygon } from '../src/logic/visibility.ts';
import {
  getCompletedPortalSectionIndices,
  isSectionedPortal,
  isSectionedPortalComplete
} from '../src/logic/rules.ts';
import {
  DEFAULT_LIT_BRAZIERS,
  FLOOR_PICKUP_SPOTS,
  GARDEN_BRAZIERS,
  GARDEN_PROPS,
  GARDEN_RETAINING_WALLS,
  GARDEN_SCREENS,
  GARDEN_STAIR_RECTS,
  HIDING_SPOTS,
  LOW_COVER_PROPS,
  PORTAL_STONE_IDS,
  SANCTUARY_SPECS,
  TEA_PAVILION_CAMP,
  TEMPLE_GONG_POS,
  THEMATIC_BARTER_IDS,
  WATER_BUFFALO_HERD,
  entities as GARDEN_ENTITIES,
  getNinjaGardenMovementPolygons,
  getNinjaGardenMovementSegments,
  getNinjaGardenObstacleSegments,
  isPointInGardenWallOrPond,
  isWalkableGardenGround
} from '../src/levels/ninja_garden/data.ts';
import {
  NINJA_PROXIMITY_HIDE_RADIUS,
  clampGardenDarkStep,
  computeBrazierLightPolygons,
  computeGardenWalkDurationMs,
  computeGardenWalkPath,
  computeGardenWindDelaySec,
  computeLightningFlashIntensity,
  computeMoonlightPolygon,
  computeNinjaGardenProgress,
  computeSweepLightPolygon,
  GARDEN_WIND_CYCLE_SEC,
  createInitialCritters,
  findNearestGardenStandPoint,
  fleeNinjasFromLight,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  hopCritters,
  isGardenPointClickable,
  isGardenStandable,
  isHeroTooCloseToSpot,
  isNinjaCatchableAtSpot,
  isPointIlluminatedForSparkle,
  isPointInBrazierLight,
  scatterHiddenNinjas
} from '../src/levels/ninja_garden/logic.ts';
import { gardenYToZ } from '../src/levels/ninja_garden/components.tsx';
import { resolveNinjaVisualPose } from '../src/levels/ninja_garden/pose.ts';
import { NINJA_GARDEN_PRESETS, normalizeNinjaGardenSettings } from '../src/levels/ninja_garden/presets.ts';

describe('Ninja Stone Garden Logic & Raycast Generator', () => {
  it('generates solvable procedural all-stone + thematic barter chains across all 4 presets', () => {
    const level = LEVEL_REGISTRY.ninja_garden;
    expect(level.mechanics.screens).toBe(2.14);
    expect(level.mechanics.isVertical).toBe(true);

    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    expect(segments.length).toBeGreaterThanOrEqual(40);
    expect(WATER_BUFFALO_HERD).toHaveLength(4);
    expect(TEMPLE_GONG_POS.x).toBeGreaterThan(20);

    // Data consistency & i18n coverage
    const altarTemplate = GARDEN_ENTITIES.find(e => e.id === 'shrine_lantern_altar');
    const altarSpec = SANCTUARY_SPECS.find(s => s.id === 'shrine_lantern_altar');
    expect(altarTemplate?.name).toBe(altarSpec?.name);
    const summitBoulderSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_top_boulder');
    expect(summitBoulderSpot?.zone).toBe(3);

    for (const lang of ['en', 'he']) {
      for (const itemId of [...PORTAL_STONE_IDS, 'gold_koban', 'shinobi_scroll', 'pond_lily']) {
        expect(STRINGS[lang].items[itemId], `${lang}.items.${itemId}`).toBeTruthy();
      }
      for (const shrineId of ['shrine_monolith', 'shrine_koi_basin', 'shrine_lantern_altar', 'shrine_komainu']) {
        expect(STRINGS[lang].entities[shrineId], `${lang}.entities.${shrineId}`).toBeTruthy();
      }
    }

    for (const [presetId, expectedSections, expectedNinjas] of [
      ['easy', 2, 3],
      ['normal', 3, 5],
      ['hard', 4, 6],
      ['expert', 5, 7]
    ]) {
      const preset = NINJA_GARDEN_PRESETS[presetId];
      expect(preset.portalSections).toBe(expectedSections);
      expect(preset.ninjaCount).toBe(expectedNinjas);

      const puzzle = generateLevelPuzzle(level, preset.targetSteps, preset.critterCount, `ng-v4-${presetId}`, preset);
      expect(puzzle).toBeTruthy();
      const ninjas = puzzle.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
      const shrines = puzzle.puzzleEntities.filter(e => e.id.startsWith('shrine_'));
      const pickups = puzzle.puzzleEntities.filter(e => e.id.startsWith('pickup_'));
      const goal = puzzle.puzzleEntities.find(e => e.id === puzzle.goalEntityId);

      expect(ninjas).toHaveLength(expectedNinjas);
      expect(shrines.length).toBeGreaterThanOrEqual(2);
      expect(pickups.some(p => p.isShiny)).toBe(true);
      expect(pickups.some(p => !p.isShiny)).toBe(true);
      expect(pickups.every(p => THEMATIC_BARTER_IDS.includes(p.reward))).toBe(true);
      expect(pickups.every(p => !PORTAL_STONE_IDS.includes(p.reward))).toBe(true);
      expect(ninjas.every(n => (n.requires || []).length > 0)).toBe(true);
      expect(shrines.every(s => (s.requires || []).length > 0)).toBe(true);

      // Traders ONLY reward stones and never reward thematic floor items (pond_lily, gold_koban, shinobi_scroll)
      for (const trader of [...ninjas, ...shrines]) {
        expect(THEMATIC_BARTER_IDS).not.toContain(trader.reward);
        expect(PORTAL_STONE_IDS).toContain(trader.reward);
      }

      // Non-Easy difficulties must have genuine anti-greedy traps (`greedyTrapCount >= 1`),
      // and Hard/Expert include portal-stone reinvestment (`requires` uses a portal stone)
      if (presetId !== 'easy') {
        const diff = assessPuzzleDifficulty([], puzzle.puzzleEntities, puzzle.goalEntityId, level, {
          startPos: TEA_PAVILION_CAMP,
          includeGreedyCheck: true
        });
        expect(diff.greedyTrapCount).toBeGreaterThanOrEqual(1);
      }
      if (presetId === 'hard' || presetId === 'expert') {
        const goalReqSet = new Set((goal?.portalSections || []).map(s => s.requiredItem));
        const hasReinvestmentTrader = [...ninjas, ...shrines].some(tr =>
          (tr.requires || []).some(req => goalReqSet.has(req))
        );
        expect(hasReinvestmentTrader).toBe(true);
      }

      // No stone_token, brass_mirror, smoke_pouch, or lantern_monk remnants
      const allIds = puzzle.puzzleEntities.map(e => `${e.id}:${e.reward || ''}`);
      expect(allIds.join(',')).not.toMatch(/stone_token|brass_mirror|smoke_pouch/);

      // Sectioned Moon-Gate Portal uses distinct core stones
      expect(goal?.id).toBe('zen_cairn');
      expect(isSectionedPortal(goal)).toBe(true);
      expect(goal?.portalSections).toHaveLength(expectedSections);
      const secItems = (goal?.portalSections || []).map(s => s.requiredItem);
      expect(new Set(secItems).size).toBe(expectedSections);
      for (const reqItem of secItems) {
        expect(PORTAL_STONE_IDS).toContain(reqItem);
      }

      // Sectioned portal completion helpers
      expect(getCompletedPortalSectionIndices(goal, [])).toEqual([]);
      expect(isSectionedPortalComplete(goal, [])).toBe(false);
      const partialDefs = (goal?.portalSections || []).slice(0, -1).map(s => `zen_cairn#sec${s.index}`);
      expect(getCompletedPortalSectionIndices(goal, partialDefs)).toHaveLength(expectedSections - 1);
      expect(isSectionedPortalComplete(goal, partialDefs)).toBe(false);
      const fullDefs = (goal?.portalSections || []).map(s => `zen_cairn#sec${s.index}`);
      expect(isSectionedPortalComplete(goal, fullDefs)).toBe(true);

      // Caught ninjas meditate right beside where they were spotted
      for (const n of ninjas) {
        const spot = HIDING_SPOTS.find(s => s.id === n.hidingSpotId);
        expect(spot).toBeTruthy();
        expect(typeof n.meditateX).toBe('number');
        expect(typeof n.meditateY).toBe('number');
        expect(Math.hypot(n.meditateX - spot.x, n.meditateY - spot.y)).toBeLessThanOrEqual(10.5);
      }

      expect(puzzle.solution.length).toBeGreaterThan(expectedNinjas);
      expect(ninjas.some(n => n.hidingKind === 'behind')).toBe(true);
      expect(ninjas.some(n => n.hidingKind === 'shadow')).toBe(true);

      const distinctTerraces = new Set(
        ninjas.map(n => HIDING_SPOTS.find(s => s.id === n.hidingSpotId)?.terrace).filter(Boolean)
      );
      expect(distinctTerraces.size).toBeGreaterThanOrEqual(2);
    }

    // Multiple seeds produce varied procedural trade graphs & portal stone combinations
    const signatures = new Set();
    for (let i = 0; i < 6; i++) {
      const p = generateLevelPuzzle(level, 5, 2, `procedural-variety-${i}`);
      expect(p).toBeTruthy();
      const goal = p.puzzleEntities.find(e => e.id === 'zen_cairn');
      const sig = `${(goal?.portalSections || []).map(s => s.requiredItem).join(',')}::${p.puzzleEntities
        .filter(e => e.id.startsWith('shrine_') || e.id.startsWith('ninja_'))
        .map(e => `${e.id}:${(e.requires || []).join('+')}=>${e.reward}`)
        .join('|')}`;
      signatures.add(sig);
    }
    expect(signatures.size).toBeGreaterThanOrEqual(3);
  });

  it('enforces Option 7A strict eye/gem reflections, multi-stroke lightning, and proximity hiding', () => {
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

    // Option 7A: Reflections ONLY occur with lit lantern rays, debug sweep, or lightning (ZERO with no lights!)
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

    const noLightRefl = getPointReflectionState(
      { x: 35, y: 69.6 },
      [],
      null,
      false,
      segments,
      GARDEN_SCREENS
    );
    expect(noLightRefl.lit).toBe(false);
    expect(noLightRefl.tint).toBeNull();
    expect(DEFAULT_LIT_BRAZIERS).toEqual(['toro_pavilion']);

    // Multi-stroke lightning curve: stroke 1 -> 60ms dark gap -> stroke 2 -> decay -> 0
    expect(computeLightningFlashIntensity(30)).toBeGreaterThan(0.85);
    expect(computeLightningFlashIntensity(120)).toBeLessThan(0.25);
    expect(computeLightningFlashIntensity(220)).toBeGreaterThan(0.85);
    expect(computeLightningFlashIntensity(420)).toBeGreaterThan(0);
    expect(computeLightningFlashIntensity(520)).toBe(0);

    // Every floor pickup (shiny OR matte) becomes directly illuminated when all garden Tōrōs are lit
    for (const pSpot of FLOOR_PICKUP_SPOTS) {
      expect(isPointInBrazierLight(pSpot, allLitPolys, GARDEN_SCREENS), `${pSpot.id} should be clearly lit with all Tōrōs ON`).toBe(true);
    }

    // Preset adaptMoves scale 2 / 3 / 3 / 4
    expect(NINJA_GARDEN_PRESETS.easy.adaptMoves).toBe(2);
    expect(NINJA_GARDEN_PRESETS.normal.adaptMoves).toBe(3);
    expect(NINJA_GARDEN_PRESETS.hard.adaptMoves).toBe(3);
    expect(NINJA_GARDEN_PRESETS.expert.adaptMoves).toBe(4);

    // Darkness click reachability
    const campPos = { x: 14, y: 90.7 };
    expect(isGardenPointClickable({ x: 50, y: 12 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS)).toBe(false);
    expect(isGardenPointClickable({ x: 24, y: 86 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS)).toBe(true);
    expect(isGardenPointClickable({ x: 14, y: 71 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS)).toBe(false);
    expect(isGardenPointClickable({ x: 14, y: 71 }, campPos, [], null, 3, 3, false, GARDEN_SCREENS)).toBe(true);
    expect(isGardenPointClickable({ x: 26, y: 13.6 }, campPos, summitPoly, null, 0, 3, false, GARDEN_SCREENS)).toBe(true);

    // Walk duration scales deliberately with vertical distance
    const shortWalk = computeGardenWalkDurationMs({ x: 14, y: 90 }, { x: 20, y: 88 }, GARDEN_SCREENS);
    const longWalk = computeGardenWalkDurationMs({ x: 14, y: 90 }, { x: 50, y: 10 }, GARDEN_SCREENS);
    expect(shortWalk).toBeGreaterThanOrEqual(320);
    expect(longWalk).toBeGreaterThan(shortWalk);
    expect(longWalk).toBeLessThanOrEqual(1800);

    // Top stairs illumination via Upper Landing Tōrō (`toro_stairs_top`, zero lantern_monk remaining!)
    expect(GARDEN_BRAZIERS.every(b => (b.kind || 'toro') === 'toro')).toBe(true);
    const stairsToroPolys = computeBrazierLightPolygons(['toro_stairs_top'], segments, GARDEN_SCREENS);
    for (const stairPt of [{ x: 50, y: 19 }, { x: 50, y: 24 }, { x: 50, y: 29 }]) {
      expect(isPointInBrazierLight(stairPt, stairsToroPolys, GARDEN_SCREENS)).toBe(true);
    }

    // Stone props
    expect(GARDEN_PROPS.some(p => p.kind === 'stone_jizo')).toBe(true);
    expect(LOW_COVER_PROPS.some(p => p.kind === 'iwakura')).toBe(true);

    // Option A cautious dark-step clamping
    const clampedDazzled = clampGardenDarkStep({ x: 50, y: 12 }, campPos, [], null, 0, 3, false, GARDEN_SCREENS);
    expect(clampedDazzled.clamped).toBe(true);
    expect(Math.hypot(clampedDazzled.point.x - campPos.x, (clampedDazzled.point.y - campPos.y) * GARDEN_SCREENS)).toBeLessThanOrEqual(30);

    // Proximity ninja hiding: when hero is within NINJA_PROXIMITY_HIDE_RADIUS, ninja stays strictly `'hidden'`
    const testSpot = HIDING_SPOTS[0];
    expect(isHeroTooCloseToSpot({ x: testSpot.x + 2, y: testSpot.y + 1 }, testSpot, GARDEN_SCREENS)).toBe(true);
    expect(isHeroTooCloseToSpot({ x: testSpot.x + NINJA_PROXIMITY_HIDE_RADIUS + 4, y: testSpot.y }, testSpot, GARDEN_SCREENS)).toBe(false);
    expect(getNinjaPeekPhase('ninja_1', testSpot, 5000, 0, false, 2200, 2400, false, true).state).toBe('hidden');
  });

  it('unifies light-fleeing behavior, smoke-bomb relocation, and Z-index layering below darkness veil', () => {
    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const shadowSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_shadow_nw');
    const coverSpot = HIDING_SPOTS.find(s => s.id === 'spot_t3_ob_nw_left');
    expect(shadowSpot).toBeTruthy();
    expect(coverSpot).toBeTruthy();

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

    // Option 7A eye reflections: ZERO with no lit lanterns and no lightning; glows with lit lantern ray or lightning!
    const amberRefl = getPointReflectionState({ x: 35, y: 69.6 }, computeBrazierLightPolygons(['toro_summit_west'], segments, GARDEN_SCREENS), null, false, segments, GARDEN_SCREENS);
    const unlitRefl = getPointReflectionState({ x: 35, y: 69.6 }, [], null, false, segments, GARDEN_SCREENS);
    const lightningRefl = getPointReflectionState({ x: 35, y: 69.6 }, [], null, true, segments, GARDEN_SCREENS);

    expect(amberRefl.lit).toBe(true);
    expect(unlitRefl.lit).toBe(false);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 3, 3, 'peeking', GARDEN_SCREENS, false, unlitRefl, false, false)).toBe(0);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 0, 3, 'peeking', GARDEN_SCREENS, false, amberRefl, false, false)).toBe(0);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 0, 3, 'peeking', GARDEN_SCREENS, false, amberRefl, true, false)).toBeGreaterThanOrEqual(0.75);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 3, 3, 'peeking', GARDEN_SCREENS, false, amberRefl, false, false)).toBeGreaterThanOrEqual(0.75);
    expect(getNinjaEyeGlintStrength(coverSpot, [], 0, 3, 'peeking', GARDEN_SCREENS, false, lightningRefl, false, true)).toBeGreaterThanOrEqual(0.9);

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

  it('resolves ninja visual poses, shared progression metrics, and extreme custom knob matrices cleanly', () => {
    const level = LEVEL_REGISTRY.ninja_garden;

    // 1. resolveNinjaVisualPose covers all 7 hiding methods + hidden + exposed_light
    const methods = [
      'edge_peek',
      'top_peek',
      'canopy_perch',
      'statue_mimic',
      'pond_reed',
      'ground_shadow',
      'buffalo_herd'
    ];
    for (const m of methods) {
      const sampleSpot = HIDING_SPOTS.find(s => s.method === m) || { ...HIDING_SPOTS[0], method: m };
      const peekingPose = resolveNinjaVisualPose(sampleSpot, 'peeking', 0.8, false);
      expect(peekingPose.bodyOpacity).toBeGreaterThan(0.8);
      expect(peekingPose.spriteSrc).toContain('.png');
      const hiddenPose = resolveNinjaVisualPose(sampleSpot, 'hidden', 0, false);
      expect(hiddenPose.bodyOpacity).toBe(0);
    }
    const exposedPose = resolveNinjaVisualPose(HIDING_SPOTS[0], 'exposed_light', 1, false);
    expect(exposedPose.spriteSrc).toContain('ninja_revealed.png');

    // 2. computeNinjaGardenProgress unifies HUD & overlay calculations
    const easyPuzzle = generateLevelPuzzle(level, NINJA_GARDEN_PRESETS.easy.targetSteps, 1, 'ng-prog-check', NINJA_GARDEN_PRESETS.easy);
    expect(easyPuzzle).toBeTruthy();
    const initialProg = computeNinjaGardenProgress(easyPuzzle.puzzleEntities, [], []);
    expect(initialProg.totalNinjas).toBe(3);
    expect(initialProg.totalCairnPhases).toBe(2);
    expect(initialProg.isRaining).toBe(true);
    expect(initialProg.restorationProgress).toBe(0);

    const shrineIds = easyPuzzle.puzzleEntities.filter(e => e.id.startsWith('shrine_')).map(s => s.id);
    const midProg = computeNinjaGardenProgress(
      easyPuzzle.puzzleEntities,
      [...shrineIds.slice(0, 2), 'zen_cairn#sec0'],
      ['ninja_1']
    );
    expect(midProg.isRaining).toBe(false);
    expect(midProg.foundNinjaCount).toBe(1);
    expect(midProg.cairnCompletedPhases).toBe(1);
    expect(midProg.restorationProgress).toBeGreaterThan(0.4);

    // 3. Extreme custom knob boundaries (2..5 portal sections x 3..7 ninjas) generate cleanly with stone-only rewards
    for (const ps of [2, 5]) {
      for (const nc of [3, 7]) {
        const customSettings = normalizeNinjaGardenSettings({ presetId: 'custom', portalSections: ps, ninjaCount: nc });
        const customPuzzle = generateLevelPuzzle(level, customSettings.targetSteps, customSettings.critterCount, `ng-custom-${ps}-${nc}`, customSettings);
        expect(customPuzzle).toBeTruthy();
        const customGoal = customPuzzle.puzzleEntities.find(e => e.id === 'zen_cairn');
        expect(customGoal?.portalSections).toHaveLength(ps);
        const traders = customPuzzle.puzzleEntities.filter(e => !e.isPreset && e.id !== 'zen_cairn');
        for (const tr of traders) {
          expect(PORTAL_STONE_IDS).toContain(tr.reward);
        }
      }
    }

    // 4. Difficulty curve & Hard/Expert archetype diversity:
    // Normal uses 5 ninjas + 2 shrines (7 traders); Expert varies step counts across seeds via Archetypes A/B/C
    const normPuzzle = generateLevelPuzzle(level, 5, 2, 'ng-norm-stair', NINJA_GARDEN_PRESETS.normal);
    expect(normPuzzle.puzzleEntities.filter(e => e.id.startsWith('shrine_'))).toHaveLength(2);
    const expertStepsSet = new Set();
    for (let s = 1; s <= 8; s++) {
      const ep = generateLevelPuzzle(level, 9, 4, `ng-exp-div-${s}`, NINJA_GARDEN_PRESETS.expert);
      expect(ep).toBeTruthy();
      expertStepsSet.add(ep.steps);
    }
    expect(expertStepsSet.size).toBeGreaterThanOrEqual(2);

    // 5. Coherent East -> West prevailing wind wave delay (eastern props crest earlier than western props)
    const eastDelay = computeGardenWindDelaySec(88, 30);
    const midDelay = computeGardenWindDelaySec(50, 30);
    const westDelay = computeGardenWindDelaySec(14, 30);
    expect(eastDelay).toBeLessThanOrEqual(0);
    expect(eastDelay).toBeGreaterThan(-GARDEN_WIND_CYCLE_SEC);
    expect(Math.abs(eastDelay)).toBeGreaterThan(Math.abs(midDelay));
    expect(Math.abs(midDelay)).toBeGreaterThan(Math.abs(westDelay));

    // 6. Retaining walls, stairs & Koi Pond movement obstacles:
    expect(level.mechanics.hasWalls).toBe(true);
    expect(getNinjaGardenMovementSegments(GARDEN_SCREENS).length).toBeGreaterThan(
      getNinjaGardenObstacleSegments(GARDEN_SCREENS).length
    );
    expect(getNinjaGardenMovementPolygons(GARDEN_SCREENS)).toHaveLength(1);
    expect(GARDEN_RETAINING_WALLS).toHaveLength(4);
    expect(GARDEN_STAIR_RECTS).toHaveLength(2);

    // No shrine, floor pickup, buffalo, or brazier overlaps retaining walls, staircases, or Koi Pond water
    for (const s of SANCTUARY_SPECS) {
      expect(isWalkableGardenGround(s, { allowStairs: false }), `${s.id} must sit on flat terrace ground`).toBe(true);
    }
    for (const p of FLOOR_PICKUP_SPOTS) {
      expect(isWalkableGardenGround(p, { allowStairs: false }), `${p.id} must sit on flat terrace ground`).toBe(true);
    }
    for (const b of WATER_BUFFALO_HERD) {
      expect(isPointInGardenWallOrPond(b), `${b.id} must be off walls/pond`).toBe(false);
    }
    for (const br of GARDEN_BRAZIERS) {
      expect(isPointInGardenWallOrPond(br), `${br.id} must be off walls/pond`).toBe(false);
    }

    // Caught ninja meditation cushions NEVER land on walls, stairs, boulders, or pond water
    const allNinjas = normPuzzle.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
    for (const n of allNinjas) {
      const seat = { x: n.meditateX, y: n.meditateY };
      expect(isWalkableGardenGround(seat, { allowStairs: false, checkProps: true })).toBe(true);
    }

    // Hero pathing routes from Terrace 1 to Terrace 2 through the Lower Staircase (x in [37.5, 62.5])
    const crossPath = computeGardenWalkPath({ x: 20, y: 78 }, { x: 20, y: 50 }, GARDEN_SCREENS);
    expect(crossPath.length).toBeGreaterThanOrEqual(2);
    expect(crossPath.some(wp => wp.x >= 36 && wp.x <= 64 && wp.y >= 54 && wp.y <= 70)).toBe(true);

    // Dark step clamp never terminates inside a retaining wall, pond, or prop blocker
    const clampedFromT1 = clampGardenDarkStep({ x: 20, y: 50 }, { x: 20, y: 78 }, [], null, 0, 3, false, GARDEN_SCREENS);
    expect(isPointInGardenWallOrPond(clampedFromT1.point)).toBe(false);
    expect(isGardenStandable(clampedFromT1.point, GARDEN_SCREENS)).toBe(true);
    const clampedIntoStatue = clampGardenDarkStep({ x: 84, y: 84 }, { x: 20, y: 84 }, [], null, 0, 3, false, GARDEN_SCREENS);
    expect(isGardenStandable(clampedIntoStatue.point, GARDEN_SCREENS)).toBe(true);
  });

  it('never strands the hero inside a statue blocker and rescues saves already wedged inside one', () => {
    // Regression (stuck save): catching a ninja behind statue_t1_east placed the hero at
    // (83.3, 83.6) INSIDE the statue blocker, after which every click failed to route.
    const wedged = { x: 83.3, y: 83.6 };
    expect(isGardenStandable(wedged, GARDEN_SCREENS)).toBe(false);
    for (const target of [{ x: 48.5, y: 82.3 }, { x: 24.3, y: 79.4 }, { x: 70, y: 88 }]) {
      const path = computeGardenWalkPath(wedged, target, GARDEN_SCREENS);
      expect(path.length).toBeGreaterThan(0);
      expect(isGardenStandable(path[0], GARDEN_SCREENS)).toBe(true);
      const end = path[path.length - 1];
      expect(Math.hypot(end.x - target.x, (end.y - target.y) * GARDEN_SCREENS)).toBeLessThan(1);
    }

    // Every hiding-spot catch approach point resolves to a standable, reachable spot
    const start = { x: 50, y: 82 };
    for (const spot of HIDING_SPOTS) {
      const approach = { x: Math.max(8, Math.min(92, spot.x + (spot.x > 50 ? -6.5 : 6.5))), y: spot.y };
      const stand = findNearestGardenStandPoint(approach, GARDEN_SCREENS, start);
      expect(stand, spot.id).not.toBeNull();
      expect(isGardenStandable(stand, GARDEN_SCREENS)).toBe(true);
      const path = computeGardenWalkPath(start, stand, GARDEN_SCREENS);
      expect(path.length, spot.id).toBeGreaterThan(0);
    }
  });
});
