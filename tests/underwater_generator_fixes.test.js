import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { findOpenSeabedSpot, generateUnderwaterPuzzle } from '../src/levels/underwater/generator.ts';

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

describe('Under the Sea sand mound placement', () => {
  it('never stacks a mound on another mound or on a deep trader', () => {
    // Seeds whose crowded seabed used to put both mounds on one spot, or a mound on a crab.
    for (const seed of ['fz-3-0-56', 'fz-3-0-63', 'fz-3-0-66', 'fz-3-0-67', 'fz-3-0-76', 'fz-3-0-81']) {
      const puzzle = generateUnderwaterPuzzle(LEVEL_REGISTRY.underwater, 3, 0, seed);
      const mounds = puzzle.puzzleEntities.filter((e) => e.isPreset === 'sand_mound');
      const traders = puzzle.puzzleEntities.filter((e) => e.zone === 3 && !e.isPreset && !e.isGoal);
      expect(mounds).toHaveLength(2);
      expect(gap(mounds[0], mounds[1]), seed).toBeGreaterThanOrEqual(8);
      for (const m of mounds) {
        for (const t of traders) expect(gap(m, t), `${seed} ${m.id}~${t.id}`).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('falls back to the most open stretch of seabed', () => {
    const traders = [{ x: 18, y: 94 }, { x: 28, y: 96 }, { x: 41, y: 95 }];
    const first = findOpenSeabedSpot(traders, []);
    const second = findOpenSeabedSpot(traders, [first]);
    for (const spot of [first, second]) {
      expect(spot.x).toBeGreaterThanOrEqual(14);
      expect(spot.x).toBeLessThanOrEqual(50);
      expect(spot.y).toBeGreaterThanOrEqual(90);
      expect(spot.y).toBeLessThanOrEqual(97);
      for (const t of traders) expect(gap(spot, t)).toBeGreaterThan(6);
    }
    expect(gap(first, second)).toBeGreaterThan(8);
  });
});
