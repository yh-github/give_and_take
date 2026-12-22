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
import { resolveNinjaGardenSettings } from '../src/levels/ninja_garden/presets.ts';

describe('colorblind-friendly look-alike stones', () => {
  it('gives every look-alike a distinct shimmer style and tint, and registers them as portal stones', () => {
    const sigs = STONE_LOOKALIKE_FAMILY.map(id => STONE_LIGHT_SIGNATURES[id]);
    expect(new Set(sigs.map(s => s.shimmer)).size).toBe(STONE_LOOKALIKE_FAMILY.length);
    expect(new Set(sigs.map(s => s.tint)).size).toBe(STONE_LOOKALIKE_FAMILY.length);
    for (const id of STONE_LOOKALIKE_FAMILY) expect(PORTAL_STONE_IDS).toContain(id);
  });

  // Which stones each preset's portal gets is checked on the puzzles of constructive_generation.test.js.
  it('maps the steps setting to the presets that decide about look-alikes', () => {
    expect([3, 5, 7].map(steps => resolveNinjaGardenSettings(steps, null).presetId)).toEqual(['easy', 'normal', 'hard']);
  });
});
