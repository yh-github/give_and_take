import { createRNG, shuffle, type SeedInput } from '../../logic/rng.ts';
import {
  ALL_FLAVORS,
  ALL_TOPPINGS,
  canAffordCone,
  evaluateCone,
  hasValidSolution,
  spendStock,
  type ConeConstraint,
  type ConeState,
  type FlavorId,
  type FlavorStock,
  type SupplyStock,
  type ToppingId,
  type ToppingStock
} from './iceCreamLogic.ts';

/**
 * Pure deterministic procedural generator & verifier for the Ice Cream Cone + 5-Scoop Tower
 * mini-level. Keeps zero React/DOM imports so stress-testing runs in milliseconds in `|logic|`.
 */

export type IceCreamDifficulty = 'easy' | 'normal' | 'hard' | 'expert';

export interface IceCreamPresetConfig {
  id: IceCreamDifficulty;
  label: string;
  coneCustomerCount: number;
  flavorCount: number;
  toppingCount: number;
  rulesPerCustomer: number;
  finaleRules: number;
  lockedFlavorCount: number;
  lockedToppingCount: number;
  stockCushion: number;
}

export const ICE_CREAM_PRESETS: Record<IceCreamDifficulty, IceCreamPresetConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    coneCustomerCount: 2,
    flavorCount: 4,
    toppingCount: 1,
    rulesPerCustomer: 1,
    finaleRules: 2,
    lockedFlavorCount: 0,
    lockedToppingCount: 0,
    stockCushion: 2
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    coneCustomerCount: 3,
    flavorCount: 5,
    toppingCount: 2,
    rulesPerCustomer: 2,
    finaleRules: 3,
    lockedFlavorCount: 1,
    lockedToppingCount: 0,
    stockCushion: 1
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    coneCustomerCount: 3,
    flavorCount: 6,
    toppingCount: 2,
    rulesPerCustomer: 2,
    finaleRules: 4,
    lockedFlavorCount: 1,
    lockedToppingCount: 1,
    stockCushion: 0
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    coneCustomerCount: 4,
    flavorCount: 6,
    toppingCount: 2,
    rulesPerCustomer: 3,
    finaleRules: 5,
    lockedFlavorCount: 2,
    lockedToppingCount: 1,
    stockCushion: 0
  }
};

export interface GeneratedIceCreamCustomer {
  id: string;
  entityId: string;
  name: string;
  targetSlots: 3 | 5;
  isFinale: boolean;
  constraints: ConeConstraint[];
  unlockFlavors: FlavorId[];
  grantFlavors: FlavorStock;
  grantToppings: ToppingStock;
  rewardLabel: string;
  sampleSolution: ConeState;
}

export interface GeneratedIceCreamPuzzle {
  seed: string;
  difficulty: IceCreamDifficulty;
  flavors: FlavorId[];
  toppings: ToppingId[];
  initialLockedFlavors: FlavorId[];
  initialStock: SupplyStock;
  customers: GeneratedIceCreamCustomer[];
  solutionOrder: string[];
  diagnostics: {
    /** Pairs of customers that require overlapping flavor constraints (trading-trap tension). */
    sharedFlavorPairs: number;
    /** Flavors with zero surplus at the start/through the puzzle. */
    tightFlavorCount: number;
  };
}

const CUSTOMER_POOL = [
  { id: 'water_alien', entityId: 'water_alien', name: 'Water Alien' },
  { id: 'common_alien', entityId: 'common_alien', name: 'Common Alien' },
  { id: 'splitter', entityId: 'splitter', name: 'Splitter Alien' },
  { id: 'splitter_mini', entityId: 'splitter', name: 'Mini Splitter' }
] as const;

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ');
}

function buildRewardLabel(
  isFinale: boolean,
  unlockFlavors: FlavorId[],
  grantFlavors: FlavorStock,
  grantToppings: ToppingStock
): string {
  if (isFinale) return 'Goal!';
  const parts: string[] = [];
  for (const f of unlockFlavors) {
    parts.push(`Unlock ${cap(f)}`);
  }
  for (const [f, count] of Object.entries(grantFlavors)) {
    if ((count ?? 0) > 0) parts.push(`+${count} ${cap(f)}`);
  }
  for (const [t, count] of Object.entries(grantToppings)) {
    if ((count ?? 0) > 0) parts.push(`+${count} ${cap(t)}`);
  }
  return parts.length > 0 ? parts.join(', ') : 'Quest step';
}

function countFlavor(scoops: readonly FlavorId[], flavor: FlavorId): number {
  let n = 0;
  for (const s of scoops) if (s === flavor) n++;
  return n;
}

function constraintKey(c: ConeConstraint): string {
  switch (c.type) {
    case 'exact_slot':
      return `exact_slot:${c.slot}`;
    case 'count_min':
      return `count_min:${c.flavor}`;
    case 'count_exact':
      return `count_exact:${c.flavor}`;
    case 'forbid_flavor':
      return `forbid_flavor:${c.flavor}`;
    case 'require_topping':
      return `require_topping`;
    case 'forbid_topping':
      return `forbid_topping`;
    case 'all_different':
      return `all_different`;
    case 'all_same':
      return `all_same`;
    case 'adjacent': {
      const [x, y] = [c.a, c.b].sort();
      return `adjacent:${x}:${y}`;
    }
    case 'not_adjacent': {
      const [x, y] = [c.a, c.b].sort();
      return `not_adjacent:${x}:${y}`;
    }
    case 'above':
      return `above:${c.top}:${c.bottom}`;
  }
}

function getReferencedFlavors(constraints: readonly ConeConstraint[]): Set<FlavorId> {
  const out = new Set<FlavorId>();
  for (const c of constraints) {
    switch (c.type) {
      case 'exact_slot':
        c.flavors.forEach((f) => out.add(f));
        break;
      case 'count_min':
      case 'count_exact':
        out.add(c.flavor);
        break;
      case 'adjacent':
      case 'not_adjacent':
        out.add(c.a);
        out.add(c.b);
        break;
      case 'above':
        out.add(c.top);
        out.add(c.bottom);
        break;
      default:
        break;
    }
  }
  return out;
}

/** Rules that `cone` keeps, `desiredCount` of them (one names `mustIncludeFlavor`). */
export function pickConstraintsForCone(
  cone: ConeState,
  targetSlots: number,
  availableFlavors: readonly FlavorId[],
  desiredCount: number,
  difficulty: IceCreamDifficulty,
  rng: () => number,
  mustIncludeFlavor?: FlavorId | null,
  forbiddenEligibleFlavors?: readonly FlavorId[]
): ConeConstraint[] {
  const candidates: ConeConstraint[] = [];
  const { scoops, topping } = cone;

  // 1. Anchor placement constraints (any slot — not only top!)
  for (let i = 0; i < targetSlots; i++) {
    const slot: number | 'bottom' | 'top' =
      i === 0 ? 'bottom' : i === targetSlots - 1 ? 'top' : i;
    candidates.push({ type: 'exact_slot', slot, flavors: [scoops[i]] });
  }

  // 2. Count constraints for flavors present
  const presentFlavors = [...new Set(scoops)];
  for (const f of presentFlavors) {
    const cnt = countFlavor(scoops, f);
    candidates.push({ type: 'count_min', flavor: f, count: cnt >= 2 ? 2 : 1 });
    if (difficulty !== 'easy') {
      candidates.push({ type: 'count_exact', flavor: f, count: cnt });
    }
  }

  // 3. Forbidden flavors (absent from target cone, AND must actually be in-stock/playable so it's never a no-brainer!)
  const forbidPool = forbiddenEligibleFlavors ?? availableFlavors;
  const absentFlavors = forbidPool.filter((f) => !presentFlavors.includes(f));
  for (const f of absentFlavors) {
    candidates.push({ type: 'forbid_flavor', flavor: f });
  }

  // 4. All different (only when true)
  if (difficulty !== 'easy' && presentFlavors.length === targetSlots) {
    candidates.push({ type: 'all_different' });
  }

  // 5. Adjacent pairs
  if (difficulty !== 'easy') {
    const adjPairs = new Set<string>();
    for (let i = 0; i < targetSlots - 1; i++) {
      const a = scoops[i];
      const b = scoops[i + 1];
      if (a === b) continue;
      const key = [a, b].sort().join('|');
      if (!adjPairs.has(key)) {
        adjPairs.add(key);
        candidates.push({ type: 'adjacent', a, b });
      }
    }
  }

  // 6. Pairs that may not touch. The rule asks for neither flavor, so one of them can be missing from the cone.
  if (difficulty !== 'easy') {
    const playable = [...presentFlavors, ...absentFlavors];
    for (let i = 0; i < presentFlavors.length; i++) {
      for (let j = i + 1; j < playable.length; j++) {
        const a = playable[i];
        const b = playable[j];
        let touches = false;
        for (let k = 0; k < targetSlots - 1; k++) {
          if ((scoops[k] === a && scoops[k + 1] === b) || (scoops[k] === b && scoops[k + 1] === a)) {
            touches = true;
            break;
          }
        }
        if (!touches) {
          candidates.push({ type: 'not_adjacent', a, b });
        }
      }
    }
  }

  // 7. Above ordering rules
  if (difficulty === 'hard' || difficulty === 'expert' || targetSlots === 5) {
    const aboveSeen = new Set<string>();
    for (let b = 0; b < targetSlots; b++) {
      for (let t = b + 1; t < targetSlots; t++) {
        if (scoops[t] === scoops[b]) continue;
        const key = `${scoops[t]}>${scoops[b]}`;
        if (aboveSeen.has(key)) continue;
        aboveSeen.add(key);
        candidates.push({ type: 'above', top: scoops[t], bottom: scoops[b] });
      }
    }
  }

  const chosen: ConeConstraint[] = [];
  const usedKeys = new Set<string>();

  const tryAdd = (c: ConeConstraint): boolean => {
    const k = constraintKey(c);
    if (usedKeys.has(k)) return false;
    // Avoid redundant count_min + count_exact on same flavor
    if (c.type === 'count_min' && usedKeys.has(`count_exact:${c.flavor}`)) return false;
    if (c.type === 'count_exact' && usedKeys.has(`count_min:${c.flavor}`)) return false;
    usedKeys.add(k);
    chosen.push(c);
    return true;
  };

  // Ensure any required unlocked/trap flavor actually shows up in the customer's rules
  if (mustIncludeFlavor) {
    const matching = shuffle(
      candidates.filter((c) => getReferencedFlavors([c]).has(mustIncludeFlavor)),
      rng
    );
    if (matching.length > 0) tryAdd(matching[0]);
  }

  // Require topping if this customer's target cone has one
  if (topping) {
    tryAdd({ type: 'require_topping', topping });
  }

  const pool = shuffle(candidates, rng);
  for (const c of pool) {
    if (chosen.length >= desiredCount) break;
    tryAdd(c);
  }

  return chosen;
}

/**
 * Verifies deterministically that `puzzle` is 100% solvable by replaying `solutionOrder`
 * with each customer's `sampleSolution`.
 */
export function verifyIceCreamPuzzle(puzzle: GeneratedIceCreamPuzzle): {
  valid: boolean;
  error?: string;
} {
  let stock: SupplyStock = {
    flavors: { ...puzzle.initialStock.flavors },
    toppings: { ...(puzzle.initialStock.toppings ?? {}) }
  };
  let locked = new Set<FlavorId>(puzzle.initialLockedFlavors);

  for (const cid of puzzle.solutionOrder) {
    const customer = puzzle.customers.find((c) => c.id === cid);
    if (!customer) return { valid: false, error: `Missing customer ${cid}` };

    const evalRes = evaluateCone(
      customer.sampleSolution,
      customer.constraints,
      customer.targetSlots
    );
    if (!evalRes.ok) {
      return { valid: false, error: `Sample cone fails constraints for ${cid}` };
    }

    for (const f of customer.sampleSolution.scoops) {
      if (locked.has(f)) {
        return { valid: false, error: `Customer ${cid} uses locked flavor ${f}` };
      }
    }

    if (!canAffordCone(stock, customer.sampleSolution)) {
      return { valid: false, error: `Insufficient stock for customer ${cid}` };
    }

    stock = spendStock(stock, customer.sampleSolution);
    const nextFlavors: FlavorStock = { ...stock.flavors };
    const nextToppings: ToppingStock = { ...(stock.toppings ?? {}) };

    for (const f of customer.unlockFlavors) {
      locked.delete(f);
    }
    for (const [f, cnt] of Object.entries(customer.grantFlavors)) {
      const fid = f as FlavorId;
      nextFlavors[fid] = (nextFlavors[fid] ?? 0) + (cnt ?? 0);
    }
    for (const [t, cnt] of Object.entries(customer.grantToppings)) {
      const tid = t as ToppingId;
      nextToppings[tid] = (nextToppings[tid] ?? 0) + (cnt ?? 0);
    }
    stock = { flavors: nextFlavors, toppings: nextToppings };
  }

  return { valid: true };
}

/**
 * Generates a deterministic, guaranteed-solvable Ice Cream mini-level puzzle
 * ending with the 5-Scoop Spirits Alien Tower finale.
 */
export function generateIceCreamPuzzle(
  difficulty: IceCreamDifficulty = 'normal',
  seed: SeedInput = 'sweet-cones-1'
): GeneratedIceCreamPuzzle {
  const seedStr = String(seed);
  const preset = ICE_CREAM_PRESETS[difficulty];
  const rng = createRNG(`${difficulty}:${seedStr}`);

  const flavors = shuffle([...ALL_FLAVORS], rng).slice(0, preset.flavorCount) as FlavorId[];
  const toppings = shuffle([...ALL_TOPPINGS], rng).slice(0, preset.toppingCount) as ToppingId[];

  // Choose flavors that start locked (to be unlocked by serving earlier customers)
  const lockedFlavors = flavors.slice(flavors.length - preset.lockedFlavorCount);
  const unlockedStartFlavors = flavors.filter((f) => !lockedFlavors.includes(f));

  // Choose topping(s) that start at 0 and are earned from earlier customers
  const lockedToppings = toppings.slice(toppings.length - preset.lockedToppingCount);

  const pickedConeTemplates = shuffle([...CUSTOMER_POOL], rng).slice(0, preset.coneCustomerCount);

  // Assign unlocks to earlier customers so unlocked flavors/toppings are available for later ones
  const unlockSchedule: Map<number, FlavorId[]> = new Map();
  lockedFlavors.forEach((f, idx) => {
    const ownerIdx = idx % preset.coneCustomerCount;
    unlockSchedule.set(ownerIdx, [...(unlockSchedule.get(ownerIdx) ?? []), f]);
  });

  const toppingGrantSchedule: Map<number, ToppingId[]> = new Map();
  lockedToppings.forEach((t, idx) => {
    const ownerIdx = (preset.coneCustomerCount - 1 - idx) % preset.coneCustomerCount;
    toppingGrantSchedule.set(ownerIdx, [...(toppingGrantSchedule.get(ownerIdx) ?? []), t]);
  });

  const currentlyUnlocked = new Set<FlavorId>(unlockedStartFlavors);
  const currentlyAvailableToppings = new Set<ToppingId>(
    toppings.filter((t) => !lockedToppings.includes(t))
  );

  // On Hard/Expert, bias one unlocked flavor as a contested "trading trap" across multiple customers
  const contestedFlavor: FlavorId | null =
    (difficulty === 'hard' || difficulty === 'expert') && unlockedStartFlavors.length > 0
      ? unlockedStartFlavors[0]
      : null;

  const customers: GeneratedIceCreamCustomer[] = [];
  const totalSlotsCount = preset.coneCustomerCount + 1;

  for (let i = 0; i < totalSlotsCount; i++) {
    const isFinale = i === preset.coneCustomerCount;
    const targetSlots: 3 | 5 = isFinale ? 5 : 3;
    const availList = [...currentlyUnlocked];
    const availTopList = [...currentlyAvailableToppings];

    // Pick a winning cone using only currently unlocked flavors
    const scoops: FlavorId[] = [];
    for (let s = 0; s < targetSlots; s++) {
      if (contestedFlavor && s === 0 && !isFinale && rng() < 0.75) {
        scoops.push(contestedFlavor);
      } else {
        scoops.push(availList[Math.floor(rng() * availList.length)]);
      }
    }

    // Encourage at least one customer (especially finale) to use a freshly unlocked flavor/topping
    let forcedFlavor: FlavorId | null = null;
    if (isFinale && lockedFlavors.length > 0 && availList.includes(lockedFlavors[0])) {
      forcedFlavor = lockedFlavors[0];
      if (!scoops.includes(forcedFlavor)) {
        scoops[targetSlots - 1] = forcedFlavor;
      }
    }

    let topping: ToppingId | null = null;
    if (isFinale && lockedToppings.length > 0 && availTopList.includes(lockedToppings[0])) {
      topping = lockedToppings[0];
    } else if (availTopList.length > 0 && (isFinale || rng() < 0.4)) {
      topping = availTopList[Math.floor(rng() * availTopList.length)];
    }

    const sampleSolution: ConeState = { scoops, topping };
    const template = isFinale
      ? { id: 'spirits_alien', entityId: 'spirits_alien', name: 'Spirits Alien' }
      : pickedConeTemplates[i];

    const unlockFlavors = isFinale ? [] : (unlockSchedule.get(i) ?? []);
    const grantTops = isFinale ? [] : (toppingGrantSchedule.get(i) ?? []);

    const grantToppings: ToppingStock = {};
    for (const t of grantTops) {
      grantToppings[t] = (grantToppings[t] ?? 0) + 1;
      currentlyAvailableToppings.add(t);
    }
    for (const f of unlockFlavors) {
      currentlyUnlocked.add(f);
    }

    customers.push({
      id: template.id,
      entityId: template.entityId,
      name: template.name,
      targetSlots,
      isFinale,
      constraints: [],
      unlockFlavors,
      grantFlavors: {},
      grantToppings,
      rewardLabel: '',
      sampleSolution
    });
  }

  // Compute exact demand across the scripted order and split it cleanly into
  // initialStock + customer rewards so locked flavors are granted right when unlocked
  // and tight difficulty presets have zero surplus on key flavors.
  const initialFlavors: FlavorStock = {};
  const initialToppings: ToppingStock = {};
  for (const f of flavors) initialFlavors[f] = 0;
  for (const t of toppings) initialToppings[t] = 0;

  const unlockedAtStart = new Set<FlavorId>(unlockedStartFlavors);
  const lockedSet = new Set<FlavorId>(lockedFlavors);

  // Track which customer index unlocks each locked flavor
  const unlockedByIndex = new Map<FlavorId, number>();
  customers.forEach((c, idx) => {
    c.unlockFlavors.forEach((f) => unlockedByIndex.set(f, idx));
  });

  // Track total demand per flavor/topping
  const totalFlavorDemand: FlavorStock = {};
  for (const c of customers) {
    for (const f of c.sampleSolution.scoops) {
      totalFlavorDemand[f] = (totalFlavorDemand[f] ?? 0) + 1;
      if (lockedSet.has(f)) {
        const ownerIdx = unlockedByIndex.get(f)!;
        customers[ownerIdx].grantFlavors[f] = (customers[ownerIdx].grantFlavors[f] ?? 0) + 1;
      } else {
        initialFlavors[f] = (initialFlavors[f] ?? 0) + 1;
      }
    }
    if (c.sampleSolution.topping) {
      const t = c.sampleSolution.topping;
      if (lockedToppings.includes(t)) {
        // Already granted by toppingGrantSchedule
      } else {
        initialToppings[t] = (initialToppings[t] ?? 0) + 1;
      }
    }
  }

  // Add difficulty cushion to unlocked starting flavors (tighter on Hard/Expert)
  for (const f of unlockedStartFlavors) {
    if (unlockedAtStart.has(f)) {
      initialFlavors[f] = (initialFlavors[f] ?? 0) + preset.stockCushion;
    }
  }

  // On Hard/Expert, also keep unlocked reward flavors topped up with 0 surplus (true tight stock)
  // while Easy/Normal give +1 on unlocked flavors for friendlier experimentation.
  for (const f of lockedFlavors) {
    const ownerIdx = unlockedByIndex.get(f);
    if (ownerIdx !== undefined) {
      const bonus = preset.stockCushion > 0 ? 1 : 0;
      if (bonus > 0) {
        customers[ownerIdx].grantFlavors[f] = (customers[ownerIdx].grantFlavors[f] ?? 0) + bonus;
      }
    }
  }

  // Now generate each customer's constraints KNOWING the exact live unlocked stock
  // at that step — guaranteeing NO "forbid_flavor" rule is ever a zero-stock no-brainer!
  let simStock: SupplyStock = {
    flavors: { ...initialFlavors },
    toppings: { ...initialToppings }
  };
  const simUnlocked = new Set<FlavorId>(unlockedStartFlavors);

  for (const c of customers) {
    const availList = [...simUnlocked];
    const inStockFlavors = availList.filter((f) => (simStock.flavors[f] ?? 0) > 0);
    const forcedFlavor =
      c.isFinale && lockedFlavors.length > 0 && availList.includes(lockedFlavors[0])
        ? lockedFlavors[0]
        : null;
    const desiredRules = c.isFinale ? preset.finaleRules : preset.rulesPerCustomer;

    c.constraints = pickConstraintsForCone(
      c.sampleSolution,
      c.targetSlots,
      availList,
      desiredRules,
      difficulty,
      rng,
      forcedFlavor,
      inStockFlavors
    );

    // Advance simulated stock to the next customer
    simStock = spendStock(simStock, c.sampleSolution);
    const nextFlavors: FlavorStock = { ...simStock.flavors };
    const nextToppings: ToppingStock = { ...(simStock.toppings ?? {}) };
    for (const f of c.unlockFlavors) simUnlocked.add(f);
    for (const [f, cnt] of Object.entries(c.grantFlavors)) {
      const fid = f as FlavorId;
      nextFlavors[fid] = (nextFlavors[fid] ?? 0) + (cnt ?? 0);
    }
    for (const [t, cnt] of Object.entries(c.grantToppings)) {
      const tid = t as ToppingId;
      nextToppings[tid] = (nextToppings[tid] ?? 0) + (cnt ?? 0);
    }
    simStock = { flavors: nextFlavors, toppings: nextToppings };
  }

  // Finalize human-readable reward labels
  for (const c of customers) {
    c.rewardLabel = buildRewardLabel(
      c.isFinale,
      c.unlockFlavors,
      c.grantFlavors,
      c.grantToppings
    );
  }

  // Compute diagnostics: how many customer pairs share constrained flavors (trading-trap overlap)
  let sharedFlavorPairs = 0;
  for (let i = 0; i < customers.length; i++) {
    const refA = getReferencedFlavors(customers[i].constraints);
    for (let j = i + 1; j < customers.length; j++) {
      const refB = getReferencedFlavors(customers[j].constraints);
      for (const f of refA) {
        if (refB.has(f)) {
          sharedFlavorPairs++;
          break;
        }
      }
    }
  }

  let tightFlavorCount = 0;
  for (const f of flavors) {
    const supplied =
      (initialFlavors[f] ?? 0) +
      customers.reduce((sum, c) => sum + (c.grantFlavors[f] ?? 0), 0);
    if (supplied > 0 && supplied === (totalFlavorDemand[f] ?? 0)) {
      tightFlavorCount++;
    }
  }

  const puzzle: GeneratedIceCreamPuzzle = {
    seed: seedStr,
    difficulty,
    flavors,
    toppings,
    initialLockedFlavors: lockedFlavors,
    initialStock: {
      flavors: initialFlavors,
      toppings: initialToppings
    },
    customers,
    solutionOrder: customers.map((c) => c.id),
    diagnostics: {
      sharedFlavorPairs,
      tightFlavorCount
    }
  };

  // Sanity guard: ensure every customer is individually non-contradictory
  for (const c of puzzle.customers) {
    if (!hasValidSolution(c.constraints, c.targetSlots, puzzle.flavors)) {
      throw new Error(`Generated contradictory constraints for ${c.id} (seed=${seedStr})`);
    }
  }

  return puzzle;
}
