// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import CaveVisibility from '../src/levels/underground/CaveVisibility.tsx';
import Hero from '../src/components/Hero.tsx';
import { ShipwreckV2Background, ShipwreckV2WaterOverlay } from '../src/levels/shipwreck_v2/components.tsx';
import { generateShipwreckV2Puzzle } from '../src/levels/shipwreck_v2/generator.ts';
import {
  AIR_POCKET_POLYGON_V2,
  AIR_POCKET_Y_V2,
  SHIPWRECK_V2_AIR_BOUNCE_POS,
  SHIPWRECK_V2_HULL_POLYGON,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  getShipwreckV2ObstacleSegments,
  isInShipwreckV2AirPocket,
  isInsideShipwreckV2Hull
} from '../src/levels/shipwreck_v2/geometry.ts';
import { MAGICAL_WITCH_RELIC_IDS } from '../src/levels/shipwreck_v2/data.ts';
import { findGlobalPath } from '../src/logic/pathfinding.ts';
import { isValidEntityTrade, validateEntitySpacing } from '../src/logic/rules.ts';
import { DEEP_CAVE_HERO_RADIUS } from '../src/constants.ts';

afterEach(() => {
  cleanup();
});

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
      expect(Math.hypot(witch.x - startPt.x, witch.y - startPt.y)).toBeLessThanOrEqual(32);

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
    }
  });

  it('requires visibly magical Sea Relics from flooded holds for Sea Witch and keeps Final Chest in Air Pocket', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const easy = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-scale');
    const hard = generateShipwreckV2Puzzle(sw2, 8, 3, 'sw2-scale');

    expect(easy.goalEntityId).toBe('captains_chest');
    expect(hard.goalEntityId).toBe('captains_chest');

    const easyWitch = easy.puzzleEntities.find((e) => e.id === 'sea_witch');
    const hardWitch = hard.puzzleEntities.find((e) => e.id === 'sea_witch');
    expect(easyWitch.requires.length).toBe(2);
    expect(hardWitch.requires.length).toBe(3);

    for (const req of [...easyWitch.requires, ...hardWitch.requires]) {
      expect(MAGICAL_WITCH_RELIC_IDS).toContain(req);
    }

    const witchIdx = hard.solution.findIndex((s) => s.entityId === 'sea_witch');
    const chestIdx = hard.solution.findIndex((s) => s.entityId === 'captains_chest');
    expect(witchIdx).toBeGreaterThan(-1);
    expect(chestIdx).toBeGreaterThan(witchIdx);

    for (const ent of hard.puzzleEntities) {
      expect(isValidEntityTrade(ent)).toBe(true);
    }

    // Sea Witch relics must spawn deep inside the ship, not right by the stern entrance
    const witchRelicProviders = hard.puzzleEntities.filter(
      (e) => !e.isInfinite && MAGICAL_WITCH_RELIC_IDS.includes(e.reward)
    );
    expect(witchRelicProviders.length).toBeGreaterThanOrEqual(2);
    for (const provider of witchRelicProviders) {
      expect(Math.hypot(provider.x - hard.geometry.campPos.x, provider.y - hard.geometry.campPos.y)).toBeGreaterThan(75);
    }
    expect(isInsideShipwreckV2Hull(SHIPWRECK_V2_AIR_BOUNCE_POS.x, SHIPWRECK_V2_AIR_BOUNCE_POS.y)).toBe(true);
    expect(isInShipwreckV2AirPocket(SHIPWRECK_V2_AIR_BOUNCE_POS.x, SHIPWRECK_V2_AIR_BOUNCE_POS.y)).toBe(false);
  });

  it('renders vertical hull PNG backdrop, no Hero glow without lanternfish, and clearer ocean exterior', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const puzzle = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-ui-fast');
    const hullPolyStr = SHIPWRECK_V2_HULL_POLYGON.map((p) => `${p.x},${p.y}`).join(' ');
    const airPolyStr = AIR_POCKET_POLYGON_V2.map((p) => `${p.x},${p.y}`).join(' ');

    render(
      <>
        <ShipwreckV2Background geometry={puzzle.geometry} isTransformed={true} />
        <ShipwreckV2WaterOverlay isTransformed={true} />
        <CaveVisibility
          heroPos={puzzle.geometry.campPos}
          polygon={[{ x: 90, y: 350 }, { x: 110, y: 350 }, { x: 110, y: 380 }]}
          worldWidth={SW2_WORLD_WIDTH}
          worldHeight={SW2_WORLD_HEIGHT}
          yScale={1}
          gameTime={0}
          lighting={{ radius: 0, darknessColor: '#020817', darknessOpacity: 0.74, ambientOpacity: 0 }}
          hullDarknessPolygon={hullPolyStr}
          alwaysLitPolygons={[{ points: airPolyStr, fill: 'black' }]}
        />
        <Hero
          playerVisualX={50}
          playerVisualY={80}
          playerRotation={0}
          playerScale=""
          playerFilter=""
          playerZ={160}
          playerTransition=""
          isTransformed={true}
          isSubmerged={true}
          isDrowning={false}
          heroFace="🧜‍♂️"
          level={sw2}
          isAnimatingLoot={false}
          lanternfishLightCount={0}
        />
      </>
    );

    const bg = screen.getByTestId('shipwreck-v2-background');
    expect(bg.querySelector('image[href="./sprites/shipwreck_v2_hull.png"]')).not.toBeNull();
    expect(screen.getByTestId('shipwreck-v2-water-overlay')).toBeDefined();
    expect(screen.getByTestId('air-pocket-meniscus')).toBeDefined();
    expect(AIR_POCKET_Y_V2).toBe(171);

    const darknessSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(darknessSvg.getAttribute('viewBox')).toBe(`0 0 ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT}`);
    expect(screen.queryByTestId('hero-lantern-glow')).toBeNull();
    expect(darknessSvg.querySelector('polygon[fill="url(#torchMaskGrad)"]')).toBeNull();
    expect(darknessSvg.querySelector('mask#caveMask rect[fill="#242424"]')).not.toBeNull();
  });
});
