/**
 * Pure, framework-free cone model & constraint evaluator for Sweet Alien World.
 * Shared by both 3-scoop cones (Mini-Level 1) and the future 5-scoop Spirits Alien tower.
 *
 * Keeps zero React/DOM imports so fast logic tests stay decoupled from UI
 * (matching the `definition.ts` vs `index.ts` split).
 */

export type FlavorId =
  | 'strawberry'
  | 'chocolate'
  | 'vanilla'
  | 'mint'
  | 'blueberry'
  | 'banana';

export type ToppingId =
  | 'cherry'
  | 'sprinkles'
  | 'drizzle'
  | 'cookie_crumb';

export const CORE_FLAVORS: readonly FlavorId[] = [
  'strawberry',
  'chocolate',
  'vanilla',
  'mint'
] as const;

export const ALL_FLAVORS: readonly FlavorId[] = [
  'strawberry',
  'chocolate',
  'vanilla',
  'mint',
  'blueberry',
  'banana'
] as const;

export const ALL_TOPPINGS: readonly ToppingId[] = [
  'cherry',
  'sprinkles',
  'drizzle',
  'cookie_crumb'
] as const;

/**
 * Cone state. `scoops` is ordered bottom → top (`scoops[0]` is bottom,
 * `scoops[scoops.length - 1]` is top).
 */
export interface ConeState {
  scoops: FlavorId[];
  topping?: ToppingId | null;
}

export type FlavorStock = Partial<Record<FlavorId, number>>;
export type ToppingStock = Partial<Record<ToppingId, number>>;

export interface SupplyStock {
  flavors: FlavorStock;
  toppings?: ToppingStock;
}

export type ConeConstraint =
  | {
      type: 'exact_slot';
      /** 0 = bottom, targetSlots - 1 = top, or symbolic 'bottom' | 'top'. */
      slot: number | 'bottom' | 'top';
      /** Allowed flavors in that slot (length 1 = exact, length > 1 = either/or). */
      flavors: readonly FlavorId[];
    }
  | {
      type: 'count_min';
      flavor: FlavorId;
      count: number;
    }
  | {
      type: 'count_exact';
      flavor: FlavorId;
      count: number;
    }
  | {
      type: 'forbid_flavor';
      flavor: FlavorId;
    }
  | {
      type: 'require_topping';
      topping: ToppingId;
    }
  | {
      type: 'forbid_topping';
      topping: ToppingId;
    }
  | {
      type: 'all_different';
    }
  | {
      type: 'all_same';
    }
  | {
      type: 'adjacent';
      a: FlavorId;
      b: FlavorId;
    }
  | {
      /** The two never touch. A cone without one of them, or without both, is fine. */
      type: 'not_adjacent';
      a: FlavorId;
      b: FlavorId;
    }
  | {
      type: 'above';
      /** Must appear strictly above `bottom` (higher index). */
      top: FlavorId;
      bottom: FlavorId;
    };

export interface ConeEvaluationResult {
  ok: boolean;
  isComplete: boolean;
  results: boolean[];
}

function resolveSlotIndex(slot: number | 'bottom' | 'top', targetSlots: number): number {
  if (slot === 'bottom') return 0;
  if (slot === 'top') return targetSlots - 1;
  return slot;
}

function countFlavor(scoops: readonly FlavorId[], flavor: FlavorId): number {
  let n = 0;
  for (let i = 0; i < scoops.length; i++) {
    if (scoops[i] === flavor) n++;
  }
  return n;
}

/**
 * Evaluates a single constraint against a cone.
 * `targetSlots` defaults to `cone.scoops.length` if omitted (use `3` or `5` when checking
 * symbolic `'top'` slots on partial cones).
 */
export function evaluateConstraint(
  cone: ConeState,
  constraint: ConeConstraint,
  targetSlots: number = cone.scoops.length
): boolean {
  const { scoops, topping = null } = cone;

  switch (constraint.type) {
    case 'exact_slot': {
      const idx = resolveSlotIndex(constraint.slot, targetSlots);
      if (idx < 0 || idx >= scoops.length) return false;
      return constraint.flavors.includes(scoops[idx]);
    }
    case 'count_min':
      return countFlavor(scoops, constraint.flavor) >= constraint.count;
    case 'count_exact':
      return countFlavor(scoops, constraint.flavor) === constraint.count;
    case 'forbid_flavor':
      return countFlavor(scoops, constraint.flavor) === 0;
    case 'require_topping':
      return topping === constraint.topping;
    case 'forbid_topping':
      return topping !== constraint.topping;
    case 'all_different':
      return new Set(scoops).size === scoops.length;
    case 'all_same':
      if (scoops.length === 0) return true;
      return scoops.every((f) => f === scoops[0]);
    case 'adjacent': {
      for (let i = 0; i < scoops.length - 1; i++) {
        const cur = scoops[i];
        const next = scoops[i + 1];
        if (
          (cur === constraint.a && next === constraint.b) ||
          (cur === constraint.b && next === constraint.a)
        ) {
          return true;
        }
      }
      return false;
    }
    case 'not_adjacent': {
      for (let i = 0; i < scoops.length - 1; i++) {
        const cur = scoops[i];
        const next = scoops[i + 1];
        if (
          (cur === constraint.a && next === constraint.b) ||
          (cur === constraint.b && next === constraint.a)
        ) {
          return false;
        }
      }
      return true;
    }
    case 'above': {
      for (let bIdx = 0; bIdx < scoops.length; bIdx++) {
        if (scoops[bIdx] !== constraint.bottom) continue;
        for (let tIdx = bIdx + 1; tIdx < scoops.length; tIdx++) {
          if (scoops[tIdx] === constraint.top) return true;
        }
      }
      return false;
    }
  }
}

/**
 * Evaluates all constraints for a cone. `ok` is only true when the cone has the
 * exact required number of scoops (`targetSlots`) AND every constraint passes.
 */
export function evaluateCone(
  cone: ConeState,
  constraints: readonly ConeConstraint[],
  targetSlots: number = 3
): ConeEvaluationResult {
  const isComplete = cone.scoops.length === targetSlots;
  const results = constraints.map((c) => evaluateConstraint(cone, c, targetSlots));
  const ok = isComplete && results.every(Boolean);
  return { ok, isComplete, results };
}

/**
 * Returns true if the given supply has enough remaining stock to build `cone`.
 */
export function canAffordCone(stock: SupplyStock, cone: ConeState): boolean {
  const neededFlavors: FlavorStock = {};
  for (const f of cone.scoops) {
    neededFlavors[f] = (neededFlavors[f] ?? 0) + 1;
    if (neededFlavors[f]! > (stock.flavors[f] ?? 0)) {
      return false;
    }
  }
  if (cone.topping) {
    const availTopping = stock.toppings?.[cone.topping] ?? 0;
    if (availTopping < 1) return false;
  }
  return true;
}

/**
 * Returns a new SupplyStock with the cone's scoops & topping deducted.
 * Does not mutate `stock`.
 */
export function spendStock(stock: SupplyStock, cone: ConeState): SupplyStock {
  if (!canAffordCone(stock, cone)) {
    throw new Error('Insufficient ice cream stock for cone');
  }
  const flavors: FlavorStock = { ...stock.flavors };
  for (const f of cone.scoops) {
    flavors[f] = (flavors[f] ?? 0) - 1;
  }
  const toppings: ToppingStock | undefined = stock.toppings
    ? { ...stock.toppings }
    : undefined;
  if (cone.topping && toppings) {
    toppings[cone.topping] = (toppings[cone.topping] ?? 0) - 1;
  }
  return toppings ? { flavors, toppings } : { flavors };
}

/**
 * Fast feasibility check for live builder hints: returns true if a partial cone
 * can still be completed to `targetSlots` while satisfying every constraint
 * using the remaining `availableFlavors` (and optional `stock`).
 */
export function canStillSatisfy(
  partialCone: ConeState,
  targetSlots: number,
  constraints: readonly ConeConstraint[],
  availableFlavors: readonly FlavorId[] = CORE_FLAVORS,
  remainingStock?: SupplyStock
): boolean {
  const currentLen = partialCone.scoops.length;
  if (currentLen > targetSlots) return false;

  // Quick fail on topping constraints if topping is already fixed or forbidden.
  const currentTopping = partialCone.topping ?? null;
  const requiredToppings = new Set<ToppingId>();
  for (const c of constraints) {
    if (c.type === 'require_topping') requiredToppings.add(c.topping);
    if (c.type === 'forbid_topping' && currentTopping === c.topping) return false;
  }
  if (requiredToppings.size > 1) return false;
  let candidateToppings: (ToppingId | null)[];
  if (currentTopping !== null) {
    if (requiredToppings.size === 1 && !requiredToppings.has(currentTopping)) return false;
    candidateToppings = [currentTopping];
  } else if (requiredToppings.size === 1) {
    const req = [...requiredToppings][0];
    if (remainingStock && (remainingStock.toppings?.[req] ?? 0) < 1) return false;
    candidateToppings = [req];
  } else {
    candidateToppings = [null];
  }

  // Quick pruning on already-violated monotonic rules.
  for (const c of constraints) {
    if (c.type === 'forbid_flavor' && countFlavor(partialCone.scoops, c.flavor) > 0) {
      return false;
    }
    if (c.type === 'count_exact' && countFlavor(partialCone.scoops, c.flavor) > c.count) {
      return false;
    }
    if (c.type === 'exact_slot') {
      const idx = resolveSlotIndex(c.slot, targetSlots);
      if (idx < currentLen && !c.flavors.includes(partialCone.scoops[idx])) {
        return false;
      }
    }
    if (c.type === 'all_different' && new Set(partialCone.scoops).size !== currentLen) {
      return false;
    }
    if (c.type === 'all_same' && currentLen > 1 && !partialCone.scoops.every((f) => f === partialCone.scoops[0])) {
      return false;
    }
    if (c.type === 'not_adjacent' && !evaluateConstraint(partialCone, c, targetSlots)) {
      return false;
    }
  }

  const slotsLeft = targetSlots - currentLen;
  if (slotsLeft === 0) {
    return candidateToppings.some((t) =>
      evaluateCone({ scoops: partialCone.scoops, topping: t }, constraints, targetSlots).ok
    );
  }

  const mutableFlavors: FlavorStock | null = remainingStock
    ? { ...remainingStock.flavors }
    : null;
  const workingScoops = [...partialCone.scoops];

  const dfs = (slotIdx: number): boolean => {
    if (slotIdx === targetSlots) {
      return candidateToppings.some((t) =>
        evaluateCone({ scoops: workingScoops, topping: t }, constraints, targetSlots).ok
      );
    }

    // Check slot constraint early to shrink branching factor dramatically.
    let candidates = availableFlavors;
    for (const c of constraints) {
      if (c.type === 'exact_slot' && resolveSlotIndex(c.slot, targetSlots) === slotIdx) {
        candidates = candidates.filter((f) => c.flavors.includes(f));
      }
    }

    for (let i = 0; i < candidates.length; i++) {
      const f = candidates[i];
      if (mutableFlavors && (mutableFlavors[f] ?? 0) <= 0) continue;

      let pruned = false;
      for (const c of constraints) {
        if (c.type === 'forbid_flavor' && c.flavor === f) {
          pruned = true;
          break;
        }
        if (c.type === 'all_different' && workingScoops.includes(f)) {
          pruned = true;
          break;
        }
        if (c.type === 'all_same' && workingScoops.length > 0 && workingScoops[0] !== f) {
          pruned = true;
          break;
        }
        if (c.type === 'count_exact' && c.flavor === f && countFlavor(workingScoops, f) + 1 > c.count) {
          pruned = true;
          break;
        }
        if (c.type === 'not_adjacent' && workingScoops.length > 0) {
          const prev = workingScoops[workingScoops.length - 1];
          if ((prev === c.a && f === c.b) || (prev === c.b && f === c.a)) {
            pruned = true;
            break;
          }
        }
      }
      if (pruned) continue;

      workingScoops.push(f);
      if (mutableFlavors) mutableFlavors[f] = (mutableFlavors[f] ?? 0) - 1;

      if (dfs(slotIdx + 1)) return true;

      workingScoops.pop();
      if (mutableFlavors) mutableFlavors[f] = (mutableFlavors[f] ?? 0) + 1;
    }

    return false;
  };

  return dfs(currentLen);
}

/**
 * Checks that a customer's constraint list is non-contradictory (at least one valid cone
 * exists with the given `targetSlots` and `availableFlavors`).
 */
export function hasValidSolution(
  constraints: readonly ConeConstraint[],
  targetSlots: number = 3,
  availableFlavors: readonly FlavorId[] = CORE_FLAVORS
): boolean {
  return canStillSatisfy({ scoops: [] }, targetSlots, constraints, availableFlavors);
}
