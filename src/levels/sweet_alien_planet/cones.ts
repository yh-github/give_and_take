/**
 * Ingredients and cones as backpack items. A cone's item id lists its scoops from the bottom up
 * (`cone:strawberry+mint`), so a half-built cone is plain data like any other item: it takes a slot, is saved, undone
 * and traded without rules of its own.
 */
import type { ItemDefinition } from '../../types/index.ts';
import { evaluateCone, type ConeConstraint, type FlavorId } from './iceCreamLogic.ts';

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

/** The flavors of the Candy Meadow. The item id of an ingredient is its flavor. */
export const INGREDIENTS: ReadonlyArray<ItemDefinition & { id: FlavorId }> = [
  { id: 'strawberry', name: 'Strawberry', emoji: '🍓' },
  { id: 'vanilla', name: 'Vanilla', emoji: '🌼' },
  { id: 'chocolate', name: 'Chocolate', emoji: '🍫' },
  { id: 'mint', name: 'Mint', emoji: '🌿' }
];

const PREFIX = 'cone:';

export const isIngredient = (itemId: string): itemId is FlavorId => INGREDIENTS.some(i => i.id === itemId);

export const coneId = (scoops: readonly FlavorId[]): string => PREFIX + scoops.join('+');

/** The scoops of a cone from the bottom up, or `null` when the item is not a cone. */
export const scoopsOf = (itemId: string): FlavorId[] | null =>
  itemId.startsWith(PREFIX) ? (itemId.slice(PREFIX.length).split('+') as FlavorId[]) : null;

/** The cones in `inventory` with room for another scoop (one of each kind). */
export const unfinishedCones = (inventory: readonly string[]): string[] =>
  [...new Set(inventory)].filter(id => (scoopsOf(id)?.length ?? CONE_SLOTS) < CONE_SLOTS);

export const isFinishedCone = (itemId: string): boolean => scoopsOf(itemId)?.length === CONE_SLOTS;

export function coneFitsOrder(itemId: string, order: IceCreamOrder): boolean {
  const scoops = scoopsOf(itemId);
  return Boolean(scoops) && evaluateCone({ scoops: scoops! }, order.rules, order.slots).ok;
}

/** Every cone that can be built, as items. */
export function allCones(): Array<ItemDefinition & { scoops: FlavorId[] }> {
  let layer: FlavorId[][] = [[]];
  const cones: FlavorId[][] = [];
  for (let size = 1; size <= CONE_SLOTS; size++) {
    layer = layer.flatMap(below => INGREDIENTS.map(({ id }) => [...below, id]));
    cones.push(...layer);
  }
  return cones.map(scoops => ({ id: coneId(scoops), name: 'Ice cream cone', emoji: '🍦', scoops }));
}
