import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateShipwreckV2Puzzle } from '../src/levels/shipwreck_v2/generator.ts';
import {
  SHIPWRECK_V2_AIR_BOUNCE_POS,
  SHIPWRECK_V2_AIR_POCKET_RETURN_POS,
  SHIPWRECK_V2_CAMP_POS,
  SHIPWRECK_V2_CHEST_POS,
  SHIPWRECK_V2_HULL_POLYGON,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  getShipwreckV2ObstacleSegments,
  isInShipwreckV2AirPocket,
  isInsideShipwreckV2Hull,
  isInsideShipwreckV2HullShell,
  shipPctToWorld
} from '../src/levels/shipwreck_v2/geometry.ts';
import {
  createSpookedFishState,
  getSchoolFishPosition,
  isAtAirRefillZone,
  isPointIlluminatedByWildLight,
  isSchoolFishFacingRight,
  shouldSpookFishFromPoint
} from '../src/logic/underwater.ts';
import { SHIPWRECK_V2_TREASURE_POOL } from '../src/levels/shipwreck_v2/data.ts';
import { findGlobalPath } from '../src/logic/pathfinding.ts';
import { isValidEntityTrade, uniqueCount, validateEntitySpacing } from '../src/logic/rules.ts';
import { DEEP_CAVE_HERO_RADIUS } from '../src/constants.ts';

describe('Ship Wreck v2 (Side-by-Side Upright->Tilted Galleon)', () => {
  it('generates varied procedural interior rooms with wall clearance and A* reachability across seeds', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    expect(sw2).toBeDefined();

    const pA = generateShipwreckV2Puzzle(sw2, 6, 1, 'sw2-seed-alpha');
    const pB = generateShipwreckV2Puzzle(sw2, 6, 1, 'sw2-seed-beta');
    expect(pA).toBeDefined();
    expect(pB).toBeDefined();

    // Randomized room connections vary across seeds
    expect(JSON.stringify(pA.geometry.roomConnections)).not.toEqual(
      JSON.stringify(pB.geometry.roomConnections)
    );

    const bounds = { width: SW2_WORLD_WIDTH, height: SW2_WORLD_HEIGHT };
    const navOpts = { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 };

    for (const puzzle of [pA, pB]) {
      const mermanSegs = getShipwreckV2ObstacleSegments([], [1], [], 1, puzzle.geometry, true);
      const humanSegs = getShipwreckV2ObstacleSegments([], [1], [], 1, puzzle.geometry, false);
      const startPt = puzzle.geometry.campPos;

      const pointsToValidate = [
        { id: 'camp', x: startPt.x, y: startPt.y, zone: 1 },
        ...puzzle.puzzleEntities
      ];
      const spacing = validateEntitySpacing(pointsToValidate, {
        minEntityDistance: 12,
        wallPolylines: puzzle.geometry.wallPolylines,
        minWallMargin: 4.5,
        checkAllPairs: true
      });
      expect(spacing.violations).toEqual([]);

      const hullXs = SHIPWRECK_V2_HULL_POLYGON.map((p) => p.x);
      const hullYs = SHIPWRECK_V2_HULL_POLYGON.map((p) => p.y);
      expect(SW2_WORLD_HEIGHT).toBeGreaterThan(SW2_WORLD_WIDTH);
      expect(Math.max(...hullYs) - Math.min(...hullYs)).toBeGreaterThan(Math.max(...hullXs) - Math.min(...hullXs));

      const witch = puzzle.puzzleEntities.find((e) => e.id === 'sea_witch');
      expect(isInsideShipwreckV2Hull(witch.x, witch.y)).toBe(false);
      // Anchor rests on seabed below the floating Sea Witch
      expect(startPt.y).toBeGreaterThan(witch.y);
      expect(Math.hypot(witch.x - startPt.x, witch.y - startPt.y)).toBeLessThanOrEqual(32);

      // Thick solid wooden hull shells block non-breach plank clicks while breaches and exterior water remain clear
      const hullUpperWood = shipPctToWorld(56.0, 41.2);
      const hullLowerWood = shipPctToWorld(56.0, 79.2);
      expect(isInsideShipwreckV2HullShell(hullUpperWood.x, hullUpperWood.y)).toBe(true);
      expect(isInsideShipwreckV2HullShell(hullLowerWood.x, hullLowerWood.y)).toBe(true);
      expect(isInsideShipwreckV2HullShell(startPt.x, startPt.y)).toBe(false);
      expect(isInsideShipwreckV2HullShell(witch.x, witch.y)).toBe(false);

      let insideCount = 0;
      const nonGoalFlooded = puzzle.puzzleEntities.filter((e) => !e.requiresHuman && e.id !== 'sea_witch');
      for (const ent of puzzle.puzzleEntities) {
        if (ent.requiresHuman) {
          expect(isInShipwreckV2AirPocket(ent.x, ent.y)).toBe(true);
          expect(findGlobalPath(startPt, ent, mermanSegs, bounds, [], 2.5, navOpts)).toEqual([]);
          expect(findGlobalPath(startPt, ent, humanSegs, bounds, [], 2.5, navOpts).length).toBeGreaterThan(0);
        } else {
          if (isInsideShipwreckV2Hull(ent.x, ent.y)) insideCount++;
          expect(isInShipwreckV2AirPocket(ent.x, ent.y)).toBe(false);
          expect(findGlobalPath(startPt, ent, mermanSegs, bounds, [], 2.5, navOpts).length).toBeGreaterThan(0);
        }
      }
      expect(insideCount / nonGoalFlooded.length).toBeGreaterThanOrEqual(0.75);

      // Verify both opposite exterior sides (Left Mast Reef & Right Keel Spill) plus wider ship-viewing ocean channels up to the canyon cliffs are reachable
      const exteriorNonWitch = nonGoalFlooded.filter((e) => !isInsideShipwreckV2Hull(e.x, e.y));
      expect(exteriorNonWitch.some((e) => e.x < 90)).toBe(true);
      expect(exteriorNonWitch.some((e) => e.x > 155)).toBe(true);
      const gunDeckPt = shipPctToWorld(42.4, 51.0);
      const mastReefPt = shipPctToWorld(42.5, 33.0);
      const farLeftCanyonPt = { x: 42, y: 245 };
      const cargoHoldPt = shipPctToWorld(42.5, 69.0);
      const keelSpillPt = shipPctToWorld(39.5, 83.5);
      const farRightCanyonPt = { x: 238, y: 290 };
      const obsPolys = puzzle.geometry.obstaclePolygons || [];
      expect(obsPolys.length).toBe(3);
      expect(findGlobalPath(gunDeckPt, mastReefPt, mermanSegs, bounds, obsPolys, 2.5, navOpts).length).toBeGreaterThan(0);
      expect(findGlobalPath(mastReefPt, farLeftCanyonPt, mermanSegs, bounds, obsPolys, 2.5, navOpts).length).toBeGreaterThan(0);
      // Full left exterior canyon route from Anchor to farLeftCanyonPt & Mast stays open outside hull
      const leftExtPath = findGlobalPath(startPt, farLeftCanyonPt, mermanSegs, bounds, obsPolys, 2.5, navOpts);
      expect(leftExtPath.length).toBeGreaterThan(0);
      expect(leftExtPath.every((pt) => !isInsideShipwreckV2Hull(pt.x, pt.y))).toBe(true);
      expect(findGlobalPath(cargoHoldPt, keelSpillPt, mermanSegs, bounds, obsPolys, 2.5, navOpts).length).toBeGreaterThan(0);
      expect(findGlobalPath(keelSpillPt, farRightCanyonPt, mermanSegs, bounds, obsPolys, 2.5, navOpts).length).toBeGreaterThan(0);
      expect(isInShipwreckV2AirPocket(SHIPWRECK_V2_CHEST_POS.x, SHIPWRECK_V2_CHEST_POS.y)).toBe(true);
    }
  });

  it('scales floating presets, requires 2 non-unique items for Sea Witch, enforces multi-item Clam traps on Hard/Expert, and keeps Marooned Spirit in Bow Strongroom', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const easy = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-scale');
    const norm5 = generateShipwreckV2Puzzle(sw2, 5, 1, 'sw2-scale');
    const hard = generateShipwreckV2Puzzle(sw2, 7, 4, 'sw2-scale');
    const expert = generateShipwreckV2Puzzle(sw2, 8, 6, 'sw2-scale');

    // Easy & 5-step puzzles reserve 1 slot for carried lanternfish (peak unique puzzle items <= 3)
    for (const reservedPuzzle of [easy, norm5]) {
      const simInv = [...reservedPuzzle.startItems];
      let peakUnique = uniqueCount(simInv);
      for (const step of reservedPuzzle.solution) {
        if (step.reqType === 'AND') {
          for (const req of step.usedItems || []) {
            const idx = simInv.indexOf(req);
            if (idx > -1) simInv.splice(idx, 1);
          }
        } else if (step.itemId) {
          const idx = simInv.indexOf(step.itemId);
          if (idx > -1) simInv.splice(idx, 1);
        }
        const ent = reservedPuzzle.puzzleEntities.find((e) => e.id === step.entityId);
        if (ent?.reward) {
          for (let rc = 0; rc < (ent.rewardCount || 1); rc++) simInv.push(ent.reward);
        }
        peakUnique = Math.max(peakUnique, uniqueCount(simInv));
      }
      expect(peakUnique).toBeLessThanOrEqual(3);
    }

    expect(easy.goalEntityId).toBe('marooned_spirit');
    expect(hard.goalEntityId).toBe('marooned_spirit');
    expect(expert.goalEntityId).toBe('marooned_spirit');

    // Sea Witch asks for 2 non-unique items from the shared treasure pool
    const easyWitch = easy.puzzleEntities.find((e) => e.id === 'sea_witch');
    const expertWitch = expert.puzzleEntities.find((e) => e.id === 'sea_witch');
    expect(easyWitch.requires.length).toBe(2);
    expect(expertWitch.requires.length).toBe(2);

    for (const req of [...easyWitch.requires, ...expertWitch.requires]) {
      expect(SHIPWRECK_V2_TREASURE_POOL).toContain(req);
    }

    // Floating presets in solution scale down: 2 or 3 on Easy (one may be a spare) -> 1 on Hard -> 0 on Expert
    const countUsedPresets = (p) => p.solution.filter((s) => s.entityId?.startsWith('preset_')).length;
    expect(easy.puzzleEntities.filter((e) => e.id.startsWith('preset_')).length).toBe(3);
    expect(countUsedPresets(easy)).toBeGreaterThanOrEqual(2);
    expect(countUsedPresets(hard)).toBe(1);
    expect(countUsedPresets(expert)).toBe(0);

    // Hard & Expert feature multi-item Clams and verified greedy trade traps
    const expertClams = expert.puzzleEntities.filter((e) => e.id.startsWith('clam'));
    expect(expertClams.length).toBe(3);
    expect(expertClams.some((c) => (c.rewardCount || 1) >= 2)).toBe(true);
    expect(hard.difficulty.greedySolvable).toBe(false);
    expect(hard.difficulty.greedyTrapCount).toBeGreaterThanOrEqual(1);
    expect(expert.difficulty.greedySolvable).toBe(false);
    expect(expert.difficulty.greedyTrapCount).toBeGreaterThanOrEqual(1);

    const witchIdx = expert.solution.findIndex((s) => s.entityId === 'sea_witch');
    const spiritIdx = expert.solution.findIndex((s) => s.entityId === 'marooned_spirit');
    expect(witchIdx).toBeGreaterThan(-1);
    expect(spiritIdx).toBeGreaterThan(witchIdx);

    for (const ent of expert.puzzleEntities) {
      expect(isValidEntityTrade(ent)).toBe(true);
    }

    expect(isInsideShipwreckV2Hull(SHIPWRECK_V2_AIR_BOUNCE_POS.x, SHIPWRECK_V2_AIR_BOUNCE_POS.y)).toBe(true);
    expect(isInShipwreckV2AirPocket(SHIPWRECK_V2_AIR_BOUNCE_POS.x, SHIPWRECK_V2_AIR_BOUNCE_POS.y)).toBe(false);
  });

  it('keeps air refill strictly inside Air Pocket, uses isotropic 1:1 wild light radius, and loops side lanternfish offscreen-to-offscreen', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    expect(isAtAirRefillZone(sw2, SHIPWRECK_V2_CAMP_POS, SHIPWRECK_V2_CAMP_POS)).toBe(false);
    expect(isAtAirRefillZone(sw2, SHIPWRECK_V2_AIR_POCKET_RETURN_POS, SHIPWRECK_V2_CAMP_POS)).toBe(true);

    // Isotropic 1:1 distance: vertical delta 16 from lanternfish at (30, 260) is within radius 20
    expect(isPointIlluminatedByWildLight(sw2, { x: 30, y: 276 }, [{ x: 30, y: 260 }])).toBe(true);

    const sideFish = {
      id: 'lf_test',
      type: 'blowfish',
      y: 220,
      startX: -28,
      endX: -28,
      turnaroundX: 42,
      startY: 220,
      endY: 305,
      speed: 20,
      spawnTime: 1000
    };
    const atStart = getSchoolFishPosition(sideFish, 1000);
    const atQuarter = getSchoolFishPosition(sideFish, 6000);
    const atMid = getSchoolFishPosition(sideFish, 11000);
    const atThreeQuarter = getSchoolFishPosition(sideFish, 16000);
    const atEnd = getSchoolFishPosition(sideFish, 21000);
    expect(atStart.x).toBe(-28);
    expect(atQuarter.x).toBeGreaterThan(atStart.x);
    expect(isSchoolFishFacingRight(sideFish, 6000)).toBe(true);
    expect(atMid.x).toBeCloseTo(42, 1);
    expect(atThreeQuarter.x).toBeLessThan(atMid.x);
    expect(isSchoolFishFacingRight(sideFish, 16000)).toBe(false);
    expect(isInsideShipwreckV2Hull(atMid.x, atMid.y)).toBe(false);
    expect(atEnd.x).toBeCloseTo(-28, 1);

    const spooked = createSpookedFishState(sideFish, 9000);
    expect(spooked.turnaroundX).toBeUndefined();
    expect(isSchoolFishFacingRight(spooked, 9050)).toBe(false);
    expect(spooked.speed).toBeLessThan(4);

    // Return leg (t = 16000) swims LEFT, so behind-the-fish is at +x and triggers spooking
    expect(
      shouldSpookFishFromPoint(sideFish, { x: atThreeQuarter.x + 12, y: atThreeQuarter.y }, 16000, true)
    ).toBe(true);
    expect(
      shouldSpookFishFromPoint(sideFish, { x: atThreeQuarter.x - 16, y: atThreeQuarter.y }, 16000, true)
    ).toBe(false);
  });
});
