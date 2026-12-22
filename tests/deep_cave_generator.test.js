import { describe, it, expect } from 'vitest';
import deepCave from '../src/levels/deep_cave/definition.ts';
import { generateDeepCavePuzzle } from '../src/levels/deep_cave/generator.js';
import { DEEP_CAVE_PRESETS } from '../src/levels/deep_cave/presets.js';
import { DEEP_CAVE_GENERATOR_VERSION } from '../src/constants.js';

// Hard and Expert caves are slower to generate: deep_cave_generator.full.test.js.
describe('Deep Cave generator', () => {
  it('generates deterministically from the same seed and differs across seeds', () => {
    const p1 = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.easy, null, 'det-seed-101');
    const p2 = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.easy, null, 'det-seed-101');
    const p3 = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.easy, null, 'det-seed-202');

    expect(p1.generatorVersion).toBe(DEEP_CAVE_GENERATOR_VERSION);
    expect(p1.startItems).toEqual(p2.startItems);
    expect(p1.puzzleEntities).toEqual(p2.puzzleEntities);
    expect(p1.geometry.wallPolylines).toEqual(p2.geometry.wallPolylines);

    const changed =
      JSON.stringify(p1.startItems) !== JSON.stringify(p3.startItems) ||
      JSON.stringify(p1.solution) !== JSON.stringify(p3.solution) ||
      JSON.stringify(p1.geometry.wallPolylines) !== JSON.stringify(p3.geometry.wallPolylines);
    expect(changed).toBe(true);
  });

  it('supports custom numeric overrides via standard generateLevelPuzzle signature', () => {
    const p = deepCave.generatePuzzle(deepCave, 6, 1, 'custom-sig-seed');
    expect(p.steps).toBeGreaterThanOrEqual(6);
    expect(p.steps).toBeLessThanOrEqual(7);
    expect(p.geometry.worldWidth).toBe(100);
    expect(p.geometry.worldHeight).toBeGreaterThanOrEqual(192);
  });

  it('generates kept cave landmarks, safely spaced braziers, and keeps bats reserved (snails instead)', () => {
    const p = generateDeepCavePuzzle(deepCave, DEEP_CAVE_PRESETS.normal, null, 'landmarks-check-1');
    expect(Array.isArray(p.geometry.landmarks)).toBe(true);
    expect(p.geometry.landmarks.length).toBeGreaterThanOrEqual(2);
    expect(p.geometry.landmarks.some(l => l.kind === 'vault_sanctum')).toBe(true);
    for (const lm of p.geometry.landmarks) {
      expect(['mushroom_grove', 'ruined_arch', 'vault_sanctum', 'broken_urn', 'ruin_debris']).toContain(lm.kind);
    }

    expect(p.puzzleEntities.some(e => e.id?.startsWith('bat_'))).toBe(false);

    expect(Array.isArray(p.geometry.braziers)).toBe(true);
    expect(p.geometry.braziers.length).toBeGreaterThanOrEqual(2);
    for (const brazier of p.geometry.braziers) {
      expect(brazier.zone).toBeGreaterThanOrEqual(1);
      for (const ent of p.puzzleEntities) {
        expect(Math.hypot(ent.x - brazier.x, ent.y - brazier.y)).toBeGreaterThanOrEqual(8.5);
      }
    }
  });
});
