import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import riverCrossing from '../src/levels/home_village/definition.ts';
import waterfallCove from '../src/levels/waterfall_cove/definition.ts';
import underground from '../src/levels/underground/definition.ts';
import underwater from '../src/levels/underwater/definition.ts';
import deepCave from '../src/levels/deep_cave/definition.ts';
import shipwreck from '../src/levels/shipwreck/definition.ts';
import shipwreckV2 from '../src/levels/shipwreck_v2/definition.ts';
import ninjaGarden from '../src/levels/ninja_garden/definition.ts';
import sweetAlienPlanet from '../src/levels/sweet_alien_planet/definition.ts';
import {
  getDefaultSettingsForLevel,
  getSavedSettingsForLevel,
  saveSettingsForLevel
} from '../src/logic/levelSettings.ts';

describe('Levels Registry & Schema Regression Suite', () => {
  const registeredLevels = [riverCrossing, waterfallCove, underground, underwater, deepCave, shipwreck, shipwreckV2, ninjaGarden, sweetAlienPlanet];

  it('contains all registered levels in LEVEL_REGISTRY', () => {
    expect(Object.keys(LEVEL_REGISTRY)).toEqual(['home_village', 'home_island', 'river_ride', 'waterfall_cove', 'underground', 'underwater', 'deep_cave', 'shipwreck', 'shipwreck_v2', 'ninja_garden', 'sweet_alien_planet']);
  });

  registeredLevels.forEach(level => {
    describe(`Level: ${level.id} (${level.name})`, () => {
      it('has valid top-level metadata and campPos', () => {
        expect(level.id).toBeTypeOf('string');
        expect(level.name).toBeTypeOf('string');
        expect(level.campPos).toBeDefined();
        expect(level.campPos.x).toBeGreaterThanOrEqual(0);
        expect(level.campPos.y).toBeGreaterThanOrEqual(0);
        if (!level.mechanics?.useIsotropicCoords) {
          expect(level.campPos.x).toBeLessThanOrEqual(100);
          expect(level.campPos.y).toBeLessThanOrEqual(100);
        }
      });

      it('has valid mapNodes with coordinates and zones', () => {
        expect(Array.isArray(level.mapNodes)).toBe(true);
        if (level.id === 'deep_cave' || level.id === 'shipwreck_v2') {
          expect(typeof level.generatePuzzle).toBe('function');
          return;
        }
        expect(level.mapNodes.length).toBeGreaterThan(0);

        level.mapNodes.forEach(node => {
          expect(node.x).toBeGreaterThanOrEqual(0);
          expect(node.x).toBeLessThanOrEqual(100);
          expect(node.y).toBeGreaterThanOrEqual(0);
          expect(node.y).toBeLessThanOrEqual(100);
          expect(node.zone).toBeTypeOf('number');
          expect(node.zone).toBeGreaterThanOrEqual(1);
        });
      });

      it('has valid items with unique IDs, names, and emojis', () => {
        expect(Array.isArray(level.items)).toBe(true);
        expect(level.items.length).toBeGreaterThan(0);

        const itemIds = new Set();
        level.items.forEach(item => {
          expect(item.id).toBeTypeOf('string');
          expect(item.name).toBeTypeOf('string');
          expect(item.emoji).toBeTypeOf('string');
          expect(itemIds.has(item.id)).toBe(false);
          itemIds.add(item.id);
        });
      });

      it('has valid entities definitions', () => {
        expect(Array.isArray(level.entities)).toBe(true);
        expect(level.entities.length).toBeGreaterThan(0);

        level.entities.forEach(ent => {
          expect(ent.id).toBeTypeOf('string');
          expect(ent.name).toBeTypeOf('string');
          expect(ent.emoji).toBeTypeOf('string');
        });
      });

      it('has valid mechanics flags', () => {
        expect(level.mechanics).toBeDefined();
        const screens = level.mechanics.screens || 1;
        expect(screens).toBeGreaterThanOrEqual(1);
      });
    });
  });

  describe('Underground specific geometry integrity', () => {
    it('has valid CAVE_WALL_VERTICES with left, right, and central pillar walls', async () => {
      const { CAVE_WALL_VERTICES } = await import('../src/levels/underground/geometry.ts');
      expect(CAVE_WALL_VERTICES.leftWall.length).toBeGreaterThan(10);
      expect(CAVE_WALL_VERTICES.rightWall.length).toBeGreaterThan(10);
      expect(CAVE_WALL_VERTICES.centralPillar.length).toBeGreaterThan(10);
    });

    it('has gatekeeper nodes in both left and right corridor channels', () => {
      const gatekeepers = underground.mapNodes.filter(n => n.isGatekeeper);
      expect(gatekeepers.length).toBeGreaterThanOrEqual(2);
      expect(gatekeepers.some(g => g.x < 50)).toBe(true);
      expect(gatekeepers.some(g => g.x >= 50)).toBe(true);
    });
  });

  describe('Underwater specific mechanics integrity', () => {
    it('has 20 maxAir, air mechanic enabled and vertical screens configured', () => {
      expect(underwater.mechanics.hasAir).toBe(true);
      expect(underwater.mechanics.maxAir).toBe(20);
      expect(underwater.mechanics.isVertical).toBe(true);
      expect(underwater.mechanics.hasTransformation).toBe(true);
    });
  });

  describe('Shipwreck specific mechanics integrity', () => {
    it('starts transformed on seabed with 20 maxAir, 2D pan, wall collision, and radial underwater visibility', () => {
      expect(shipwreck.mechanics.hasAir).toBe(true);
      expect(shipwreck.mechanics.maxAir).toBe(20);
      expect(shipwreck.mechanics.hasTransformation).toBe(true);
      expect(shipwreck.mechanics.startsTransformed).toBe(true);
      expect(shipwreck.mechanics.hasWalls).toBe(true);
      expect(shipwreck.mechanics.darknessType).toBe('radial');
      expect(shipwreck.mechanics.isVertical).toBe(true);
      expect(shipwreck.mechanics.screensX).toBeGreaterThan(1);
      expect(shipwreck.mechanics.yScaleOverride).toBe(1);
      expect(typeof shipwreck.getObstacleSegments).toBe('function');
    });
  });

  describe('Ninja Stone Garden specific mechanics integrity', () => {
    it('configures 3/5/6/7 ninja presets, eye adaptation, and puzzle generator', () => {
      expect(ninjaGarden.mechanics.hasNinjas).toBe(true);
      expect(ninjaGarden.mechanics.hasEyeAdaptation).toBe(true);
      expect(ninjaGarden.presets.easy.ninjaCount).toBe(3);
      expect(ninjaGarden.presets.normal.ninjaCount).toBe(5);
      expect(ninjaGarden.presets.hard.ninjaCount).toBe(6);
      expect(ninjaGarden.presets.expert.ninjaCount).toBe(7);
      expect(typeof ninjaGarden.generatePuzzle).toBe('function');
    });
  });

  describe('Per-level default and saved settings', () => {
    it('defaults all registered levels to their Normal preset settings', () => {
      for (const levelId of Object.keys(LEVEL_REGISTRY)) {
        const def = getDefaultSettingsForLevel(levelId);
        expect(def.levelId).toBe(levelId);
        expect(def.steps).toBeGreaterThan(0);
      }
      expect(getDefaultSettingsForLevel('underground').deepCaveSettings?.id).toBe('normal');
      expect(getDefaultSettingsForLevel('deep_cave').deepCaveSettings?.id).toBe('normal');
      expect(getDefaultSettingsForLevel('underwater').steps).toBe(6);
      expect(getDefaultSettingsForLevel('underwater').diggers).toBe(2);
      expect(getDefaultSettingsForLevel('home_village').steps).toBe(10);
      expect(getDefaultSettingsForLevel('home_village').diggers).toBe(1);
      expect(getDefaultSettingsForLevel('waterfall_cove').steps).toBe(5);
      expect(getDefaultSettingsForLevel('waterfall_cove').diggers).toBe(1);
    });

    it('falls back to Normal when localStorage is unavailable and normalizes saved values', () => {
      const saved = getSavedSettingsForLevel('deep_cave');
      expect(saved.steps).toBe(8);
      expect(saved.diggers).toBe(1);
      // saveSettingsForLevel safely returns false in node env without localStorage
      expect(saveSettingsForLevel(saved)).toBe(false);
    });
  });
});
