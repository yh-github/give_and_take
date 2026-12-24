import { createRNG, shuffle, type RNG, type SeedInput } from '../../logic/rng.ts';
import { getMinFreeItemSeparation } from '../../logic/antiSilliness.ts';
import { recordAttempt } from '../../logic/generationDiagnostics.ts';
import type { LevelDefinition, Point2D, PuzzleData, PuzzleEntity, SolutionStep } from '../../types/index.ts';
import { CONE_SLOTS, coneId, HOUSE_FLAVOR, INGREDIENTS, TOPPINGS, type IceCreamOrder } from './cones.ts';
import { EASY_MEADOW, entities, EXIT, FREE_ITEM_SPOTS, GIRL_AT, SWEET_ALIEN_SCREENS, TRADERS } from './data.ts';
import { pickConstraintsForCone } from './iceCreamGenerator.ts';
import { hasValidSolution, type ConeConstraint, type FlavorId, type ToppingId } from './iceCreamLogic.ts';
import { sweetAlienPresetFor, type SweetAlienPresetConfig, type TradeSettings } from './presets.ts';
import { recipesFor, type Recipe } from './recipes.ts';
import { countLostPlays, findPlan, tradeGameOf, type TradeMove } from './tradePlan.ts';

export const SWEET_ALIEN_GENERATOR_VERSION = 5;

const MAX_ORDER_ATTEMPTS = 60;
const MAX_PUZZLE_ATTEMPTS = 4000;
const CARELESS_PLAYS = 40;
/** A few plays first: most draws are far too easy or hopeless, and the search for the best plan costs more. */
const QUICK_PLAYS = 10;
const QUICK_MARGIN = 0.1;
const TOPPING_CHANCE = 0.35;

const pickFrom = <T,>(list: readonly T[], rng: RNG): T => list[Math.floor(rng() * list.length)];
const templateOf = (id: string) => entities.find(e => e.id === id)!;

const girlFor = (preset: SweetAlienPresetConfig): PuzzleEntity => ({
  ...templateOf('ice_cream_girl'), ...GIRL_AT, zone: 1, role: 'girl', shuffle: { ...preset.shuffle }, isRepeatable: true,
  offersToppings: Boolean(preset.trades)
});

/** The steps that build `recipe` and hand it to `entityId`. */
function coneSteps(entityId: string, { scoops, topping, visits }: Recipe): SolutionStep[] {
  return [
    ...visits.map(({ pay, picks }) => ({ entityId: 'ice_cream_girl', itemId: pay, picks })),
    ...(topping ? [{ entityId: 'ice_cream_girl', itemId: topping }] : []),
    { entityId, itemId: coneId(scoops, topping) }
  ];
}

// ─── Easy: patches that never run out ───────────────────────────────────────────

/** An order that can be filled with `flavors` but not without `needed`. Built from a cone, so it can always be filled. */
function makeEasyOrder(
  flavors: readonly FlavorId[], needed: FlavorId, preset: SweetAlienPresetConfig, ruleCount: number, rng: RNG
): IceCreamOrder {
  const cone: FlavorId[] = Array.from({ length: CONE_SLOTS }, () => pickFrom(flavors, rng));
  if (!cone.includes(needed)) cone[Math.floor(rng() * CONE_SLOTS)] = needed;
  for (let attempt = 0; attempt < MAX_ORDER_ATTEMPTS; attempt++) {
    const rules = pickConstraintsForCone({ scoops: cone }, CONE_SLOTS, flavors, ruleCount, preset.id, rng, needed, flavors);
    if (!hasValidSolution(rules, CONE_SLOTS, flavors.filter(f => f !== needed))) {
      return { slots: CONE_SLOTS, rules, ...preset.judging };
    }
  }
  return { slots: CONE_SLOTS, rules: [{ type: 'count_min', flavor: needed, count: 1 }], ...preset.judging };
}

function generateEasyMeadow(preset: SweetAlienPresetConfig, rng: RNG): Pick<PuzzleData, 'puzzleEntities' | 'solution'> {
  const { freePatch, guardedFlavors, guards } = EASY_MEADOW;
  const patch = (flavor: FlavorId, at: Point2D, guardedBy?: string): PuzzleEntity => ({
    id: `patch_${flavor}`,
    ...at,
    zone: 1,
    role: 'patch',
    isPreset: flavor,
    isRepeatable: true,
    reward: flavor,
    ...(guardedBy ? { guardedBy } : {})
  });
  const newFlavors = shuffle([...guardedFlavors], rng);
  const open: FlavorId[] = [HOUSE_FLAVOR, freePatch.flavor];
  const puzzleEntities: PuzzleEntity[] = [girlFor(preset), patch(freePatch.flavor, freePatch.at)];
  const solution: SolutionStep[] = [];

  [...guards, { ...EXIT, patchAt: null }].forEach(({ id, at, patchAt }, i) => {
    const order = makeEasyOrder(open, open.at(-1)!, preset, preset.rulesPerOrder[i], rng);
    puzzleEntities.push({ ...templateOf(id), ...at, zone: 1, order, reqType: 'OR', isGoal: !patchAt });
    const recipe = recipesFor(order).find(({ cost }) => cost.every(item => open.includes(item as FlavorId)))!;
    solution.push(...recipe.cost.map(item => ({ entityId: `patch_${item}` })), ...coneSteps(id, recipe));
    if (patchAt) {
      puzzleEntities.push(patch(newFlavors[i], patchAt, id));
      open.push(newFlavors[i]);
    }
  });
  return { puzzleEntities, solution };
}

// ─── Normal and up: a trade puzzle ──────────────────────────────────────────────

const FLAVOR_IDS = INGREDIENTS.map(i => i.id);
const TOPPING_IDS = TOPPINGS.map(t => t.id);

/** An order made from a random cone. A topping is asked for in place of one of the rules. */
function makeOrder(
  preset: SweetAlienPresetConfig, ruleCount: number, rng: RNG, toppingChance = ruleCount > 1 ? TOPPING_CHANCE : 0
): IceCreamOrder {
  const flavors: FlavorId[] = [HOUSE_FLAVOR, ...FLAVOR_IDS];
  const scoops = Array.from({ length: CONE_SLOTS }, () => pickFrom(flavors, rng));
  const topping: ToppingId | null = rng() < toppingChance ? pickFrom(TOPPING_IDS, rng) : null;
  const rules: ConeConstraint[] = pickConstraintsForCone(
    { scoops, topping }, CONE_SLOTS, flavors, ruleCount, preset.id, rng, null, flavors
  );
  return { slots: CONE_SLOTS, rules, ...preset.judging };
}

/** A payment in one kind of item, never one that is asked for. */
function makeReward(exclude: readonly string[], counts: readonly number[], rng: RNG): { reward: string; rewardCount: number } {
  const givesTopping = rng() < 0.2;
  const options = (givesTopping ? TOPPING_IDS : FLAVOR_IDS).filter(id => !exclude.includes(id));
  return { reward: pickFrom(options, rng), rewardCount: givesTopping ? 1 : pickFrom(counts, rng) };
}

/** Free items far from whoever asks for them, or `null` when the places do not allow it. */
function placeFreeItems(items: readonly string[], traders: readonly PuzzleEntity[], rng: RNG): PuzzleEntity[] | null {
  const spots = shuffle([...FREE_ITEM_SPOTS], rng);
  const minDistance = getMinFreeItemSeparation({ mechanics: {} } as LevelDefinition);
  const placed: PuzzleEntity[] = [];
  for (const [i, item] of items.entries()) {
    const at = spots.findIndex(spot =>
      traders.every(t =>
        !t.requires?.includes(item) || Math.hypot(t.x - spot.x, (t.y - spot.y) * SWEET_ALIEN_SCREENS) >= minDistance
      )
    );
    if (at < 0) return null;
    const [spot] = spots.splice(at, 1);
    placed.push({ id: `free_item_${i + 1}`, ...spot, zone: 1, isPreset: item, reward: item });
  }
  return placed;
}

function drawTradePuzzle(preset: SweetAlienPresetConfig, trades: TradeSettings, rng: RNG): PuzzleEntity[] | null {
  const coneRules = preset.rulesPerOrder.slice(0, -1);
  const wantsCone = shuffle(
    [...coneRules.map(() => true), ...Array.from({ length: trades.itemTraders }, () => false)], rng
  );
  let orders = 0;
  const traders = TRADERS.slice(0, wantsCone.length).map(({ id, at }, i): PuzzleEntity => {
    const base = { ...templateOf(id), ...at, zone: 1 };
    if (wantsCone[i]) {
      const order = makeOrder(preset, coneRules[orders++], rng);
      // Whatever every fitting cone needs is not what it pays with.
      const costs = recipesFor(order).map(r => r.cost);
      const always = FLAVOR_IDS.filter(f => costs.every(cost => cost.includes(f)));
      return { ...base, order, reqType: 'OR', ...makeReward(always, [3, 3, 4], rng) };
    }
    const requires = [pickFrom([...FLAVOR_IDS, ...TOPPING_IDS], rng)];
    if (rng() < 0.5) requires.push(rng() < 0.4 ? requires[0] : pickFrom(FLAVOR_IDS, rng));
    return { ...base, requires, reqType: 'AND', ...makeReward(requires, [2, 2, 3], rng) };
  });
  const exit: PuzzleEntity = {
    ...templateOf(EXIT.id), ...EXIT.at, zone: 1, isGoal: true, reqType: 'OR',
    // Toppings do not lie around, so the way out always starts with a trade.
    order: makeOrder(preset, preset.rulesPerOrder.at(-1)!, rng, 1)
  };
  const isObtainable = (item: string) => FLAVOR_IDS.some(f => f === item) || traders.some(t => t.reward === item);
  const toppingFor = ({ order }: PuzzleEntity) =>
    (order as IceCreamOrder | undefined)?.rules.find(rule => rule.type === 'require_topping')?.topping;
  if (![toppingFor(exit)!, ...traders.flatMap(t => toppingFor(t) ?? t.requires ?? [])].every(isObtainable)) return null;
  const freeItems = Array.from({ length: trades.freeItems }, () => pickFrom(FLAVOR_IDS, rng));
  const free = placeFreeItems(freeItems, traders, rng);
  return free && [...traders, exit, ...free];
}

function stepsOf(moves: readonly TradeMove[], puzzleEntities: readonly PuzzleEntity[]): SolutionStep[] {
  return moves.flatMap(({ entityId, recipe }): SolutionStep[] => {
    if (recipe) return coneSteps(entityId, recipe);
    const { requires } = puzzleEntities.find(e => e.id === entityId)!;
    return [requires ? { entityId, usedItems: requires, reqType: 'AND' } : { entityId }];
  });
}

/**
 * Draws random traders until the shortest way to win needs most of them and careless trading often runs out. The best
 * draw so far is kept in case none is good enough.
 */
function generateTradePuzzle(
  preset: SweetAlienPresetConfig, trades: TradeSettings, rng: RNG
): Pick<PuzzleData, 'puzzleEntities' | 'solution'> | null {
  let best: { score: number; entities: PuzzleEntity[]; plan: TradeMove[] } | null = null;
  for (let attempt = 0; attempt < MAX_PUZZLE_ATTEMPTS; attempt++) {
    recordAttempt();
    const drawn = drawTradePuzzle(preset, trades, rng);
    if (!drawn) continue;
    const game = tradeGameOf(drawn, EXIT.id);
    const [atLeast, atMost] = trades.lostShare;
    const quickShare = countLostPlays(game, rng, QUICK_PLAYS) / QUICK_PLAYS;
    if (quickShare < atLeast - QUICK_MARGIN || quickShare > atMost + QUICK_MARGIN) continue;
    const plan = findPlan(game);
    if (!plan) continue;
    const tradeCount = plan.filter(move => !move.entityId.startsWith('free_item_')).length;
    const missing = Math.max(0, trades.minTrades - tradeCount);
    if (best && missing > -Math.ceil(best.score)) continue;
    const lostShare = countLostPlays(game, rng, CARELESS_PLAYS) / CARELESS_PLAYS;
    const score = -missing - Math.max(0, atLeast - lostShare, lostShare - atMost);
    if (!best || score > best.score) best = { score, entities: drawn, plan };
    if (score >= 0) break;
  }
  if (!best) return null;
  return {
    puzzleEntities: [girlFor(preset), ...best.entities],
    solution: stepsOf(best.plan, best.entities)
  };
}

/** Sweet Alien Planet. The menu's steps setting picks the preset. */
export function generateSweetAlienPlanetPuzzle(
  level: LevelDefinition,
  targetSteps?: number,
  _numDiggers?: number,
  seed?: SeedInput
): PuzzleData | null {
  const rng = createRNG(seed ?? 'sweet-alien-planet');
  const preset = sweetAlienPresetFor(targetSteps);
  if (!preset.trades) recordAttempt();
  const made = preset.trades ? generateTradePuzzle(preset, preset.trades, rng) : generateEasyMeadow(preset, rng);
  return made && {
    startItems: [],
    ...made,
    goalEntityId: EXIT.id,
    steps: made.solution.length,
    levelId: level.id,
    seed: seed ?? null,
    generatorVersion: SWEET_ALIEN_GENERATOR_VERSION
  };
}
