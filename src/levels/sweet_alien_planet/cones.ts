/**
 * Ingredients, toppings and cones as backpack items. A cone's item id lists its scoops from the bottom up and its
 * topping (`cone:strawberry+mint+vanilla^cherry`), so a half-built cone is plain data like any other item: it takes a
 * slot, is saved, undone and traded without rules of its own.
 */
import type { ItemDefinition } from '../../types/index.ts';
import { evaluateCone, type ConeConstraint, type FlavorId, type ToppingId } from './iceCreamLogic.ts';

/** What an alien asks for: a cone of `slots` scoops that keeps every rule. */
export interface IceCreamOrder {
  slots: number;
  rules: ConeConstraint[];
  /** A finished cone that breaks a rule is eaten all the same, for nothing. Otherwise it is refused. */
  eatsWrongCones?: boolean;
  /** The bubble does not say which finished cones fit: the player checks the rules. */
  hidesVerdict?: boolean;
}

/** Scoops on a finished cone. */
export const CONE_SLOTS = 3;

/** The Ice Cream Girl always has it, so nobody trades it: it is the one flavor that is not an item. */
export const HOUSE_FLAVOR: FlavorId = 'vanilla';

/** The flavors to pay with. The item id of an ingredient is its flavor. */
export const INGREDIENTS: ReadonlyArray<ItemDefinition & { id: FlavorId }> = [
  { id: 'strawberry', name: 'Strawberry', emoji: '🍓' },
  { id: 'chocolate', name: 'Chocolate', emoji: '🍫' },
  { id: 'mint', name: 'Mint', emoji: '🌿' },
  { id: 'blueberry', name: 'Blueberry', emoji: '🫐' }
];

/** Go on a finished cone. The item id is the topping. */
export const TOPPINGS: ReadonlyArray<ItemDefinition & { id: ToppingId }> = [
  { id: 'cherry', name: 'Cherry', emoji: '🍒' },
  { id: 'sprinkles', name: 'Sprinkles', emoji: '🎉' }
];

const PREFIX = 'cone:';
const TOPPING_MARK = '^';

export const isIngredient = (itemId: string): itemId is FlavorId => INGREDIENTS.some(i => i.id === itemId);
export const isTopping = (itemId: string): itemId is ToppingId => TOPPINGS.some(t => t.id === itemId);

export const coneId = (scoops: readonly FlavorId[], topping: ToppingId | null = null): string =>
  PREFIX + scoops.join('+') + (topping ? TOPPING_MARK + topping : '');

/** The scoops of a cone from the bottom up, or `null` when the item is not a cone. */
export const scoopsOf = (itemId: string): FlavorId[] | null =>
  itemId.startsWith(PREFIX) ? (itemId.slice(PREFIX.length).split(TOPPING_MARK)[0].split('+') as FlavorId[]) : null;

export const toppingOf = (itemId: string): ToppingId | null =>
  scoopsOf(itemId) ? ((itemId.split(TOPPING_MARK)[1] as ToppingId | undefined) ?? null) : null;

/** The cones in `inventory` with room for another scoop (one of each kind). */
export const unfinishedCones = (inventory: readonly string[]): string[] =>
  [...new Set(inventory)].filter(id => (scoopsOf(id)?.length ?? CONE_SLOTS) < CONE_SLOTS);

export const isFinishedCone = (itemId: string): boolean => scoopsOf(itemId)?.length === CONE_SLOTS;

/** The finished cones in `inventory` without a topping (one of each kind). */
export const plainCones = (inventory: readonly string[]): string[] =>
  [...new Set(inventory)].filter(id => isFinishedCone(id) && !toppingOf(id));

export function coneFitsOrder(itemId: string, order: IceCreamOrder): boolean {
  const scoops = scoopsOf(itemId);
  return Boolean(scoops) && evaluateCone({ scoops: scoops!, topping: toppingOf(itemId) }, order.rules, order.slots).ok;
}

/** Every cone that can be built, as items. */
export function allCones(): Array<ItemDefinition & { scoops: FlavorId[] }> {
  const flavors: FlavorId[] = [HOUSE_FLAVOR, ...INGREDIENTS.map(i => i.id)];
  const asItem = (scoops: FlavorId[], topping: ToppingId | null = null) =>
    ({ id: coneId(scoops, topping), name: 'Ice cream cone', emoji: '🍦', scoops });
  let layer: FlavorId[][] = [[]];
  const cones: Array<ItemDefinition & { scoops: FlavorId[] }> = [];
  for (let size = 1; size <= CONE_SLOTS; size++) {
    layer = layer.flatMap(below => flavors.map(flavor => [...below, flavor]));
    cones.push(...layer.map(scoops => asItem(scoops)));
  }
  return [...cones, ...layer.flatMap(scoops => TOPPINGS.map(t => asItem(scoops, t.id)))];
}
