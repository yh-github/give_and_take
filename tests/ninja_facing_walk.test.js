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
