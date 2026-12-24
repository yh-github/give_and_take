import { describe, it, expect } from 'vitest';
import {
  canAffordCone,
  canStillSatisfy,
  CORE_FLAVORS,
  evaluateCone,
  evaluateConstraint,
  hasValidSolution,
  spendStock
} from '../src/levels/sweet_alien_planet/iceCreamLogic.ts';

describe('iceCreamLogic — pure cone constraint engine', () => {
  it('evaluates exact_slot including symbolic top/bottom and either/or flavors', () => {
    const cone = { scoops: ['vanilla', 'chocolate', 'banana'] };

    expect(evaluateConstraint(cone, { type: 'exact_slot', slot: 'top', flavors: ['banana'] }, 3)).toBe(true);
    expect(evaluateConstraint(cone, { type: 'exact_slot', slot: 'bottom', flavors: ['vanilla'] }, 3)).toBe(true);
    expect(evaluateConstraint(cone, { type: 'exact_slot', slot: 1, flavors: ['strawberry', 'chocolate'] }, 3)).toBe(true);
    expect(evaluateConstraint(cone, { type: 'exact_slot', slot: 'top', flavors: ['strawberry'] }, 3)).toBe(false);
  });

  it('evaluates count_min, count_exact, and forbid_flavor', () => {
    const cone = { scoops: ['chocolate', 'vanilla', 'chocolate'] };

    expect(evaluateConstraint(cone, { type: 'count_min', flavor: 'chocolate', count: 2 })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'count_min', flavor: 'chocolate', count: 3 })).toBe(false);
    expect(evaluateConstraint(cone, { type: 'count_exact', flavor: 'vanilla', count: 1 })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'count_exact', flavor: 'chocolate', count: 1 })).toBe(false);
    expect(evaluateConstraint(cone, { type: 'forbid_flavor', flavor: 'mint' })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'forbid_flavor', flavor: 'vanilla' })).toBe(false);
  });

  it('evaluates toppings, all_different, all_same, adjacent, and above', () => {
    const cone = { scoops: ['vanilla', 'strawberry', 'chocolate'], topping: 'cherry' };

    expect(evaluateConstraint(cone, { type: 'require_topping', topping: 'cherry' })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'forbid_topping', topping: 'sprinkles' })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'forbid_topping', topping: 'cherry' })).toBe(false);
    expect(evaluateConstraint(cone, { type: 'all_different' })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'all_same' })).toBe(false);
    expect(evaluateConstraint(cone, { type: 'adjacent', a: 'strawberry', b: 'chocolate' })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'adjacent', a: 'vanilla', b: 'chocolate' })).toBe(false);
    expect(evaluateConstraint(cone, { type: 'above', top: 'chocolate', bottom: 'vanilla' })).toBe(true);
    expect(evaluateConstraint(cone, { type: 'above', top: 'vanilla', bottom: 'chocolate' })).toBe(false);
    expect(evaluateConstraint({ scoops: ['mint', 'mint', 'mint'] }, { type: 'all_same' })).toBe(true);
  });

  it('supports evaluateCone for both 3-scoop cones and 5-scoop Spirits Alien towers', () => {
    const partial = evaluateCone(
      { scoops: ['strawberry', 'chocolate'] },
      [{ type: 'count_min', flavor: 'strawberry', count: 1 }],
      3
    );
    expect(partial.isComplete).toBe(false);
    expect(partial.ok).toBe(false);
    expect(partial.results).toEqual([true]);

    const tower = {
      scoops: ['vanilla', 'blueberry', 'chocolate', 'chocolate', 'strawberry'],
      topping: 'drizzle'
    };
    const towerConstraints = [
      { type: 'exact_slot', slot: 'top', flavors: ['strawberry'] },
      { type: 'count_exact', flavor: 'chocolate', count: 2 },
      { type: 'above', top: 'blueberry', bottom: 'vanilla' },
      { type: 'forbid_flavor', flavor: 'mint' },
      { type: 'require_topping', topping: 'drizzle' }
    ];
    const towerEval = evaluateCone(tower, towerConstraints, 5);
    expect(towerEval.isComplete).toBe(true);
    expect(towerEval.ok).toBe(true);
    expect(towerEval.results).toEqual([true, true, true, true, true]);
  });

  it('checks stock affordability and deducts stock immutably', () => {
    const stock = {
      flavors: { strawberry: 2, chocolate: 1, vanilla: 1 },
      toppings: { cherry: 1 }
    };
    const cone = { scoops: ['strawberry', 'chocolate', 'strawberry'], topping: 'cherry' };

    expect(canAffordCone(stock, cone)).toBe(true);
    const next = spendStock(stock, cone);
    expect(next.flavors.strawberry).toBe(0);
    expect(next.flavors.chocolate).toBe(0);
    expect(next.toppings.cherry).toBe(0);
    // Original stock unchanged
    expect(stock.flavors.strawberry).toBe(2);
    expect(canAffordCone(next, cone)).toBe(false);
    expect(() => spendStock(next, cone)).toThrow();
  });

  it('predicts satisfiability accurately on partial cones with scarce stock', () => {
    const constraints = [
      { type: 'exact_slot', slot: 'top', flavors: ['strawberry'] },
      { type: 'count_min', flavor: 'chocolate', count: 2 }
    ];

    expect(canStillSatisfy({ scoops: ['chocolate'] }, 3, constraints, CORE_FLAVORS)).toBe(true);
    expect(canStillSatisfy({ scoops: ['vanilla'] }, 3, constraints, CORE_FLAVORS)).toBe(false);

    // Stock says only 1 chocolate left, so impossible to satisfy count_min: 2
    const scarceStock = { flavors: { strawberry: 1, chocolate: 1, vanilla: 2, mint: 2 } };
    expect(
      canStillSatisfy({ scoops: [] }, 3, constraints, CORE_FLAVORS, scarceStock)
    ).toBe(false);

    const enoughStock = { flavors: { strawberry: 1, chocolate: 2, vanilla: 0, mint: 0 } };
    expect(
      canStillSatisfy({ scoops: [] }, 3, constraints, CORE_FLAVORS, enoughStock)
    ).toBe(true);
  });

  it('evaluates not_adjacent and validates non-contradictory constraint sets via hasValidSolution', () => {
    const apartRule = { type: 'not_adjacent', a: 'strawberry', b: 'chocolate' };
    // It asks for neither flavor.
    expect(evaluateConstraint({ scoops: ['mint', 'mint', 'mint'] }, apartRule)).toBe(true);
    expect(evaluateConstraint({ scoops: ['strawberry', 'mint', 'mint'] }, apartRule)).toBe(true);
    expect(evaluateConstraint({ scoops: ['strawberry', 'vanilla', 'chocolate'] }, apartRule)).toBe(true);
    expect(evaluateConstraint({ scoops: ['strawberry', 'chocolate', 'vanilla'] }, apartRule)).toBe(false);
    expect(evaluateConstraint({ scoops: ['vanilla', 'vanilla', 'chocolate'] }, apartRule)).toBe(true);

    // Pruning on partial cone
    expect(
      canStillSatisfy({ scoops: ['strawberry', 'chocolate'] }, 3, [apartRule], CORE_FLAVORS)
    ).toBe(false);

    // Contradictory vs valid customer constraint sets
    expect(
      hasValidSolution([
        { type: 'count_min', flavor: 'chocolate', count: 2 },
        { type: 'all_different' }
      ], 3, CORE_FLAVORS)
    ).toBe(false);
    expect(
      hasValidSolution([
        { type: 'exact_slot', slot: 1, flavors: ['vanilla'] },
        { type: 'not_adjacent', a: 'strawberry', b: 'chocolate' }
      ], 3, CORE_FLAVORS)
    ).toBe(true);
  });
});
