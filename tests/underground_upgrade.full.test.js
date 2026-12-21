import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { UNDERGROUND_PRESETS } from '../src/levels/cave_shared/presets.js';
import { UNDERGROUND_SURFACE_ITEMS } from '../src/levels/cave_shared/data.js';
import { generateUndergroundPuzzle } from '../src/levels/underground/generator.js';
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

describe('Underground Cave Phase 2 Overhaul Suite', () => {
  it('generates distinct pure-pickaxe upper-mine puzzles (0 chasms, 0 trolls, 0 braziers, multi-phase Giant Vault Boulder, Ore Veins, ⛏️ x2 Master Miners)', () => {
    const level = LEVEL_REGISTRY.underground;
    const easy = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.easy, null, 'ug-preset-1');
    const normal = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.normal, null, 'ug-preset-1');
    const hard = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.hard, null, 'ug-preset-1');
    const expert = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.expert, null, 'ug-preset-1');

    // Preset digger defaults: Easy 0, Normal 0, Hard 2, Expert 3, and no forced deep_cave jump
    expect(level.mechanics.nextLevelId).toBeUndefined();
    expect(UNDERGROUND_PRESETS.easy.numDiggers).toBe(0);
    expect(UNDERGROUND_PRESETS.normal.numDiggers).toBe(0);
    expect(UNDERGROUND_PRESETS.hard.numDiggers).toBe(2);
    expect(UNDERGROUND_PRESETS.expert.numDiggers).toBe(3);
    expect(easy.puzzleEntities.some(e => e.type === 'mole' || String(e.id).startsWith('mole_'))).toBe(false);
    expect(normal.puzzleEntities.some(e => e.type === 'mole' || String(e.id).startsWith('mole_'))).toBe(false);

    // Distinct upper-mine landmarks & braziers check
    expect(UNDERGROUND_BRAZIERS).toEqual([]);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'mushroom_grove')).toBe(false);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'ruined_arch')).toBe(false);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'mine_timbers')).toBe(true);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'abyss_exit_sanctum')).toBe(true);

    for (const [name, preset, p, expectedVaultRows] of [
      ['easy', UNDERGROUND_PRESETS.easy, easy, 1],
      ['normal', UNDERGROUND_PRESETS.normal, normal, 2],
      ['hard', UNDERGROUND_PRESETS.hard, hard, 2],
      ['expert', UNDERGROUND_PRESETS.expert, expert, 2]
    ]) {
      expect(p, `preset ${name} should generate a puzzle`).not.toBeNull();
      expect(p.steps, `preset ${name} steps`).toBeGreaterThanOrEqual(preset.targetSteps);
      expect(p.steps, `preset ${name} steps`).toBeLessThanOrEqual(preset.targetSteps + 1);
      expect(p.goalEntityId).toBe('vault_rock');
      expect(p.geometry.braziers).toEqual([]);

      // Pure pickaxe: zero chasms and zero trolls anywhere
      expect(p.puzzleEntities.some(e => e.isGatekeeper && e.gateType === 'chasm')).toBe(false);
      expect(p.puzzleEntities.some(e => e.isGatekeeper && e.gateType === 'guardian')).toBe(false);
      expect(p.puzzleEntities.some(e => String(e.id).startsWith('troll'))).toBe(false);

      // Segmented barricades: 4 individually breakable segments, always requiredAdjacent=2 (2 stacked rows instead of 3-dot hints)
      expect(p.diagnostics.peekableRocks).toBe(0);
      expect(p.diagnostics.peekVerified).toBe(true);
      expect(p.diagnostics.vaultRows).toBe(expectedVaultRows);
      const rockGates = p.puzzleEntities.filter(e => e.isGatekeeper);
      expect(rockGates.length).toBe(expectedVaultRows === 2 ? 11 : 9);
      for (const rg of rockGates) {
        expect(Boolean(rg.peekable)).toBe(false);
        expect(rg.rockSegments?.length).toBe(4);
        expect(rg.requiredAdjacent).toBe(2);
      }

      // Vault barrier uses 1 row on Easy, 2 consecutive rows on Normal+
      const vault = p.puzzleEntities.find(e => e.id === 'vault_rock');
      expect(vault.gateType).toBe('rock');
      expect(vault.requires).toEqual(['pickaxe']);
      expect(vault.requiredAdjacent).toBe(2);
      const outerVault = p.puzzleEntities.find(e => e.id === 'vault_rock_outer');
      if (expectedVaultRows === 2) {
        expect(outerVault).toBeDefined();
        expect(outerVault.requiredAdjacent).toBe(2);
      } else {
        expect(outerVault).toBeUndefined();
      }

      // Surface food/provision starting items only (`apple`, `cheese`, `meat`, `egg`, `bread`, `flower`)
      expect(p.startItems.length).toBe(3);
      expect(p.startItems.every(id => UNDERGROUND_SURFACE_ITEMS.includes(id))).toBe(true);

      // Surface foods are strictly bartered in the Upper Mine (Zones 1-3), never deep in Zones 4-9
      expect(
        p.puzzleEntities.some(
          e =>
            !e.isPreset &&
            (e.zone || 1) > 3 &&
            e.requires?.some(r => UNDERGROUND_SURFACE_ITEMS.includes(r))
        )
      ).toBe(false);

      // Crystal Ball (`🔮`) is excluded from underground upper-mine barter & embedded rock ore pools
      expect(p.startItems).not.toContain('crystal');
      expect(
        p.puzzleEntities.some(
          e =>
            e.reward === 'crystal' ||
            e.requires?.includes('crystal') ||
            e.rockSegments?.some(s => s.reward === 'crystal')
        )
      ).toBe(false);

      // Grounded non-mushroom freebies in crates/mounds only, with many mostly-empty crates
      const bareNonMushPresets = p.puzzleEntities.filter(
        e => e.isPreset && !e.isExit && e.reward !== 'mushroom' && !e.containerType
      );
      expect(bareNonMushPresets).toEqual([]);

      const crates = p.puzzleEntities.filter(e => e.containerType === 'crate');
      const emptyCrates = crates.filter(e => !e.reward);
      const filledCrates = crates.filter(e => Boolean(e.reward));
      expect(crates.length, `preset ${name} should spawn many crates`).toBeGreaterThanOrEqual(6);
      expect(emptyCrates.length, `preset ${name} most crates should be empty`).toBeGreaterThan(filledCrates.length);

      // Starting area (Zone 1) always provides 3 total pickaxes across crates so player can peek both wings and commit
      const z1PickCrates = crates.filter(e => e.zone === 1 && e.reward === 'pickaxe');
      const z1PickCount = z1PickCrates.reduce((sum, c) => sum + (c.rewardCount || 1), 0);
      expect(z1PickCount, `preset ${name} Zone 1 should grant 3 pickaxes`).toBe(3);

      // Zone 9 ends with deep_cave_exit instead of dead-end treasure, and Zone 8 has no vestibule clutter
      const exitEnt = p.puzzleEntities.find(e => e.id === 'deep_cave_exit');
      expect(exitEnt).toBeDefined();
      expect(exitEnt.isExit).toBe(true);
      expect(exitEnt.zone).toBe(9);
      expect(p.puzzleEntities.some(e => e.isTreasure && e.zone === 9)).toBe(false);
      expect(p.puzzleEntities.filter(e => e.zone === 8 && !e.isGatekeeper)).toEqual([]);
    }

    // Normal, Hard, Expert: both wings, embedded rock gems/nuggets, ⛏️ x2+ Master Miners, stacked mushroom requirement
    for (const p of [normal, hard, expert]) {
      expect(p.diagnostics.visitsBothWings).toBe(true);
      expect(p.puzzleEntities.some(e => e.rockSegments?.some(s => Boolean(s.reward)))).toBe(true);
      expect(p.puzzleEntities.some(e => e.reward === 'pickaxe' && (e.rewardCount || 1) >= 2)).toBe(true);
      expect(p.difficulty.multiReqGateCount).toBeGreaterThanOrEqual(1);
      expect(p.puzzleEntities.filter(e => e.isPreset === 'mushroom').length).toBeGreaterThanOrEqual(3);
      expect(
        p.puzzleEntities.some(
          e => (e.requires || []).filter(r => r === 'mushroom').length >= 2
        )
      ).toBe(true);
    }

    // Different seeds vary landmark decoration placements
    const normalAlt = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.normal, null, 'ug-preset-alt');
    expect(JSON.stringify(normal.geometry.landmarks)).not.toBe(JSON.stringify(normalAlt.geometry.landmarks));

    expect(hard.difficulty.score).toBeGreaterThan(easy.difficulty.score);
    expect(expert.steps).toBeGreaterThan(normal.steps);

    // Zone 1 3-pickaxe crate positions/splits vary across the preset puzzles
    const z1Layouts = new Set(
      [easy, normal, hard, expert].map(p => {
        const z1Crates = p.puzzleEntities.filter(e => e.zone === 1 && e.containerType === 'crate' && e.reward === 'pickaxe');
        expect(z1Crates.reduce((sum, c) => sum + (c.rewardCount || 1), 0)).toBe(3);
        return z1Crates.map(c => `${c.x},${c.y}:${c.rewardCount || 1}`).sort().join('|');
      })
    );
    expect(z1Layouts.size).toBeGreaterThanOrEqual(2);
  }, 20000);

  it('varies loop-wins vs shortcut-wins side passage modes across seeds', () => {
    const level = LEVEL_REGISTRY.underground;
    const modes = new Set();
    for (let i = 0; i < 8; i++) {
      const p = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.hard, null, `ug-route-${i}`);
      expect(p).not.toBeNull();
      modes.add(p.diagnostics.routeMode);
      if (modes.has('loop_wins') && modes.has('shortcut_wins')) break;
    }
    expect(modes.has('loop_wins')).toBe(true);
    expect(modes.has('shortcut_wins')).toBe(true);
  }, 25000);

  it('keeps surface food barter in Zones 1-3 while allowing explorer food crates and organic starter stacks', () => {
    const level = LEVEL_REGISTRY.underground;
    const uniqueCounts = new Set();
    let sawFoodCrate = false;

    for (let i = 0; i < 7; i++) {
      const p = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.normal, null, `ug-org-${i}`);
      expect(p).not.toBeNull();
      expect(
        p.puzzleEntities.some(
          e => !e.isPreset && (e.zone || 1) > 3 && e.requires?.some(r => UNDERGROUND_SURFACE_ITEMS.includes(r))
        )
      ).toBe(false);
      uniqueCounts.add(new Set(p.startItems).size);
      if (
        p.puzzleEntities.some(
          e =>
            e.containerType === 'crate' &&
            (e.zone || 1) <= 3 &&
            e.reward &&
            UNDERGROUND_SURFACE_ITEMS.includes(e.reward)
        )
      ) {
        sawFoodCrate = true;
      }
      if (i >= 2 && uniqueCounts.has(3) && (uniqueCounts.has(2) || uniqueCounts.has(1)) && sawFoodCrate) {
        break;
      }
    }

    expect(uniqueCounts.has(3)).toBe(true);
    expect(uniqueCounts.has(2) || uniqueCounts.has(1)).toBe(true);
    expect(sawFoodCrate).toBe(true);
  }, 25000);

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
    // Bottom diggable rocks (bottom_rock_0..4) are ignored by solver, block light so only top row is visible from exit,
    // and reveal subsequent rows when dug
    const easyPuzzle = generateUndergroundPuzzle(LEVEL_REGISTRY.underground, UNDERGROUND_PRESETS.easy, null, 'ug-bottom-rocks');
    expect(easyPuzzle).not.toBeNull();
    const bottomRocks = easyPuzzle.puzzleEntities.filter(e => e.id.startsWith('bottom_rock_'));
    expect(bottomRocks.length).toBe(5);
    expect(bottomRocks.every(r => r.isExtraRock && !r.isGatekeeper && !r.reward)).toBe(true);
    expect(easyPuzzle.solution.some(s => String(s.entityId).startsWith('bottom_rock_'))).toBe(false);

    const bSegs0 = getObstacleSegments(bottomRocks, CAVE_WALL_VERTICES, [9], [], 2.5);
    const bVis0 = computeVisibleEntitiesSet({
      puzzleEntities: bottomRocks,
      playerPos: { x: 68, y: 97.5 },
      obstacleSegments: bSegs0,
      torchRadius: 50,
      yScale: 2.5,
      levelId: 'underground',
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
      levelId: 'underground',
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
      levelId: 'underground',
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
