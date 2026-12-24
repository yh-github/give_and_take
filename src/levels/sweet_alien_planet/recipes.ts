/**
 * What a cone costs. Every visit to the Ice Cream Girl takes one ingredient and gives at most two scoops: the flavor
 * paid for and the house flavor, in either order. Pure; used by the generator and its trade search (`tradePlan.ts`).
 */
import { CONE_SLOTS, HOUSE_FLAVOR, INGREDIENTS, type IceCreamOrder } from './cones.ts';
import { evaluateCone, type FlavorId, type ToppingId } from './iceCreamLogic.ts';
import { HOUSE_BUCKET, PAID_BUCKET } from './scoopShuffleEngine.ts';

export interface Visit {
  pay: FlavorId;
  /** The buckets to open, in order. */
  picks: string[];
}

export interface Recipe {
  scoops: FlavorId[];
  topping: ToppingId | null;
  visits: Visit[];
  /** The items it takes, sorted. */
  cost: string[];
}

const FLAVORS: readonly FlavorId[] = [HOUSE_FLAVOR, ...INGREDIENTS.map(i => i.id)];

/** Every way to split a cone, bottom up, into visits. */
function visitPlans(scoops: readonly FlavorId[]): Visit[][] {
  if (scoops.length === 0) return [[]];
  const [first, second] = scoops;
  // A house scoop alone can be paid for with anything.
  const single: Visit[] = first === HOUSE_FLAVOR
    ? INGREDIENTS.map(({ id }) => ({ pay: id, picks: [HOUSE_BUCKET] }))
    : [{ pay: first, picks: [PAID_BUCKET] }];
  const plans = visitPlans(scoops.slice(1)).flatMap(rest => single.map(visit => [visit, ...rest]));
  if (second && (first === HOUSE_FLAVOR) !== (second === HOUSE_FLAVOR)) {
    const visit: Visit = first === HOUSE_FLAVOR
      ? { pay: second, picks: [HOUSE_BUCKET, PAID_BUCKET] }
      : { pay: first, picks: [PAID_BUCKET, HOUSE_BUCKET] };
    plans.push(...visitPlans(scoops.slice(2)).map(rest => [visit, ...rest]));
  }
  return plans;
}

/** Whether `items` include all of `wanted` (counting repeats). */
export function holdsAll(items: readonly string[], wanted: readonly string[]): boolean {
  const left = [...items];
  return wanted.every(item => {
    const at = left.indexOf(item);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
}

/** One recipe for each cost, without those that cost another one's items and more. */
function cheapest(recipes: Iterable<Recipe>): Recipe[] {
  const byCost = new Map<string, Recipe>();
  for (const recipe of recipes) {
    const key = recipe.cost.join();
    if (!byCost.has(key)) byCost.set(key, recipe);
  }
  const kept: Recipe[] = [];
  for (const recipe of [...byCost.values()].sort((a, b) => a.cost.length - b.cost.length)) {
    if (!kept.some(k => holdsAll(recipe.cost, k.cost))) kept.push(recipe);
  }
  return kept;
}

let everyCone: Array<{ scoops: FlavorId[]; recipes: Recipe[] }> | null = null;

/** Every plain cone with its recipes, worked out once. */
function coneRecipes(): Array<{ scoops: FlavorId[]; recipes: Recipe[] }> {
  if (everyCone) return everyCone;
  let cones: FlavorId[][] = [[]];
  for (let i = 0; i < CONE_SLOTS; i++) cones = cones.flatMap(cone => FLAVORS.map(flavor => [...cone, flavor]));
  everyCone = cones.map(scoops => ({
    scoops,
    recipes: cheapest(visitPlans(scoops).map(visits => ({
      scoops, topping: null, visits, cost: visits.map(v => v.pay as string).sort()
    })))
  }));
  return everyCone;
}

const knownOrders = new Map<string, Recipe[]>();

/** The cheapest ways to fill `order`, one for each set of items it can cost. The generator asks for the same few often. */
export function recipesFor(order: IceCreamOrder): readonly Recipe[] {
  const key = JSON.stringify(order.rules);
  let recipes = knownOrders.get(key);
  if (!recipes) knownOrders.set(key, (recipes = findRecipes(order)));
  return recipes;
}

function findRecipes(order: IceCreamOrder): Recipe[] {
  // A topping nobody asks for only costs more.
  const topping = order.rules.find(rule => rule.type === 'require_topping')?.topping ?? null;
  const plain = cheapest(
    coneRecipes()
      .filter(({ scoops }) => evaluateCone({ scoops, topping }, order.rules, order.slots).ok)
      .flatMap(({ recipes }) => recipes)
  );
  return topping ? plain.map(r => ({ ...r, topping, cost: [...r.cost, topping].sort() })) : plain;
}
