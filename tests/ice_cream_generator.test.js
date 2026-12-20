import { describe, it, expect } from 'vitest';
import {
  generateIceCreamPuzzle,
  verifyIceCreamPuzzle
} from '../src/levels/sweet_alien_planet/iceCreamGenerator.ts';
import { hasValidSolution, spendStock } from '../src/levels/sweet_alien_planet/iceCreamLogic.ts';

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

  it('never generates a no-brainer forbid_flavor rule for a locked or zero-stock flavor', () => {
    for (const diff of DIFFICULTIES) {
      for (let i = 0; i < 10; i++) {
        const seed = `no-brainer-${diff}-${i}`;
        const puzzle = generateIceCreamPuzzle(diff, seed);
        let stock = {
          flavors: { ...puzzle.initialStock.flavors },
          toppings: { ...(puzzle.initialStock.toppings ?? {}) }
        };
        const locked = new Set(puzzle.initialLockedFlavors);

        for (const cid of puzzle.solutionOrder) {
          const c = puzzle.customers.find((x) => x.id === cid);
          for (const rule of c.constraints) {
            if (rule.type === 'forbid_flavor') {
              expect(locked.has(rule.flavor), `${seed} ${cid} locked ${rule.flavor}`).toBe(false);
              expect(
                stock.flavors[rule.flavor] ?? 0,
                `${seed} ${cid} zero stock ${rule.flavor}`
              ).toBeGreaterThan(0);
            }
          }
          stock = spendStock(stock, c.sampleSolution);
          const nextFlavors = { ...stock.flavors };
          const nextToppings = { ...(stock.toppings ?? {}) };
          for (const f of c.unlockFlavors) locked.delete(f);
          for (const [f, cnt] of Object.entries(c.grantFlavors)) {
            nextFlavors[f] = (nextFlavors[f] ?? 0) + (cnt ?? 0);
          }
          for (const [t, cnt] of Object.entries(c.grantToppings)) {
            nextToppings[t] = (nextToppings[t] ?? 0) + (cnt ?? 0);
          }
          stock = { flavors: nextFlavors, toppings: nextToppings };
        }
      }
    }
  });
});
