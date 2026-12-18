import { describe, it, expect } from 'vitest';
import { getNinjaFacingScaleX, computeNinjaWalkCycle, NINJA_STRIDE_UNITS } from '../src/levels/ninja_garden/components.tsx';

describe('ninja bow facing', () => {
  it('flips when the hero is on the left, not when on the right', () => {
    expect(getNinjaFacingScaleX(50, 20)).toBe(-1);
    expect(getNinjaFacingScaleX(50, 80)).toBe(1);
  });
});

describe('ninja walk cycle', () => {
  it('alternates frames with distance and stops when idle', () => {
    expect(computeNinjaWalkCycle(0.1, true).frame).toBe(1);
    expect(computeNinjaWalkCycle(NINJA_STRIDE_UNITS * 1.1, true).frame).toBe(2);
    expect(computeNinjaWalkCycle(NINJA_STRIDE_UNITS * 2.1, true).frame).toBe(1);
    const idle = computeNinjaWalkCycle(50, false);
    expect(idle.bobPct).toBe(0);
    expect(idle.leanDeg).toBe(0);
  });
});

import { STONE_LIGHT_SIGNATURES, STONE_LOOKALIKE_FAMILY, PORTAL_STONE_IDS } from '../src/levels/ninja_garden/data.ts';
import { generateNinjaGardenPuzzle } from '../src/levels/ninja_garden/generator.ts';
import LEVEL_REGISTRY from '../src/levels/index.ts';

describe('colorblind-friendly look-alike stones', () => {
  it('gives every look-alike a distinct shimmer style and tint, and registers them as portal stones', () => {
    const sigs = STONE_LOOKALIKE_FAMILY.map(id => STONE_LIGHT_SIGNATURES[id]);
    expect(new Set(sigs.map(s => s.shimmer)).size).toBe(STONE_LOOKALIKE_FAMILY.length);
    expect(new Set(sigs.map(s => s.tint)).size).toBe(STONE_LOOKALIKE_FAMILY.length);
    for (const id of STONE_LOOKALIKE_FAMILY) expect(PORTAL_STONE_IDS).toContain(id);
  });

  it('includes at least two look-alikes in portals of 3+ sockets', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const puzzle = generateNinjaGardenPuzzle(LEVEL_REGISTRY.ninja_garden, 7, 1, seed);
      const stones = (puzzle.portalSections || []).map(s => s.requiredItem);
      if (stones.length >= 3) {
        expect(stones.filter(id => STONE_LOOKALIKE_FAMILY.includes(id)).length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
