import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { UNDERGROUND_PRESETS } from '../src/levels/cave_shared/presets.js';
import {
  getUndergroundObstaclePolygons,
  CAVE_WALL_VERTICES,
  UNDERGROUND_BRAZIERS,
  UNDERGROUND_LANDMARKS
} from '../src/levels/underground/geometry.ts';
import { findGlobalPath } from '../src/logic/pathfinding.js';
import { findSegmentedRockBreachTarget } from '../src/logic/navigation.ts';
import { getCorridorBounds } from '../src/logic/geometry.ts';
import {
  getObstacleSegments,
  getProceduralObstacleSegments,
  getSegmentedRockSegmentCenter,
  computeVisibleEntitiesSet,
  getVisibilityPolygon,
  isPointInVisibilityPolygon
} from '../src/logic/visibility.js';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

// The generated puzzles are checked in level_check_underground.full.test.js.
describe('Underground map, sight and rock passages', () => {
  it('has moles only from Hard up, no braziers, no forced jump to the Deep Cave, and its own landmarks', () => {
    expect(LEVEL_REGISTRY.underground.mechanics.nextLevelId).toBeUndefined();
    const moles = Object.fromEntries(Object.entries(UNDERGROUND_PRESETS).map(([id, p]) => [id, p.numDiggers]));
    expect(moles).toEqual({ easy: 0, normal: 0, hard: 2, expert: 3 });
    expect(UNDERGROUND_BRAZIERS).toEqual([]);
    const kinds = UNDERGROUND_LANDMARKS.map(l => l.kind);
    expect(kinds).not.toContain('mushroom_grove');
    expect(kinds).not.toContain('ruined_arch');
    expect(kinds).toContain('mine_timbers');
    expect(kinds).toContain('abyss_exit_sanctum');
  });

  it('opens sight through peekable rocks and cracked Phase-1 boulders while keeping movement blocked', () => {
    const mockNodes = [
      { id: 'rock_left_1', x: 36, y: 22, zone: 1, isGatekeeper: true, gateType: 'rock', maxPhases: 2, unlocksZones: [2] },
      { id: 'rock_right_1', x: 76, y: 23, zone: 1, isGatekeeper: true, gateType: 'rock', peekable: true, maxPhases: 1, unlocksZones: [3] }
    ];

    const segsIntact = getObstacleSegments(mockNodes, CAVE_WALL_VERTICES, [1], [], 2.5);
    const leftSegsIntact = segsIntact.filter(s => s.rockId === 'rock_left_1');
    const rightSegsIntact = segsIntact.filter(s => s.rockId === 'rock_right_1');
    expect(leftSegsIntact.every(s => s.blocksSight === true)).toBe(true);
    expect(rightSegsIntact.every(s => s.blocksSight === false)).toBe(true);

    // After hitting rock_left_1 once (#p1), sight opens while movement box stays solid
    const segsCracked = getObstacleSegments(mockNodes, CAVE_WALL_VERTICES, [1], ['rock_left_1#p1'], 2.5);
    const leftSegsCracked = segsCracked.filter(s => s.rockId === 'rock_left_1');
    expect(leftSegsCracked.length).toBe(4);
    expect(leftSegsCracked.every(s => s.isRock === true && s.blocksSight === false)).toBe(true);

    // Pathfinding still blocks walking through cracked-but-unbroken rock_left_1
    const polys = getUndergroundObstaclePolygons(2.5);
    const pathAcrossCracked = findGlobalPath(
      { x: 36, y: 18 * 2.5 },
      { x: 36, y: 27 * 2.5 },
      segsCracked,
      { width: 100, height: 250 },
      polys,
      2.5
    );
    expect(pathAcrossCracked).toEqual([]);
  });

  it('blocks sight across intact 4-segment rocks, shoots light through 1 broken rock, and requires 2 adjacent rocks to pass', () => {
    const segNode = [
      {
        id: 'rock_left_1',
        x: 36,
        y: 22,
        zone: 1,
        isGatekeeper: true,
        gateType: 'rock',
        requiredAdjacent: 2,
        unlocksZones: [2],
        rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
      },
      {
        id: 'rock_right_1',
        x: 76,
        y: 23,
        zone: 1,
        isGatekeeper: true,
        gateType: 'rock',
        requiredAdjacent: 2,
        unlocksZones: [3],
        rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
      }
    ];
    const bounds = getCorridorBounds(22, CAVE_WALL_VERTICES, false);
    const slotW = (bounds.xRight - bounds.xLeft) / 4;
    const slot0CenterX = bounds.xLeft + 0.5 * slotW;
    const slot1CenterX = bounds.xLeft + 1.5 * slotW;
    const polys = getUndergroundObstaclePolygons(2.5);
    const heroLogical = { x: slot1CenterX, y: 18 };
    const heroOrigin = { x: slot1CenterX, y: 18 * 2.5 };
    const pointBehindSlot0 = { x: slot0CenterX, y: 25 * 2.5 };
    const pointBehindSlot1 = { x: slot1CenterX, y: 25 * 2.5 };

    // 0 broken: blocks 100% of sight AND movement
    const segs0 = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], [], 2.5);
    const poly0 = getVisibilityPolygon(heroLogical, segs0, 55, 2.5);
    expect(isPointInVisibilityPolygon(pointBehindSlot1, poly0)).toBe(false);
    expect(isPointInVisibilityPolygon(pointBehindSlot0, poly0)).toBe(false);
    expect(findGlobalPath(heroOrigin, pointBehindSlot1, segs0, { width: 100, height: 250 }, polys, 2.5)).toEqual([]);

    // 1 broken (#s1): light shoots physically through slot 1 while intact slot 0 still shadows & movement is blocked
    const segs1 = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], ['rock_left_1#s1'], 2.5);
    const poly1 = getVisibilityPolygon(heroLogical, segs1, 55, 2.5);
    expect(isPointInVisibilityPolygon(pointBehindSlot1, poly1)).toBe(true);
    expect(isPointInVisibilityPolygon(pointBehindSlot0, poly1)).toBe(false);
    expect(findGlobalPath(heroOrigin, pointBehindSlot1, segs1, { width: 100, height: 250 }, polys, 2.5)).toEqual([]);

    // 2 non-adjacent broken (#s0 and #s2): movement STILL blocked
    const segsNonAdj = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], ['rock_left_1#s0', 'rock_left_1#s2'], 2.5);
    expect(findGlobalPath(heroOrigin, pointBehindSlot1, segsNonAdj, { width: 100, height: 250 }, polys, 2.5)).toEqual([]);

    // 2 adjacent broken (#s1 and #s2): passage opens and pathfinding succeeds through the gap
    const segsAdj = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], ['rock_left_1#s1', 'rock_left_1#s2'], 2.5);
    const pathOpen = findGlobalPath(heroOrigin, pointBehindSlot1, segsAdj, { width: 100, height: 250 }, polys, 2.5);
    expect(pathOpen.length).toBeGreaterThan(0);

    // Bottom map boundary lets torchlight shine downward onto decorative lower rocks while blocking movement past y=100
    const bottomPolys = getVisibilityPolygon({ x: 68, y: 97.5 }, segs0, 52, 2.5);
    expect(bottomPolys.some(pt => pt.y > 250)).toBe(true);
    expect(findGlobalPath({ x: 68, y: 97.5 * 2.5 }, { x: 68, y: 105 * 2.5 }, segs0, { width: 100, height: 250 }, polys, 2.5)).toEqual([]);
    // Bottom diggable rocks (bottom_rock_0..4) block light so only the top row is visible from the exit,
    // and reveal subsequent rows when dug
    const bottomRocks = loadFrozenPuzzle('underground').puzzleEntities.filter(e => e.id.startsWith('bottom_rock_'));
    expect(bottomRocks.length).toBe(5);

    const bSegs0 = getObstacleSegments(bottomRocks, CAVE_WALL_VERTICES, [9], [], 2.5);
    const bVis0 = computeVisibleEntitiesSet({
      puzzleEntities: bottomRocks,
      playerPos: { x: 68, y: 97.5 },
      obstacleSegments: bSegs0,
      torchRadius: 50,
      yScale: 2.5,
      hasPickaxe: true,
      caveWallVertices: CAVE_WALL_VERTICES
    });
    expect(bVis0.has('bottom_rock_0')).toBe(true);
    expect(bVis0.has('bottom_rock_1')).toBe(false);
    expect(bVis0.has('bottom_rock_2')).toBe(false);

    const bSegs1 = getObstacleSegments(bottomRocks, CAVE_WALL_VERTICES, [9], ['bottom_rock_0#s0'], 2.5);
    const bVis1 = computeVisibleEntitiesSet({
      puzzleEntities: bottomRocks,
      playerPos: { x: 68, y: 97.5 },
      obstacleSegments: bSegs1,
      torchRadius: 50,
      yScale: 2.5,
      hasPickaxe: true,
      caveWallVertices: CAVE_WALL_VERTICES
    });
    expect(bVis1.has('bottom_rock_1')).toBe(true);
    expect(bVis1.has('bottom_rock_2')).toBe(false);
  });

  it('scales vertical distance by yScale in computeVisibleEntitiesSet', () => {
    const farVerticalEntity = {
      id: 'far_vert',
      x: 50,
      y: 30,
      zone: 1,
      requires: [],
      reqType: 'AND',
      reward: 'gem'
    };
    const visible = computeVisibleEntitiesSet({
      puzzleEntities: [farVerticalEntity],
      playerPos: { x: 50, y: 2 },
      obstacleSegments: [],
      torchRadius: 50,
      yScale: 2.5,
      hasPickaxe: true
    });
    expect(visible.has('far_vert')).toBe(false);
  });

  it('resolves peek and squeeze breach targets cleanly along the broken segment axis for horizontal and vertical rocks', () => {
    const segRock = {
      id: 'rock_left_1',
      x: 36,
      y: 22,
      zone: 1,
      isGatekeeper: true,
      gateType: 'rock',
      unlocksZones: [2],
      requiredAdjacent: 2,
      rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
    };
    const defeated = ['rock_left_1#s1'];
    const segs = getObstacleSegments([segRock], CAVE_WALL_VERTICES, [1], defeated, 2.5);
    const polys = getUndergroundObstaclePolygons(2.5);
    const gapCenter = getSegmentedRockSegmentCenter(segRock, 1, CAVE_WALL_VERTICES);

    const peekTarget = findSegmentedRockBreachTarget({
      lastPos: { x: 40, y: 17, zone: 1, depth: 3 },
      targetX: gapCenter.x,
      targetY: gapCenter.y,
      puzzleEntities: [segRock],
      defeated,
      caveWallVertices: CAVE_WALL_VERTICES,
      obstacleSegments: segs,
      obstaclePolygons: polys,
      worldWidth: 100,
      worldHeight: 295,
      yScale: 2.5,
      useIsotropic: false,
      levelId: 'underground'
    });
    expect(peekTarget).not.toBeNull();
    expect(peekTarget.intent).toBe('peek');
    expect(Math.abs(peekTarget.peepPoint.x - gapCenter.x)).toBeLessThan(1.5);
    expect(peekTarget.peepPoint.y).toBeLessThan(20.5);
    expect(peekTarget.path.length).toBeGreaterThan(0);

    const squeezeTarget = findSegmentedRockBreachTarget({
      lastPos: { x: 40, y: 17, zone: 1, depth: 3 },
      targetX: gapCenter.x,
      targetY: 28,
      puzzleEntities: [segRock],
      defeated,
      caveWallVertices: CAVE_WALL_VERTICES,
      obstacleSegments: segs,
      obstaclePolygons: polys,
      worldWidth: 100,
      worldHeight: 295,
      yScale: 2.5,
      useIsotropic: false,
      levelId: 'underground'
    });
    expect(squeezeTarget).not.toBeNull();
    expect(squeezeTarget.intent).toBe('squeeze');
    expect(Math.abs(squeezeTarget.nudgePoint.x - squeezeTarget.peepPoint.x)).toBeLessThan(0.01);
    expect(squeezeTarget.nudgePoint.y).toBeGreaterThan(squeezeTarget.peepPoint.y);

    // Vertical collar rock (isotropic deep_cave style)
    const vRock = {
      id: 'v_rock',
      x: 50,
      y: 50,
      zone: 1,
      isGatekeeper: true,
      gateType: 'rock',
      unlocksZones: [2],
      requiredAdjacent: 2,
      collarBounds: { orientation: 'vertical', xLeft: 47, xRight: 53, yTop: 40, yBottom: 60 },
      rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
    };
    const vGeo = {
      worldWidth: 100,
      worldHeight: 100,
      obstaclePolygons: [],
      outerBoundary: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 }
      ]
    };
    const vSegs = getProceduralObstacleSegments([vRock], vGeo, ['v_rock#s2']);
    const vCenter = getSegmentedRockSegmentCenter(vRock, 2, null);
    const vSqueeze = findSegmentedRockBreachTarget({
      lastPos: { x: 40, y: 45, zone: 1, depth: 3 },
      targetX: 60,
      targetY: vCenter.y,
      puzzleEntities: [vRock],
      defeated: ['v_rock#s2'],
      caveWallVertices: null,
      obstacleSegments: vSegs,
      obstaclePolygons: [],
      worldWidth: 100,
      worldHeight: 100,
      yScale: 1,
      useIsotropic: true,
      levelId: 'deep_cave'
    });
    expect(vSqueeze).not.toBeNull();
    expect(vSqueeze.intent).toBe('squeeze');
    expect(Math.abs(vSqueeze.peepPoint.y - vCenter.y)).toBeLessThan(1.5);
    expect(Math.abs(vSqueeze.nudgePoint.y - vSqueeze.peepPoint.y)).toBeLessThan(0.01);
    expect(vSqueeze.nudgePoint.x).toBeGreaterThan(vSqueeze.peepPoint.x);
  });
});
