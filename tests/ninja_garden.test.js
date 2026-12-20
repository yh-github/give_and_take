import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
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
  MATTE_STONE_IDS,
  PORTAL_STONE_IDS,
  SANCTUARY_SPECS,
  SHINY_STONE_IDS,
  TEA_PAVILION_CAMP,
  TEMPLE_GONG_POS,
  THEMATIC_BARTER_IDS,
  WATER_BUFFALO_HERD,
  WIND_FOLIAGE,
  ZEN_CAIRN_POS,
  entities as GARDEN_ENTITIES,
  getNinjaGardenMovementPolygons,
  getNinjaGardenMovementSegments,
  getNinjaGardenObstacleSegments,
  isPointInBuffaloWallow,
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
  computeNextLightningDelayMs,
  computeNinjaGardenProgress,
  computeSweepLightPolygon,
  GARDEN_WIND_CYCLE_SEC,
  DEFAULT_PORTAL_ORIENTATION,
  createInitialCritters,
  findNearestGardenStandPoint,
  fleeNinjasFromLight,
  generateLightningFlashProfile,
  getNinjaEyeGlintStrength,
  getNinjaPeekPhase,
  getPointReflectionState,
  getPortalOrientationTransform,
  hopCritters,
  isGardenPointClickable,
  isGardenStandable,
  isHeroTooCloseToSpot,
  isNinjaCatchableAtSpot,
  isPointClearOfGardenVisuals,
  isPointIlluminatedForSparkle,
  isPointInBrazierLight,
  isPortalSectionMatched,
  isPortalSocketLitBySummit,
  pickNearbyMeditationPos,
  rotatePortalOrientation,
  scatterHiddenNinjas
} from '../src/levels/ninja_garden/logic.ts';
import { gardenYToZ } from '../src/levels/ninja_garden/components.tsx';
import {
  DriftingLeavesLayer,
  RainSheetLayer,
  ToroBraziersLayer
} from '../src/levels/ninja_garden/SceneryLayers.tsx';
import { createRNG } from '../src/logic/rng.ts';
import {
  computeDarkAdaptationVisuals,
  DriftingPhospheneLayer
} from '../src/levels/ninja_garden/LightingLayers.tsx';
import { resolveNinjaVisualPose } from '../src/levels/ninja_garden/pose.ts';
import { NINJA_GARDEN_PRESETS, normalizeNinjaGardenSettings } from '../src/levels/ninja_garden/presets.ts';
import {
  EYE_ANCHORS,
  computeWorldLookDir,
  extractSpriteFileName,
  projectContainRect,
  resolveProjectedEyes
} from '../src/levels/ninja_garden/eyeAnchors.ts';
import {
  EYE_STYLE_RENDERERS,
  NINJA_EYE_STYLE_STORAGE_KEY,
  SpriteEyeOverlay,
  computeGooglyEyeLayout,
  readSavedNinjaEyeStyle,
  toggleNinjaEyeStyle,
  writeSavedNinjaEyeStyle
} from '../src/levels/ninja_garden/eyeOverlays.tsx';
import { CRITTER_FRAME_SPECS, resolveCritterFrameKey } from '../src/levels/ninja_garden/sprites.tsx';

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

      // Pure-geology stone roster & no legacy/out-of-theme remnants
      expect(SHINY_STONE_IDS).toEqual(['pyrite_cluster', 'quartz_cluster', 'geode_half']);
      expect(MATTE_STONE_IDS).toEqual(['banded_basalt', 'ammonite_fossil', 'hagstone', 'hagstone_jade', 'hagstone_rose']);
      const allIds = puzzle.puzzleEntities.map(e => `${e.id}:${e.reward || ''}`);
      expect(allIds.join(',')).not.toMatch(
        /stone_token|brass_mirror|smoke_pouch|moon_shard|amber_drop|river_pebble|stone_seal|jade_magatama|emerald/
      );

      // Sectioned Moon-Gate Portal uses distinct core stones & preset-scaled rotate/flip targets
      expect(goal?.id).toBe('zen_cairn');
      expect(isSectionedPortal(goal)).toBe(true);
      expect(goal?.portalSections).toHaveLength(expectedSections);
      const secItems = (goal?.portalSections || []).map(s => s.requiredItem);
      expect(new Set(secItems).size).toBe(expectedSections);
      for (const reqItem of secItems) {
        expect(PORTAL_STONE_IDS).toContain(reqItem);
      }

      const sections = goal?.portalSections || [];
      expect(sections.every(s => !s.allowFlip && !s.targetFlipped)).toBe(true);
      if (presetId === 'easy') {
        expect(sections.every(s => (s.targetRotation ?? 0) !== 0)).toBe(true);
      } else if (presetId === 'normal') {
        expect(sections.filter(s => (s.targetRotation ?? 0) !== 0).length).toBeGreaterThanOrEqual(2);
      } else {
        expect(sections.filter(s => (s.targetRotation ?? 0) !== 0).length).toBeGreaterThanOrEqual(
          sections.length - 1
        );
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

    // Preset adaptMoves currently set to 4 across all presets (previously 2 / 3 / 3 / 4)
    expect(NINJA_GARDEN_PRESETS.easy.adaptMoves).toBe(4);
    expect(NINJA_GARDEN_PRESETS.normal.adaptMoves).toBe(4);
    expect(NINJA_GARDEN_PRESETS.hard.adaptMoves).toBe(4);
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

    // 1. resolveNinjaVisualPose covers all 6 grounded hiding methods + hidden + exposed_light (no statue_mimic)
    expect(HIDING_SPOTS.some(s => s.method === 'statue_mimic')).toBe(false);
    const methods = [
      'edge_peek',
      'top_peek',
      'canopy_perch',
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

    // The wide staircases span almost the full width: hero can walk straight up from x=20 with no detour,
    // and the path never enters a retaining wall.
    const crossPath = computeGardenWalkPath({ x: 20, y: 78 }, { x: 20, y: 50 }, GARDEN_SCREENS);
    expect(crossPath.length).toBeGreaterThanOrEqual(1);
    const crossEnd = crossPath[crossPath.length - 1];
    expect(Math.hypot(crossEnd.x - 20, (crossEnd.y - 50) * GARDEN_SCREENS)).toBeLessThan(1);
    expect(crossPath.every(wp => !isPointInGardenWallOrPond(wp))).toBe(true);
    // Edge strips of retaining wall remain (a little stumbling in the dark)
    expect(isPointInGardenWallOrPond({ x: 5, y: 60 })).toBe(true);
    expect(isPointInGardenWallOrPond({ x: 95, y: 22 })).toBe(true);
    expect(isPointInGardenWallOrPond({ x: 20, y: 60 })).toBe(false);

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

  it('locks PNG dimensions and verifies every eye socket lands on painted dark eye pixels within bounds', () => {
    function decodePngRGBA(filePath) {
      const buf = fs.readFileSync(filePath);
      expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      const bitDepth = buf[24];
      const colorType = buf[25];
      expect(bitDepth).toBe(8);
      expect([2, 6]).toContain(colorType);
      const bpp = colorType === 6 ? 4 : 3;

      const idat = [];
      for (let off = 8; off < buf.length; ) {
        const len = buf.readUInt32BE(off);
        const type = buf.toString('ascii', off + 4, off + 8);
        if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
        off += 12 + len;
      }
      const raw = zlib.inflateSync(Buffer.concat(idat));
      const stride = w * bpp;
      const pixels = Buffer.alloc(w * h * 4);
      const prev = Buffer.alloc(stride);
      const cur = Buffer.alloc(stride);
      const paeth = (a, b, c) => {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      };
      let rOff = 0;
      for (let y = 0; y < h; y++) {
        const filter = raw[rOff++];
        for (let i = 0; i < stride; i++) {
          const x = raw[rOff++];
          const a = i >= bpp ? cur[i - bpp] : 0;
          const b = prev[i];
          const c = i >= bpp ? prev[i - bpp] : 0;
          cur[i] =
            filter === 1 ? (x + a) & 255 :
            filter === 2 ? (x + b) & 255 :
            filter === 3 ? (x + ((a + b) >> 1)) & 255 :
            filter === 4 ? (x + paeth(a, b, c)) & 255 : x;
        }
        for (let x = 0; x < w; x++) {
          const p = (y * w + x) * 4;
          const s = x * bpp;
          pixels[p] = cur[s];
          pixels[p + 1] = cur[s + 1];
          pixels[p + 2] = cur[s + 2];
          pixels[p + 3] = bpp === 4 ? cur[s + 3] : 255;
        }
        cur.copy(prev);
      }
      return { w, h, pixels };
    }

    const SPRITE_BOXES = {
      'ninja_edge_peek.png': { w: 10.2, h: 10.2 },
      'ninja_peek_over.png': { w: 9.0, h: 9.0 },
      'ninja_crouch_shadow.png': { w: 8.8, h: 8.8 },
      'ninja_canopy_perch.png': { w: 8.8, h: 8.8 },
      'ninja_revealed.png': { w: 10.6, h: 10.6 },
      'water_buffalo.png': { w: 12.2, h: 9.2 },
      'frog_idle.png': { w: 7.6, h: 6.4 },
      'owl_perch.png': { w: 7.2, h: 8.4 }
    };

    for (const [fileName, spec] of Object.entries(EYE_ANCHORS)) {
      const fullPath = path.resolve(process.cwd(), 'public/sprites', fileName);
      expect(fs.existsSync(fullPath), fileName).toBe(true);
      const { w, h, pixels } = decodePngRGBA(fullPath);
      expect(w, `${fileName} width`).toBe(spec.nativeWidth);
      expect(h, `${fileName} height`).toBe(spec.nativeHeight);
      expect(spec.eyes.length, `${fileName} must have 2 eyes to match ninjas`).toBe(2);

      const box = SPRITE_BOXES[fileName];
      const contain = projectContainRect(w, h, box.w, box.h);

      for (const eye of spec.eyes) {
        const px = Math.round(eye.cx * w);
        const py = Math.round(eye.cy * h);
        let minLum = 255;
        let minAlpha = 255;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const sx = Math.max(0, Math.min(w - 1, px + dx));
            const sy = Math.max(0, Math.min(h - 1, py + dy));
            const idx = (sy * w + sx) * 4;
            minAlpha = Math.min(minAlpha, pixels[idx + 3]);
            const lum = 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
            minLum = Math.min(minLum, lum);
          }
        }
        expect(minAlpha, `${fileName} opaque eye socket`).toBeGreaterThanOrEqual(200);
        expect(minLum, `${fileName} dark painted eye pixels`).toBeLessThanOrEqual(50);

        for (const flipX of [false, true]) {
          const xNorm = flipX ? 1 - eye.cx : eye.cx;
          const boxX = contain.leftPct + xNorm * contain.widthPct;
          const boxY = contain.topPct + eye.cy * contain.heightPct;
          expect(boxX, `${fileName} flip=${flipX} x`).toBeGreaterThanOrEqual(5);
          expect(boxX, `${fileName} flip=${flipX} x`).toBeLessThanOrEqual(95);
          expect(boxY, `${fileName} flip=${flipX} y`).toBeGreaterThanOrEqual(5);
          expect(boxY, `${fileName} flip=${flipX} y`).toBeLessThanOrEqual(95);
        }
      }
    }
  });

  it('maintains object-contain projection invariance, 2D rotate*scaleX matrix equivalence, and critter/pose consistency', () => {
    // 1. Scale invariance across square and rectangular boxes
    const sqSmall = projectContainRect(325, 480, 8.6, 8.6);
    const sqLarge = projectContainRect(325, 480, 10.6, 10.6);
    expect(sqSmall.leftPct).toBeCloseTo(sqLarge.leftPct, 6);
    expect(sqSmall.widthPct).toBeCloseTo(sqLarge.widthPct, 6);

    // 417/313 (1.332) > 12.2/9.2 (1.326) -> fills width with vertical letterboxing
    const wide = projectContainRect(417, 313, 12.2, 9.2);
    expect(wide.leftPct).toBeCloseTo(0, 6);
    expect(wide.topPct).toBeGreaterThan(0);
    expect(wide.widthPct).toBeCloseTo(100, 6);

    // 417/313 (1.332) < 14/9.2 (1.522) -> fills height with horizontal letterboxing
    const extraWideBox = projectContainRect(417, 313, 14, 9.2);
    expect(extraWideBox.leftPct).toBeGreaterThan(0);
    expect(extraWideBox.topPct).toBeCloseTo(0, 6);
    expect(extraWideBox.heightPct).toBeCloseTo(100, 6);

    const tall = projectContainRect(180, 257, 7.2, 8.4);
    expect(tall.leftPct).toBeGreaterThan(0);
    expect(tall.topPct).toBeCloseTo(0, 6);

    // 2. Exact 2D matrix equivalence: rotate(theta) on SVG-mirrored eyes === rotate(theta) * scaleX(-1) on unflipped eyes
    const edgeSpec = EYE_ANCHORS['ninja_edge_peek.png'];
    const unflipped = resolveProjectedEyes(edgeSpec, false);
    const flipped = resolveProjectedEyes(edgeSpec, true);
    const cxMid = edgeSpec.nativeWidth / 2;
    const cyMid = edgeSpec.nativeHeight / 2;
    const thetaRad = (-8 * Math.PI) / 180;
    const cosT = Math.cos(thetaRad);
    const sinT = Math.sin(thetaRad);

    for (let i = 0; i < unflipped.length; i++) {
      // M_sprite = rotate(theta) * scaleX(-1) around center
      const lx = -(unflipped[i].cx - cxMid);
      const ly = unflipped[i].cy - cyMid;
      const sx1 = lx * cosT - ly * sinT;
      const sy1 = lx * sinT + ly * cosT;

      // M_overlay = rotate(theta) on SVG-mirrored coords
      const ox = flipped[i].cx - cxMid;
      const oy = flipped[i].cy - cyMid;
      const sx2 = ox * cosT - oy * sinT;
      const sy2 = ox * sinT + oy * cosT;

      expect(sx2).toBeCloseTo(sx1, 6);
      expect(sy2).toBeCloseTo(sy1, 6);
    }

    // 3. Critter frame specs & ninja pose anchors are complete
    for (const frameKey of ['owl_perch', 'owl_flap_up', 'owl_flap_mid', 'owl_glide', 'frog_idle', 'frog_leap', 'frog_land']) {
      expect(CRITTER_FRAME_SPECS[frameKey].widthCqw).toBeGreaterThan(0);
      expect(CRITTER_FRAME_SPECS[frameKey].heightCqw).toBeGreaterThan(0);
    }
    expect(resolveCritterFrameKey('frog', true, 0.8, 0)).toBe('frog_leap');
    expect(CRITTER_FRAME_SPECS.frog_leap.widthCqw).toBeGreaterThan(CRITTER_FRAME_SPECS.frog_idle.widthCqw);

    for (const spot of HIDING_SPOTS) {
      const pose = resolveNinjaVisualPose(spot, 'peeking', 0.6, false, {}, 1);
      expect(EYE_ANCHORS[pose.spriteFile], spot.id).toBeTruthy();
      expect(extractSpriteFileName(pose.spriteSrc)).toBe(pose.spriteFile);
      expect(pose.spriteSizeCqw).toBeGreaterThan(0);
    }
  });

  it('supports pluggable eye renderers, non-overlapping googly eyes, upright gaze, and stealth fairness', () => {
    expect(Object.keys(EYE_STYLE_RENDERERS)).toEqual(expect.arrayContaining(['glint', 'googly']));

    // 1. Googly radii never overlap on any 2-eye sprite & gaze remains upright under flipX
    const worldLook = computeWorldLookDir({ x: 30, y: 50 }, { x: 80, y: 50 }, GARDEN_SCREENS);
    expect(worldLook.dx).toBeCloseTo(1, 5);
    expect(worldLook.dy).toBeCloseTo(0, 5);

    for (const [fileName, spec] of Object.entries(EYE_ANCHORS)) {
      for (const flipX of [false, true]) {
        const projected = resolveProjectedEyes(spec, flipX);
        const layout = computeGooglyEyeLayout(projected, worldLook, 0);
        expect(layout).toHaveLength(spec.eyes.length);
        for (const g of layout) {
          expect(g.pupilCx - g.cx, `${fileName} flip=${flipX} upright +x gaze`).toBeGreaterThan(0);
        }
        if (layout.length >= 2) {
          const dist = Math.hypot(layout[1].cx - layout[0].cx, layout[1].cy - layout[0].cy);
          expect(layout[0].scleraR + layout[1].scleraR, `${fileName} no sclera overlap`).toBeLessThan(dist);
        }
      }
    }

    // 2. Stealth fairness: unlit darkness with glintStrength=0 renders nothing for BOTH glint and googly
    for (const style of ['glint', 'googly']) {
      const hiddenHtml = renderToStaticMarkup(
        React.createElement(SpriteEyeOverlay, {
          spriteFile: 'ninja_edge_peek.png',
          boxWidthCqw: 10.2,
          boxHeightCqw: 10.2,
          eyeStyle: style,
          state: { glintStrength: 0, bodyOpacity: 0.96, isLit: false, isBlinking: false, tint: null }
        })
      );
      expect(hiddenHtml, `${style} must not leak in unlit darkness`).toBe('');
    }

    // 3. Visible render has pointer-events-none and exact viewBox; custom renderer plugs in cleanly
    const googlyLitHtml = renderToStaticMarkup(
      React.createElement(SpriteEyeOverlay, {
        spriteFile: 'ninja_crouch_shadow.png',
        boxWidthCqw: 8.8,
        boxHeightCqw: 8.8,
        flipX: true,
        eyeStyle: 'googly',
        state: { glintStrength: 0, bodyOpacity: 0.94, isLit: true, isBlinking: false, tint: 'amber', lookDir: worldLook }
      })
    );
    expect(googlyLitHtml).toContain('viewBox="0 0 325 480"');
    expect(googlyLitHtml).toContain('pointer-events-none');
    expect(googlyLitHtml).toContain('data-flip-x="true"');

    const customHtml = renderToStaticMarkup(
      React.createElement(SpriteEyeOverlay, {
        spriteFile: 'owl_perch.png',
        boxWidthCqw: 7.2,
        boxHeightCqw: 8.4,
        eyeStyle: 'glint',
        state: { glintStrength: 0.8, bodyOpacity: 1, isLit: false, isBlinking: true, tint: 'moon' },
        customRenderers: {
          glint: ({ eyes }) =>
            React.createElement('g', { 'data-custom-test': String(eyes.length) })
        }
      })
    );
    expect(customHtml).toContain('data-custom-test="2"');

    // 4. Live playtest eye-style toggle & localStorage preference helpers
    expect(toggleNinjaEyeStyle('glint')).toBe('googly');
    expect(toggleNinjaEyeStyle('googly')).toBe('glint');

    const prevStorage = globalThis.localStorage;
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    };
    try {
      expect(readSavedNinjaEyeStyle()).toBe('glint');
      writeSavedNinjaEyeStyle('googly');
      expect(store.get(NINJA_EYE_STYLE_STORAGE_KEY)).toBe('googly');
      expect(readSavedNinjaEyeStyle()).toBe('googly');
      store.set(NINJA_EYE_STYLE_STORAGE_KEY, 'invalid-value');
      expect(readSavedNinjaEyeStyle()).toBe('glint');
    } finally {
      if (prevStorage === undefined) {
        delete globalThis.localStorage;
      } else {
        globalThis.localStorage = prevStorage;
      }
    }
  });

  it('supports rotation-only portal orientation math, summit raking light, and 512x512 pure-geology sprites', () => {
    // 1. Rotation cycles 0 -> 90 -> 180 -> 270 -> 0 with flipped always false
    let cur = { ...DEFAULT_PORTAL_ORIENTATION };
    expect(cur).toEqual({ rotation: 0, flipped: false });
    const seq = [];
    for (let i = 0; i < 4; i++) {
      cur = rotatePortalOrientation(cur);
      seq.push(cur.rotation);
    }
    expect(seq).toEqual([90, 180, 270, 0]);
    expect(cur.flipped).toBe(false);
    expect(getPortalOrientationTransform({ rotation: 270, flipped: false })).toBe('rotate(270deg)');

    // 2. Section matching enforces requiredItem and targetRotation
    const sec = { index: 0, requiredItem: 'hagstone', targetRotation: 90, targetFlipped: false, allowFlip: false };
    expect(isPortalSectionMatched(sec, 'hagstone', { rotation: 0, flipped: false })).toBe(false);
    expect(isPortalSectionMatched(sec, 'hagstone', { rotation: 180, flipped: false })).toBe(false);
    expect(isPortalSectionMatched(sec, 'banded_basalt', { rotation: 90, flipped: false })).toBe(false);
    expect(isPortalSectionMatched(sec, 'hagstone', { rotation: 90, flipped: false })).toBe(true);

    // 4. Summit Tōrō raking light mapping for left, center, and right sockets
    expect(isPortalSocketLitBySummit(19, [])).toEqual({ lit: false, direction: 'none' });
    expect(isPortalSocketLitBySummit(19, ['toro_summit_west'])).toEqual({ lit: true, direction: 'west' });
    expect(isPortalSocketLitBySummit(19, ['toro_summit_east'])).toEqual({ lit: false, direction: 'none' });
    expect(isPortalSocketLitBySummit(81, ['toro_summit_east'])).toEqual({ lit: true, direction: 'east' });
    expect(isPortalSocketLitBySummit(50, ['toro_summit_west'])).toEqual({ lit: true, direction: 'west' });
    expect(isPortalSocketLitBySummit(50, ['toro_summit_west', 'toro_summit_east'])).toEqual({
      lit: true,
      direction: 'both'
    });

    // 5. All 6 pure-geology sprites are 512x512 PNGs and the 5 legacy sprites are preserved in unused/
    const spritesDir = path.resolve(process.cwd(), 'public/sprites');
    for (const id of PORTAL_STONE_IDS) {
      const pngPath = path.join(spritesDir, `${id}.png`);
      expect(fs.existsSync(pngPath), `Missing ${id}.png`).toBe(true);
      const buf = fs.readFileSync(pngPath);
      expect(buf.readUInt32BE(16)).toBe(512);
      expect(buf.readUInt32BE(20)).toBe(512);
    }
    for (const oldId of ['moon_shard', 'amber_drop', 'river_pebble', 'stone_seal', 'jade_magatama']) {
      expect(fs.existsSync(path.join(spritesDir, 'unused', `${oldId}.png`))).toBe(true);
    }
  });

  it('prevents overlapping static garden elements and keeps ninja meditation seats clear across presets', () => {
    const items = [
      ...GARDEN_PROPS.map(p => ({ id: p.id, x: p.x, y: p.y, r: Math.max(p.blocker.wCqw, p.blocker.hCqw) * 0.5 })),
      ...LOW_COVER_PROPS.map(p => ({ id: p.id, x: p.x, y: p.y, r: p.blocker ? Math.max(p.blocker.wCqw, p.blocker.hCqw) * 0.5 : 3.5 })),
      ...GARDEN_BRAZIERS.map(b => ({ id: b.id, x: b.x, y: b.y, r: 4.0 })),
      ...SANCTUARY_SPECS.map(s => ({ id: s.id, x: s.x, y: s.y, r: 5.0 })),
      ...WATER_BUFFALO_HERD.map(b => ({ id: b.id, x: b.x, y: b.y, r: 4.5 })),
      ...FLOOR_PICKUP_SPOTS.map(p => ({ id: p.id, x: p.x, y: p.y, r: 3.0 })),
      ...WIND_FOLIAGE.map(f => ({ id: f.id, x: f.x, y: f.y, r: 3.2 })),
      { id: 'temple_gong', x: TEMPLE_GONG_POS.x, y: TEMPLE_GONG_POS.y, r: 4.8 },
      { id: 'tea_pavilion', x: TEA_PAVILION_CAMP.x, y: TEA_PAVILION_CAMP.y, r: 5.5 },
      { id: 'zen_cairn', x: ZEN_CAIRN_POS.x, y: ZEN_CAIRN_POS.y, r: 6.5 }
    ];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const d = Math.hypot(a.x - b.x, (a.y - b.y) * GARDEN_SCREENS);
        expect(d, `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(a.r + b.r);
      }
    }

    const level = LEVEL_REGISTRY.ninja_garden;
    const staticObstacles = [
      TEA_PAVILION_CAMP,
      ZEN_CAIRN_POS,
      TEMPLE_GONG_POS,
      ...SANCTUARY_SPECS,
      ...GARDEN_PROPS,
      ...LOW_COVER_PROPS,
      ...GARDEN_BRAZIERS,
      ...WATER_BUFFALO_HERD,
      ...FLOOR_PICKUP_SPOTS,
      ...WIND_FOLIAGE
    ];

    for (const [presetName, preset] of Object.entries(NINJA_GARDEN_PRESETS)) {
      const puz = generateLevelPuzzle(level, preset.targetSteps, 1, `seat-clear-${presetName}`, preset);
      expect(puz, presetName).toBeTruthy();
      const ninjas = puz.puzzleEntities.filter(e => e.id.startsWith('ninja_'));
      for (let i = 0; i < ninjas.length; i++) {
        const seat = { x: ninjas[i].meditateX, y: ninjas[i].meditateY };
        expect(isPointInBuffaloWallow(seat), `${presetName}:${ninjas[i].id} wallow`).toBe(false);
        expect(isPointInGardenWallOrPond(seat), `${presetName}:${ninjas[i].id} pond`).toBe(false);
        expect(isWalkableGardenGround(seat, { allowStairs: false, checkProps: true }), `${presetName}:${ninjas[i].id} walkable`).toBe(true);
        for (const obs of staticObstacles) {
          const dObs = Math.hypot(seat.x - obs.x, (seat.y - obs.y) * GARDEN_SCREENS);
          expect(dObs, `${presetName}:${ninjas[i].id} vs obs`).toBeGreaterThanOrEqual(5.0);
        }
        for (let j = i + 1; j < ninjas.length; j++) {
          const other = { x: ninjas[j].meditateX, y: ninjas[j].meditateY };
          const dN = Math.hypot(seat.x - other.x, (seat.y - other.y) * GARDEN_SCREENS);
          expect(dN, `${presetName}:${ninjas[i].id} vs ${ninjas[j].id}`).toBeGreaterThanOrEqual(6.5);
        }
      }
    }
  });

  it('uses full-body crouched sprites for edge_peek/top_peek tucked behind cover and slows biological dark adaptation', () => {
    for (const spot of HIDING_SPOTS) {
      if (spot.method !== 'top_peek' && spot.method !== 'edge_peek') continue;
      const pose = resolveNinjaVisualPose(spot, 'peeking', 0.85, false, {}, 0);
      expect(pose.spriteFile, spot.id).toBe('ninja_crouch_shadow.png');

      const hiddenPose = resolveNinjaVisualPose(spot, 'hidden', 0, false, {}, 0);
      if (spot.method === 'top_peek') {
        expect(hiddenPose.slideYPct, `${spot.id} ducks behind boulder`).toBeGreaterThanOrEqual(28);
      } else {
        const dirX = spot.peekSide === 'left' ? -1 : 1;
        expect(hiddenPose.scaleX, `${spot.id} keeps facing`).toBe(dirX);
        expect(hiddenPose.slideXPct * dirX, `${spot.id} tucks behind prop edge`).toBeLessThanOrEqual(-24);
      }

      const parentProp = GARDEN_PROPS.find(p => p.id === spot.propId);
      const parentLowCover = LOW_COVER_PROPS.find(p => p.id === spot.propId);
      const parent = parentProp || parentLowCover;
      expect(parent, `${spot.id} parent`).toBeTruthy();

      if (spot.method === 'top_peek' && parentLowCover?.blocker) {
        const yTop = parentLowCover.y * GARDEN_SCREENS + (parentLowCover.blocker.offsetYCqw ?? 0) - parentLowCover.blocker.hCqw / 2;
        expect(spot.y * GARDEN_SCREENS, `${spot.id} north of boulder blocker`).toBeLessThan(yTop);
        expect(parentLowCover.y - spot.y, `${spot.id} close behind boulder`).toBeLessThanOrEqual(1.3);
      }

      if (spot.method === 'edge_peek' && parentProp?.blocker) {
        const dx = Math.abs(spot.x - parentProp.x);
        expect(dx, `${spot.id} outside prop horizontal blocker`).toBeGreaterThan(parentProp.blocker.wCqw / 2);
        expect(dx, `${spot.id} tucked close to prop edge`).toBeLessThanOrEqual(4.5);
      }
    }

    const stages = [0, 0.25, 0.5, 0.75, 1].map(r =>
      computeDarkAdaptationVisuals({
        adaptRatio: r,
        heroInLight: false,
        restorationProgress: 0,
        lightningIntensity: 0,
        mysticalAwakening: false
      })
    );
    for (let i = 1; i < stages.length; i++) {
      expect(stages[i].phospheneOpacity).toBeLessThan(stages[i - 1].phospheneOpacity);
      expect(stages[i].noiseOpacity).toBeLessThan(stages[i - 1].noiseOpacity);
      expect(stages[i].baseDarkOpacity).toBeLessThan(stages[i - 1].baseDarkOpacity);
    }
    // 1/4 adaptation keeps night-vision halo disabled and phosphenes intact
    expect(stages[1].nightVisionHaloRadius).toBe(0);
    expect(stages[1].phospheneOpacity).toBeGreaterThan(0.55);
    // 3/4 adaptation remains visibly dimmer than full 4/4 scotopic clarity
    expect(stages[3].shadowMaskFill).not.toBe(stages[4].shadowMaskFill);
    expect(stages[3].moonlightMaskFill).not.toBe(stages[4].moonlightMaskFill);
    expect(stages[3].phospheneOpacity).toBeGreaterThan(stages[4].phospheneOpacity + 0.2);

    // Immediate full B&W desaturation whenever out of light, even at 0/4 adaptation (while noise/phosphenes still adapt)
    for (const s of stages) {
      expect(s.scotopicDesaturateOpacity).toBe(1);
    }
    // 4/4 dark-adapted keeps distant regions dim and preserves subtle phosphene drift
    expect(stages[4].scotopicDesaturateOpacity).toBe(1);
    expect(stages[4].baseDarkOpacity).toBeGreaterThanOrEqual(0.74);
    expect(stages[4].phospheneOpacity).toBeGreaterThanOrEqual(0.1);
    const lightningVisuals = computeDarkAdaptationVisuals({
      adaptRatio: 1,
      heroInLight: false,
      restorationProgress: 0,
      lightningIntensity: 1,
      mysticalAwakening: false
    });
    expect(lightningVisuals.scotopicDesaturateOpacity).toBeLessThanOrEqual(0.2);
    const awakenedVisuals = computeDarkAdaptationVisuals({
      adaptRatio: 1,
      heroInLight: false,
      restorationProgress: 1,
      lightningIntensity: 0,
      mysticalAwakening: true
    });
    expect(awakenedVisuals.scotopicDesaturateOpacity).toBe(0);

    // Every single hiding spot finds a meditation seat clear of the Moon-Gate portal, tall props, and scenery
    for (const spot of HIDING_SPOTS) {
      const seat = pickNearbyMeditationPos(spot, [TEA_PAVILION_CAMP, ZEN_CAIRN_POS, TEMPLE_GONG_POS]);
      expect(isPointClearOfGardenVisuals(seat, GARDEN_SCREENS), `${spot.id} seat clear of visuals`).toBe(true);
      expect(Math.hypot(seat.x - spot.x, seat.y - spot.y), `${spot.id} seat nearby`).toBeLessThanOrEqual(10.5);
    }
  });

  it('supports randomized multi-stroke lightning profiles, full dry leaves, squall rain, and reflective unlit Tōrō glints', () => {
    const rng = createRNG('lightning_test_seed');
    const strokeCounts = new Set();
    for (let i = 0; i < 20; i++) {
      const profile = generateLightningFlashProfile(rng);
      strokeCounts.add(profile.strokes.length);
      expect(profile.strokes.length).toBeGreaterThanOrEqual(1);
      expect(profile.strokes.length).toBeLessThanOrEqual(4);
      expect(computeLightningFlashIntensity(profile.strokes[0].peakMs, profile)).toBeGreaterThanOrEqual(0.85);
      expect(computeLightningFlashIntensity(profile.totalDurationMs, profile)).toBe(0);
      if (profile.strokes.length >= 2) {
        const gapMid = Math.round((profile.strokes[0].endMs + profile.strokes[1].startMs) / 2);
        expect(computeLightningFlashIntensity(gapMid, profile)).toBeLessThanOrEqual(0.25);
        expect(computeLightningFlashIntensity(profile.strokes[1].peakMs, profile)).toBeGreaterThanOrEqual(0.55);
      }
      const rainDelay = computeNextLightningDelayMs(true, rng);
      expect(rainDelay).toBeGreaterThanOrEqual(3200);
      expect(rainDelay).toBeLessThanOrEqual(18800);
      const dryDelay = computeNextLightningDelayMs(false, rng);
      expect(dryDelay).toBeGreaterThanOrEqual(14000);
      expect(dryDelay).toBeLessThanOrEqual(28000);
    }
    expect(strokeCounts.size).toBeGreaterThanOrEqual(2);

    const leavesHtml = renderToStaticMarkup(
      React.createElement(DriftingLeavesLayer, { leafCount: 15, sakuraProgress: 0.2, windIntensity: 0.7 })
    );
    const leafMatches = leavesHtml.match(/data-testid="wind-leaf-\d+"/g) || [];
    expect(leafMatches.length).toBeGreaterThanOrEqual(10);
    expect(leafMatches.length).toBeLessThanOrEqual(14);

    const rainHtml = renderToStaticMarkup(React.createElement(RainSheetLayer));
    expect(rainHtml).toContain('data-testid="ninja-rain-layer"');
    expect(rainHtml).toContain('animate-garden-rain-tile');

    const phospheneHtml = renderToStaticMarkup(
      React.createElement(DriftingPhospheneLayer, {
        adaptRatio: 0.5,
        restorationProgress: 0.2,
        heroInLight: false,
        lightningActive: false
      })
    );
    expect(phospheneHtml).toContain('data-testid="ninja-phosphene-layer"');
    expect(phospheneHtml).not.toContain('mix-blend-mode');

    const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const litPolys = computeBrazierLightPolygons(['toro_pavilion'], segments, GARDEN_SCREENS);
    const toroHtml = renderToStaticMarkup(
      React.createElement(ToroBraziersLayer, {
        litBraziers: ['toro_pavilion'],
        brazierPolygons: litPolys,
        obstacleSegments: segments,
        lightningActive: false,
        heroPos: { x: 14, y: 90.7 },
        spookedSpotId: null,
        spookReason: null,
        onToggleBrazier: () => {}
      })
    );
    // Unlit Tōrōs with unobstructed line-of-sight reflect below Hero's Z (`186 < 194`)
    expect(toroHtml).toContain('data-testid="toro-reflection-glint-');
    expect(toroHtml).toContain('z-index:186');
    expect(toroHtml).not.toContain('data-testid="toro-reflection-glint-toro_pavilion"');

    // When Hero is right next to an unlit Tōrō, its reflection glint hides so it never draws over Hero
    const nearEastToroHtml = renderToStaticMarkup(
      React.createElement(ToroBraziersLayer, {
        litBraziers: ['toro_pavilion'],
        brazierPolygons: litPolys,
        obstacleSegments: segments,
        lightningActive: false,
        heroPos: { x: 77, y: 76.6 },
        spookedSpotId: null,
        spookReason: null,
        onToggleBrazier: () => {}
      })
    );
    expect(nearEastToroHtml).not.toContain('data-testid="toro-reflection-glint-toro_gate_east"');

    const darkToroHtml = renderToStaticMarkup(
      React.createElement(ToroBraziersLayer, {
        litBraziers: [],
        brazierPolygons: [],
        obstacleSegments: segments,
        lightningActive: false,
        spookedSpotId: null,
        spookReason: null,
        onToggleBrazier: () => {}
      })
    );
    expect(darkToroHtml).not.toContain('data-testid="toro-reflection-glint-');
  });
});
