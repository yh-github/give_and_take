/**
 * The level as a trade puzzle, with the Ice Cream Girl's shuffles left out: a cone is a choice between sets of items
 * (`recipes.ts`), handed over in one move. Small enough to search completely, so the generator can tell the shortest
 * way to win and how easily a careless player runs out. Pure.
 *
 * The backpack is one number, five bits for each kind of item (the top one spare, to compare all of them at once),
 * because the generator goes through thousands of states for each puzzle it tries.
 */
import { MAX_UNIQUE_ITEMS } from '../../constants.ts';
import type { RNG } from '../../logic/rng.ts';
import type { PuzzleEntity } from '../../types/index.ts';
import { INGREDIENTS, TOPPINGS, type IceCreamOrder } from './cones.ts';
import { recipesFor, type Recipe } from './recipes.ts';

const ITEM_IDS: readonly string[] = [...INGREDIENTS, ...TOPPINGS].map(i => i.id);
const BITS = 5;
const MAX_COUNT = (1 << (BITS - 1)) - 1;
const SPARE_BITS = ITEM_IDS.reduce((bits, _, i) => bits | (1 << (i * BITS + BITS - 1)), 0);

const unitOf = (itemId: string): number => {
  const i = ITEM_IDS.indexOf(itemId);
  if (i < 0) throw new Error(`Not a trade item: ${itemId}`);
  return 1 << (i * BITS);
};
const pack = (items: readonly string[]): number => items.reduce((sum, item) => sum + unitOf(item), 0);
const holds = (bag: number, cost: number): boolean => (((bag | SPARE_BITS) - cost) & SPARE_BITS) === SPARE_BITS;

function kindsIn(bag: number): number {
  let kinds = 0;
  for (let rest = bag; rest > 0; rest >>>= BITS) if (rest & MAX_COUNT) kinds++;
  return kinds;
}

export interface TradeMove {
  entityId: string;
  /** The cone to build for it, when it wants one. */
  recipe?: Recipe;
}

/** One way to deal with a party. */
interface Option {
  move: TradeMove;
  cost: number;
  /** What the visits to the Ice Cream Girl take, in order. */
  payments: number[];
}

interface Party {
  id: string;
  isFree: boolean;
  gain: number;
  gainUnit: number;
  options: Option[];
}

export interface TradeGame {
  parties: Party[];
  goalAt: number;
}

export function tradeGameOf(entities: readonly PuzzleEntity[], goalId: string): TradeGame {
  const parties = entities
    .filter(e => e.order || e.requires?.length || (e.isPreset && e.reward))
    .map((e): Party => ({
      id: e.id,
      isFree: Boolean(e.isPreset),
      gainUnit: e.reward ? unitOf(e.reward) : 0,
      gain: e.reward ? unitOf(e.reward) * (e.rewardCount ?? 1) : 0,
      options: e.order
        ? recipesFor(e.order as IceCreamOrder).map(recipe => ({
            move: { entityId: e.id, recipe }, cost: pack(recipe.cost), payments: recipe.visits.map(v => unitOf(v.pay))
          }))
        : [{ move: { entityId: e.id }, cost: pack(e.requires ?? []), payments: [] }]
    }));
  return { parties, goalAt: parties.findIndex(p => p.id === goalId) };
}

/** The backpack after dealing with `party`, or -1 when that cannot be done. */
function bagAfter(bag: number, party: Party, { cost, payments }: Option): number {
  if (!holds(bag, cost)) return -1;
  // The cone needs a slot from the first visit on.
  let left = bag;
  for (const paid of payments) {
    left -= paid;
    if (kindsIn(left) >= MAX_UNIQUE_ITEMS) return -1;
  }
  const kept = bag - cost;
  if (!party.gain) return kept;
  const inBag = Math.floor(kept / party.gainUnit) & MAX_COUNT;
  const gained = party.gain / party.gainUnit;
  const next = kept + party.gain;
  return inBag + gained > MAX_COUNT || kindsIn(next) > MAX_UNIQUE_ITEMS ? -1 : next;
}

/** The way to win with the fewest trades (picking things up is not a trade), or `null`. */
export function findPlan(game: TradeGame, maxStates = 12000): TradeMove[] | null {
  interface Node { bag: number; done: number; move: TradeMove | null; from: Node | null }
  const seen = new Set<number>();
  const isNew = (bag: number, done: number): boolean => {
    const key = done * 2 ** (ITEM_IDS.length * BITS) + bag;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  isNew(0, 0);
  let layer: Node[] = [{ bag: 0, done: 0, move: null, from: null }];
  while (layer.length > 0 && seen.size < maxStates) {
    const trades: Node[] = [];
    const found = (node: Node): TradeMove[] => {
      const path: TradeMove[] = [];
      for (let at: Node | null = node; at?.move; at = at.from) path.unshift(at.move);
      return path;
    };
    // Pick-ups join the layer being read. Trades open the next one, once every state of this layer is known.
    for (let i = 0; i < layer.length; i++) {
      const node = layer[i];
      for (const [p, party] of game.parties.entries()) {
        if (!party.isFree || node.done & (1 << p)) continue;
        const bag = bagAfter(node.bag, party, party.options[0]);
        const done = node.done | (1 << p);
        if (bag >= 0 && isNew(bag, done)) layer.push({ bag, done, move: party.options[0].move, from: node });
      }
    }
    for (const node of layer) {
      for (const [p, party] of game.parties.entries()) {
        if (party.isFree || node.done & (1 << p)) continue;
        for (const option of party.options) {
          const bag = bagAfter(node.bag, party, option);
          if (bag < 0) continue;
          const next: Node = { bag, done: node.done | (1 << p), move: option.move, from: node };
          if (p === game.goalAt) return found(next);
          if (isNew(next.bag, next.done)) trades.push(next);
        }
      }
    }
    layer = trades;
  }
  return null;
}

/** How many of `plays` careless games (always any trade that can be made) run out before the exit. */
export function countLostPlays(game: TradeGame, rng: RNG, plays: number): number {
  let lost = 0;
  for (let i = 0; i < plays; i++) {
    let bag = 0;
    let done = 0;
    while (!(done & (1 << game.goalAt))) {
      const ways: Array<{ p: number; bags: number[] }> = [];
      for (const [p, party] of game.parties.entries()) {
        if (done & (1 << p)) continue;
        const bags = party.options.map(option => bagAfter(bag, party, option)).filter(next => next >= 0);
        if (bags.length > 0) ways.push({ p, bags });
      }
      if (ways.length === 0) {
        lost++;
        break;
      }
      // An alien with many acceptable cones is no more likely to be next than one with a single one.
      const { p, bags } = ways[Math.floor(rng() * ways.length)];
      bag = bags[Math.floor(rng() * bags.length)];
      done |= 1 << p;
    }
  }
  return lost;
}
