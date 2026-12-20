import { describe, it, expect } from 'vitest';
import {
  generateIceCreamPuzzle,
  verifyIceCreamPuzzle
} from '../src/levels/sweet_alien_planet/iceCreamGenerator.ts';
import { hasValidSolution } from '../src/levels/sweet_alien_planet/iceCreamLogic.ts';

const DIFFICULTIES = ['easy', 'normal', 'hard', 'expert'];

describe('iceCreamGenerator — deterministic stress test', () => {
  it('produces identical puzzles for the same seed and difficulty', () => {
    const a = generateIceCreamPuzzle('hard', 'stress-42');
    const b = generateIceCreamPuzzle('hard', 'stress-42');
    expect(a).toEqual(b);
  });

  it('generates 100% solvable, non-contradictory puzzles ending with 5-Scoop Spirits Alien finale across 40 seeds', () => {
    for (const diff of DIFFICULTIES) {
      for (let i = 0; i < 10; i++) {
        const seed = `${diff}-seed-${i}`;
        const puzzle = generateIceCreamPuzzle(diff, seed);

        // Finale must be the 5-scoop Spirits Alien tower
        const finale = puzzle.customers[puzzle.customers.length - 1];
        expect(finale.id).toBe('spirits_alien');
        expect(finale.targetSlots).toBe(5);
        expect(finale.isFinale).toBe(true);

        // Ice Cream Girl is the server, never a customer
        expect(puzzle.customers.some((c) => c.id === 'ice_cream_girl')).toBe(false);

        // Every customer must be individually non-contradictory
        for (const c of puzzle.customers) {
          expect(
            hasValidSolution(c.constraints, c.targetSlots, puzzle.flavors),
            `${seed} customer ${c.id}`
          ).toBe(true);
        }

        // Full reward/unlock chain replay must succeed
        const check = verifyIceCreamPuzzle(puzzle);
        expect(check, `${seed}: ${check.error ?? ''}`).toEqual({ valid: true });
      }
    }
  });

  it('enforces tight zero-surplus stock on hard/expert difficulties', () => {
    const hard = generateIceCreamPuzzle('hard', 'tight-check-1');
    const expert = generateIceCreamPuzzle('expert', 'tight-check-2');
    expect(hard.diagnostics.tightFlavorCount).toBeGreaterThan(0);
    expect(expert.diagnostics.tightFlavorCount).toBeGreaterThan(0);
  });
});
