import { describe, it, expect } from 'vitest';
import { 
  castRays,
  getVisibilityPolygon, 
  getObstacleSegments,
  getProceduralObstacleSegments,
  isPointInVisibilityPolygon, 
  checkCollision,
  computeVisibleEntitiesSet
} from '../src/logic/visibility.js';
import { findGlobalPath } from '../src/logic/pathfinding.js';
import {
  clampCaveWaypointsToLightRadius,
  computeNavigationPath
} from '../src/logic/navigation.js';
import { DEEP_CAVE_HERO_RADIUS } from '../src/constants.js';
import { CAVE_WALL_VERTICES } from '../src/levels/underground/components.jsx';
import {
  UNDERGROUND_PRESETS,
  isFogPersistentCaveStructure,
  resolveCaveDarknessMode
} from '../src/levels/cave_shared/presets.ts';
import { DEEP_CAVE_PRESETS } from '../src/levels/deep_cave/presets.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { selectVisibleEntityIds } from '../src/engine/index.ts';

describe('Visibility & Raycasting Regression Suite', () => {
  it('generates a visibility polygon using boundary obstacle segments', () => {
    const origin = { x: 50, y: 10 };
    const radius = 30;
    const segments = getObstacleSegments([], CAVE_WALL_VERTICES, [1], [], 2.5);
    const polygon = getVisibilityPolygon(origin, segments, radius, 2.5);

    expect(polygon.length).toBeGreaterThan(10);
    // Origin is illuminated
    expect(isPointInVisibilityPolygon(origin, polygon)).toBe(true);
  });

  it('casts shadow behind linear obstacle segment', () => {
    const origin = { x: 50, y: 10 };
    const radius = 40;
    // Bounding segments + a horizontal wall at y=25
    const segments = [
      { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } },
      { a: { x: 100, y: 0 }, b: { x: 100, y: 100 } },
      { a: { x: 100, y: 100 }, b: { x: 0, y: 100 } },
      { a: { x: 0, y: 100 }, b: { x: 0, y: 0 } },
      { a: { x: 20, y: 25 }, b: { x: 80, y: 25 } }
    ];
    const polygon = getVisibilityPolygon(origin, segments, radius, 1);

    expect(polygon.length).toBeGreaterThan(6);
    // Point directly behind wall (e.g. x=50, y=35) should NOT be inside polygon
    const behindWall = { x: 50, y: 35 };
    expect(isPointInVisibilityPolygon(behindWall, polygon)).toBe(false);

    // Point in front of wall (e.g. x=50, y=18) should BE inside polygon
    const inFrontOfWall = { x: 50, y: 18 };
    expect(isPointInVisibilityPolygon(inFrontOfWall, polygon)).toBe(true);
  });

  it('detects line segment collisions accurately', () => {
    const segments = [
      { a: { x: 0, y: 50 }, b: { x: 100, y: 50 } }
    ];

    // Segment intersecting the horizontal wall (y=20 to y=80)
    expect(checkCollision({ x: 50, y: 20 }, { x: 50, y: 80 }, segments)).toBe(true);

    // Segment not intersecting (both above y=50)
    expect(checkCollision({ x: 10, y: 20 }, { x: 90, y: 20 }, segments)).toBe(false);
  });

  it('reveals distant entities illuminated by extra static light sources (lit braziers)', () => {
    const distantEnt = { id: 'far_trader', x: 80, y: 220, zone: 2, requires: ['crystal'], reqType: 'AND', reward: 'relic' };
    const baseVisible = computeVisibleEntitiesSet({
      puzzleEntities: [distantEnt],
      playerPos: { x: 20, y: 20 },
      obstacleSegments: [],
      torchRadius: 48,
      yScale: 1,
      hasPickaxe: true
    });
    expect(baseVisible.has('far_trader')).toBe(false);

    const brazierLitVisible = computeVisibleEntitiesSet({
      puzzleEntities: [distantEnt],
      playerPos: { x: 20, y: 20 },
      obstacleSegments: [],
      torchRadius: 48,
      yScale: 1,
      hasPickaxe: true,
      extraLightSources: [{ x: 75, y: 215, radius: 42 }]
    });
    expect(brazierLitVisible.has('far_trader')).toBe(true);
  });

  it('never hides what lies outside the wreck in the dark', () => {
    const query = { from: { x: 0, y: 0 }, segments: [], radius: 1, yScale: 1 };
    const visible = (levelId, puzzleEntities) =>
      [...selectVisibleEntityIds({ levelId, puzzle: { puzzleEntities } }, LEVEL_REGISTRY[levelId], query)].sort();
    const ent = (id, x, y, extra = {}) => ({ id, x, y, zone: 1, requires: [], reqType: 'AND', reward: null, ...extra });

    expect(visible('shipwreck', [ent('sea_witch', 80, 80), ent('crab', 80, 80), ent('chest', 80, 80, { isGoal: true })]))
      .toEqual(['chest', 'sea_witch']);
    expect(visible('shipwreck_v2', [ent('sea_witch', 160, 250), ent('inside', 160, 250), ent('outside', 160, 20)]))
      .toEqual(['outside', 'sea_witch']);
    expect(visible('underground', [ent('sea_witch', 80, 80)])).toEqual([]);
  });

  it('does not leak rays through shared corner vertices or +/- PI wraparound boundaries', () => {
    const cornerSegs = [
      { a: { x: 0, y: 0 }, b: { x: 140, y: 0 } },
      { a: { x: 140, y: 0 }, b: { x: 140, y: 140 } },
      { a: { x: 140, y: 140 }, b: { x: 0, y: 140 } },
      { a: { x: 0, y: 140 }, b: { x: 0, y: 0 } },
      { a: { x: 94.0667, y: 16.1493 }, b: { x: 93.333333, y: 21.333333 } },
      { a: { x: 93.333333, y: 21.333333 }, b: { x: 106.666667, y: 21.333333 } }
    ];
    const origin = { x: 123, y: 51 };
    const poly = getVisibilityPolygon(origin, cornerSegs, 48, 1);

    expect(isPointInVisibilityPolygon({ x: 91, y: 19 }, poly)).toBe(false);
    expect(poly.every(v => v.angle >= -Math.PI && v.angle < Math.PI)).toBe(true);

    // Vertex directly left of origin (angle = +/- PI) must keep wrapped rays in [-PI, PI)
    const leftWallSegs = [
      { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } },
      { a: { x: 100, y: 0 }, b: { x: 100, y: 100 } },
      { a: { x: 100, y: 100 }, b: { x: 0, y: 100 } },
      { a: { x: 0, y: 100 }, b: { x: 0, y: 0 } },
      { a: { x: 40, y: 30 }, b: { x: 40, y: 50 } },
      { a: { x: 40, y: 50 }, b: { x: 40, y: 100 } }
    ];
    const polyLeft = castRays({ x: 60, y: 50 }, leftWallSegs, 50);
    expect(polyLeft.every(v => v.angle >= -Math.PI && v.angle < Math.PI)).toBe(true);
    expect(isPointInVisibilityPolygon({ x: 30, y: 50 }, polyLeft)).toBe(false);
  });

  it('detects collisions even when origin is right next to a wall segment', () => {
    const wall = [{ a: { x: 50, y: 0 }, b: { x: 50, y: 100 } }];
    expect(checkCollision({ x: 49.98, y: 50 }, { x: 80, y: 50 }, wall)).toBe(true);
  });

  it('supports horizontal and vertical segmented rocks in getProceduralObstacleSegments for peeking and passing', () => {
    const horizGeometry = {
      worldWidth: 100,
      worldHeight: 192,
      wallPolylines: [
        [
          { x: 0, y: 61 },
          { x: 40, y: 61 },
          { x: 40, y: 67 },
          { x: 0, y: 67 }
        ],
        [
          { x: 60, y: 61 },
          { x: 100, y: 61 },
          { x: 100, y: 67 },
          { x: 60, y: 67 }
        ]
      ]
    };
    const vertGeometry = {
      worldWidth: 100,
      worldHeight: 192,
      wallPolylines: [
        [
          { x: 30.33, y: 0 },
          { x: 36.33, y: 0 },
          { x: 36.33, y: 85.33 },
          { x: 30.33, y: 85.33 }
        ],
        [
          { x: 30.33, y: 106.67 },
          { x: 36.33, y: 106.67 },
          { x: 36.33, y: 192 },
          { x: 30.33, y: 192 }
        ]
      ]
    };
    const horizRock = {
      id: 'h_rock',
      x: 50,
      y: 64,
      zone: 1,
      isGatekeeper: true,
      gateType: 'rock',
      requiredAdjacent: 2,
      rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }],
      collarBounds: { orientation: 'horizontal', xLeft: 40, xRight: 60, yTop: 61, yBottom: 67 }
    };
    const vertRock = {
      id: 'v_rock',
      x: 33.33,
      y: 96,
      zone: 1,
      isGatekeeper: true,
      gateType: 'rock',
      requiredAdjacent: 2,
      rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }],
      collarBounds: { orientation: 'vertical', xLeft: 30.33, xRight: 36.33, yTop: 85.33, yBottom: 106.67 }
    };

    // Horizontal: 0 broken blocks sight & walk; 1 broken (#s1) allows torchlight peek through slot 1 while blocking walk; 2 adjacent opens walk
    const hSegs0 = getProceduralObstacleSegments([horizRock], horizGeometry, []);
    const hPoly0 = getVisibilityPolygon({ x: 47.5, y: 54 }, hSegs0, 40, 1);
    expect(isPointInVisibilityPolygon({ x: 47.5, y: 74 }, hPoly0)).toBe(false);
    expect(findGlobalPath({ x: 50, y: 54 }, { x: 50, y: 74 }, hSegs0, { width: 100, height: 192 }, [], 2.5, { radius: 3 })).toEqual([]);

    const hSegs1 = getProceduralObstacleSegments([horizRock], horizGeometry, ['h_rock#s1']);
    const hPoly1 = getVisibilityPolygon({ x: 47.5, y: 54 }, hSegs1, 40, 1);
    expect(isPointInVisibilityPolygon({ x: 47.5, y: 74 }, hPoly1)).toBe(true);
    expect(isPointInVisibilityPolygon({ x: 42.5, y: 74 }, hPoly1)).toBe(false);
    expect(findGlobalPath({ x: 50, y: 54 }, { x: 50, y: 74 }, hSegs1, { width: 100, height: 192 }, [], 2.5, { radius: 3 })).toEqual([]);

    const hSegs2 = getProceduralObstacleSegments([horizRock], horizGeometry, ['h_rock#s1', 'h_rock#s2']);
    expect(findGlobalPath({ x: 50, y: 54 }, { x: 50, y: 74 }, hSegs2, { width: 100, height: 192 }, [], 2.5, { radius: 3 }).length).toBeGreaterThan(0);

    // Vertical: 0 broken blocks sight & walk; 1 broken (#s1) opens vertical sight slit while blocking walk; 2 adjacent opens walk
    const vSegs0 = getProceduralObstacleSegments([vertRock], vertGeometry, []);
    const vPoly0 = getVisibilityPolygon({ x: 24, y: 93.3 }, vSegs0, 40, 1);
    expect(isPointInVisibilityPolygon({ x: 44, y: 93.3 }, vPoly0)).toBe(false);
    expect(findGlobalPath({ x: 24, y: 96 }, { x: 44, y: 96 }, vSegs0, { width: 100, height: 192 }, [], 2.5, { radius: 3 })).toEqual([]);

    const vSegs1 = getProceduralObstacleSegments([vertRock], vertGeometry, ['v_rock#s1']);
    const vPoly1 = getVisibilityPolygon({ x: 24, y: 93.3 }, vSegs1, 40, 1);
    expect(isPointInVisibilityPolygon({ x: 44, y: 93.3 }, vPoly1)).toBe(true);
    expect(isPointInVisibilityPolygon({ x: 44, y: 88.0 }, vPoly1)).toBe(false);
    expect(findGlobalPath({ x: 24, y: 96 }, { x: 44, y: 96 }, vSegs1, { width: 100, height: 192 }, [], 2.5, { radius: 3 })).toEqual([]);

    const vSegs2 = getProceduralObstacleSegments([vertRock], vertGeometry, ['v_rock#s1', 'v_rock#s2']);
    expect(findGlobalPath({ x: 24, y: 96 }, { x: 44, y: 96 }, vSegs2, { width: 100, height: 192 }, [], 2.5, { radius: 3 }).length).toBeGreaterThan(0);
  });

  it('resolves unified cave darkness mode strictly by difficulty across both cave levels', () => {
    // Easy -> permanently revealed after leaving
    expect(resolveCaveDarknessMode('underground', UNDERGROUND_PRESETS.easy)).toBe('revealed');
    expect(resolveCaveDarknessMode('deep_cave', DEEP_CAVE_PRESETS.easy)).toBe('revealed');

    // Normal & Hard -> dim fog-of-war after leaving
    expect(resolveCaveDarknessMode('underground', UNDERGROUND_PRESETS.normal)).toBe('fog');
    expect(resolveCaveDarknessMode('deep_cave', DEEP_CAVE_PRESETS.normal)).toBe('fog');
    expect(resolveCaveDarknessMode('underground', UNDERGROUND_PRESETS.hard)).toBe('fog');
    expect(resolveCaveDarknessMode('deep_cave', DEEP_CAVE_PRESETS.hard)).toBe('fog');

    // Expert -> full darkness returns after leaving
    expect(resolveCaveDarknessMode('underground', UNDERGROUND_PRESETS.expert)).toBe('darkness');
    expect(resolveCaveDarknessMode('deep_cave', DEEP_CAVE_PRESETS.expert)).toBe('darkness');

    // Custom fallback by targetSteps + non-cave levels stay full darkness
    expect(resolveCaveDarknessMode('underground', { ...UNDERGROUND_PRESETS.normal, targetSteps: 5 })).toBe('revealed');
    expect(resolveCaveDarknessMode('deep_cave', { ...DEEP_CAVE_PRESETS.normal, targetSteps: 14 })).toBe('darkness');
    expect(resolveCaveDarknessMode('shipwreck', UNDERGROUND_PRESETS.easy)).toBe('darkness');
  });

  it('keeps only cave architecture (rocks, chasms, exits) in Fog-of-War while hiding creatures and items', () => {
    // Structural elements stay visible in Fog-of-War
    expect(isFogPersistentCaveStructure({ id: 'rock_1', isGatekeeper: true, gateType: 'rock' }, true)).toBe(true);
    expect(isFogPersistentCaveStructure({ id: 'extra_rock_1', isExtraRock: true }, true)).toBe(true);
    expect(isFogPersistentCaveStructure({ id: 'chasm_1', isGatekeeper: true, gateType: 'chasm' }, true)).toBe(true);
    expect(isFogPersistentCaveStructure({ id: 'deep_cave_exit', isExit: true, isGoal: true }, true)).toBe(true);

    // Creatures, traders, guardians, containers, ore veins, and loose/treasure items vanish in Fog-of-War
    expect(isFogPersistentCaveStructure({ id: 'troll_1', zone: 2, requires: ['gem'], reward: 'bone' }, true)).toBe(false);
    expect(isFogPersistentCaveStructure({ id: 'mole_1', zone: 2, requires: ['mushroom'], reward: 'gold_nugget' }, true)).toBe(false);
    expect(isFogPersistentCaveStructure({ id: 'vault_guardian', isGatekeeper: true, gateType: 'guardian' }, true)).toBe(false);
    expect(isFogPersistentCaveStructure({ id: 'crate_1', containerType: 'crate', isPreset: 'rope' }, true)).toBe(false);
    expect(isFogPersistentCaveStructure({ id: 'mound_1', containerType: 'mound', isPreset: 'bone' }, true)).toBe(false);
    expect(isFogPersistentCaveStructure({ id: 'ore_vein_1', containerType: 'ore_vein', requires: ['pickaxe'] }, true)).toBe(false);
    expect(isFogPersistentCaveStructure({ id: 'vault_treasure', isGoal: true, isPreset: 'treasure' }, true)).toBe(false);
  });

  it('uses inset chamfered sight hulls for rocks so front boulder faces are lit without rectangular halos', () => {
    const extraRock = { id: 'extra_boulder', x: 50, y: 40, zone: 1, isExtraRock: true };
    const segs = getObstacleSegments([extraRock], null, [1], [], 2.5);
    const rockSightSegs = segs.filter(s => s.rockId === 'extra_boulder' && s.blocksSight !== false);

    // 8 chamfered-octagon edges instead of 4 outer-box edges
    expect(rockSightSegs.length).toBe(8);
    const outerTop = (40 - 1.5) * 2.5;
    const outerBot = (40 + 1.5) * 2.5;
    const minSightY = Math.min(...rockSightSegs.flatMap(s => [s.a.y, s.b.y]));
    const maxSightY = Math.max(...rockSightSegs.flatMap(s => [s.a.y, s.b.y]));
    expect(minSightY).toBeGreaterThan(outerTop);
    expect(maxSightY).toBeLessThan(outerBot);

    // Front lip of the boulder (just inside outerTop) is illuminated, while center behind it is shadowed
    const poly = getVisibilityPolygon({ x: 50, y: 30 }, segs, 45, 2.5);
    expect(isPointInVisibilityPolygon({ x: 50, y: outerTop + 0.5 }, poly)).toBe(true);
    expect(isPointInVisibilityPolygon({ x: 50, y: outerBot + 5 }, poly)).toBe(false);
  });

  it('escapes tight cave corridor pockets via reduced-clearance fallback and nudges wall-lip clicks without crossing rock barriers', () => {
    // Narrow 4.8-unit L-bend neck (x=47.6..52.4) forces A* (blocked line-of-sight by pillar).
    // Primary radius=3.0 cannot pass a 4.8u neck (< 2*3.0), while tight fallback (1.65) navigates cleanly.
    const leftWall = [
      { x: 0, y: 0 },
      { x: 15, y: 0 },
      { x: 15, y: 120 },
      { x: 0, y: 120 }
    ];
    const centerPillar = [
      { x: 15, y: 30 },
      { x: 47.6, y: 30 },
      { x: 47.6, y: 55 },
      { x: 15, y: 55 }
    ];
    const rightWall = [
      { x: 52.4, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 120 },
      { x: 52.4, y: 120 }
    ];
    const geometry = {
      worldWidth: 100,
      worldHeight: 120,
      wallPolylines: [
        { points: leftWall, closed: true },
        { points: centerPillar, closed: true, isPillar: true },
        { points: rightWall, closed: true }
      ],
      obstaclePolygons: [leftWall, centerPillar, rightWall]
    };
    const rockBarrier = {
      id: 'rock_gate',
      isGatekeeper: true,
      gateType: 'rock',
      isSegmentedRock: true,
      orientation: 'horizontal',
      segmentCount: 3,
      brokenSegments: [],
      x: 34,
      y: 95,
      zone: 1,
      collarBounds: { orientation: 'horizontal', xLeft: 15, xRight: 52.4, yTop: 93, yBottom: 97 }
    };
    const segs = getProceduralObstacleSegments([rockBarrier], geometry, []);

    const primaryBlocked = findGlobalPath(
      { x: 25, y: 20 },
      { x: 50, y: 70 },
      segs,
      { width: 100, height: 120 },
      geometry.obstaclePolygons,
      2.5,
      { radius: DEEP_CAVE_HERO_RADIUS, cornerClearance: 1.5 }
    );
    expect(primaryBlocked).toEqual([]);

    const tightPath = computeNavigationPath({
      lastPos: { x: 25, y: 20, zone: 1 },
      targetX: 50,
      targetY: 70,
      targetZone: 1,
      isCaveType: true,
      useIsotropic: true,
      worldWidth: 100,
      worldHeight: 120,
      yScale: 1,
      obstacleSegments: segs,
      obstaclePolygons: geometry.obstaclePolygons
    });
    expect(tightPath.length).toBeGreaterThan(0);
    expect(tightPath[tightPath.length - 1].y).toBeCloseTo(70, 1);

    // Slight finger tap 2.4u inside right wall polygon nudges safely back into corridor (x <= 52.4)
    const wallLipNudge = computeNavigationPath({
      lastPos: { x: 50, y: 70, zone: 1 },
      targetX: 54.8,
      targetY: 72,
      targetZone: 1,
      isCaveType: true,
      useIsotropic: true,
      worldWidth: 100,
      worldHeight: 120,
      yScale: 1,
      obstacleSegments: segs,
      obstaclePolygons: geometry.obstaclePolygons
    });
    expect(wallLipNudge.length).toBeGreaterThan(0);
    expect(wallLipNudge[wallLipNudge.length - 1].x).toBeLessThanOrEqual(52.4);

    // Tapping a wall lip across the undefeated rock barrier must STILL be rejected
    const acrossBarrierBlocked = computeNavigationPath({
      lastPos: { x: 50, y: 70, zone: 1 },
      targetX: 54.0,
      targetY: 108,
      targetZone: 1,
      isCaveType: true,
      useIsotropic: true,
      worldWidth: 100,
      worldHeight: 120,
      yScale: 1,
      obstacleSegments: segs,
      obstaclePolygons: geometry.obstaclePolygons
    });
    expect(acrossBarrierBlocked).toEqual([]);
  });

  it('clamps multi-waypoint cave paths to torch step budget while preserving earlier corner waypoints', () => {
    const startPos = { x: 20, y: 20 };
    const wps = [
      { x: 40, y: 20, depth: 3, zone: 1 }, // +20u
      { x: 40, y: 80, depth: 3, zone: 1 }  // +60u
    ];
    const clamped = clampCaveWaypointsToLightRadius(startPos, wps, 45, 1);
    expect(clamped.clamped).toBe(true);
    expect(clamped.waypoints).toHaveLength(2);
    expect(clamped.waypoints[0]).toEqual({ x: 40, y: 20, depth: 3, zone: 1 });
    expect(clamped.waypoints[1].x).toBe(40);
    expect(clamped.waypoints[1].y).toBeCloseTo(45, 5); // 20 + 25 = 45

    // Scaled y-axis (underground yScale=2.5) measures scaled visibility distance accurately
    const scaled = clampCaveWaypointsToLightRadius(startPos, [{ x: 20, y: 40, depth: 3, zone: 1 }], 25, 2.5);
    expect(scaled.clamped).toBe(true);
    expect(scaled.waypoints[0].y).toBeCloseTo(30, 5); // dy=10 -> dy*2.5=25
  });
});
