/**
 * Plans the whole game for "Show Solution": the certified solution as the list of player actions that wins it, with
 * the errands a player has to run on the way (a breath of air, a trip to the camp chest when the backpack is full).
 * Every action is tried on the live engine while planning, so whoever plays the list back only has to animate it.
 */
import { getCampChestConfig, isCampChestItem } from '../logic/campChest.ts';
import { isDivingLevel } from '../logic/underwater.ts';
import type { LevelDefinition, PuzzleData } from '../types/index.ts';
import { createGameStateWithLevel, stepWithLevel } from './kernel.ts';
import { isDrowning, solutionToActions, stepWithRefill } from './replay.ts';
import type { Action, GameState, InteractAction } from './types.ts';

/** A stretch of the plan: where it leads and the actions that lead there. */
interface Leg {
  state: GameState;
  actions: Action[];
}

/** Item types stashed at most on one trip to the chest. */
const MAX_STASHED = 4;

/** What `action` needs from the backpack. */
function itemsUsedBy(action: Action): string[] {
  if (action.type === 'interact') return (action as InteractAction).offer ?? [];
  if (action.type === 'boatTrade') return [String(action.reqItem)];
  if (action.type === 'placePortalStone') return [String(action.itemId)];
  return [];
}

/**
 * `action`, with a refill of air first if it takes one. `null` when it is refused, or when its loot would land on the
 * floor (unless `mayDrop`).
 */
function tryAction(level: LevelDefinition, state: GameState, action: Action, mayDrop = false): Leg | null {
  const { result, surfaced } = isDivingLevel(level)
    ? stepWithRefill(state, action, level)
    : { result: stepWithLevel(state, action, level), surfaced: null };
  if (result.rejected || isDrowning(result)) return null;
  if (!mayDrop && result.events.some(e => e.type === 'ItemsDropped')) return null;
  return { state: result.state, actions: [...(surfaced ? [{ type: 'swimToSurface' }] : []), action] };
}

function tryActions(level: LevelDefinition, start: GameState, actions: readonly Action[]): Leg | null {
  let leg: Leg = { state: start, actions: [] };
  for (const action of actions) {
    const next = tryAction(level, leg.state, action);
    if (!next) return null;
    leg = { state: next.state, actions: [...leg.actions, ...next.actions] };
  }
  return leg;
}

/**
 * Backpack items to leave in the chest, the least useful first: those needed last (or never again). The lanternfish
 * the hero sees by goes only when nothing else can.
 */
function stashOrder(state: GameState, keep: ReadonlySet<string>, upcoming: readonly Action[], light: string | null): string[] {
  const nextUse = (item: string) => {
    const at = upcoming.findIndex(a => itemsUsedBy(a).includes(item));
    return at < 0 ? Number.POSITIVE_INFINITY : at;
  };
  return Array.from(new Set(state.inventory))
    .filter(item => !keep.has(item))
    .map(item => ({ item, isLight: item === light, use: nextUse(item) }))
    .sort((a, b) => Number(a.isLight) - Number(b.isLight) || (a.use === b.use ? 0 : b.use - a.use))
    .map(({ item }) => item);
}

/** `action` after a trip to the camp chest: leave as little as it takes there, and fetch what the action needs. */
function tryViaChest(
  level: LevelDefinition,
  state: GameState,
  action: Action,
  upcoming: readonly Action[],
  light: string | null
): Leg | null {
  if (!getCampChestConfig(level).enabled) return null;
  const needed = new Set(itemsUsedBy(action));
  const order = stashOrder(state, needed, upcoming, light);
  const fetched = [...needed].filter(item => state.campItems.some(ci => isCampChestItem(level.id, ci) && ci.id === item));
  const atCamp = tryActions(level, state, [{ type: 'goToCamp', openChest: true }]);
  if (!atCamp) return null;
  for (let count = 0; count <= Math.min(MAX_STASHED, order.length); count++) {
    if (count === 0 && fetched.length === 0) continue;
    const errand: Action[] = [
      ...order.slice(0, count).map((itemId): Action => ({ type: 'chestStore', itemId, all: true })),
      ...fetched.map((itemId): Action => ({ type: 'chestTake', itemId, all: true })),
      action
    ];
    const leg = tryActions(level, atCamp.state, errand);
    if (leg) return { state: leg.state, actions: [...atCamp.actions, ...leg.actions] };
  }
  return null;
}

/** Plays `actions` from a fresh game with the errands they take, or `null` when they do not win. */
function plan(level: LevelDefinition, puzzle: PuzzleData, actions: readonly Action[], light: string | null): Action[] | null {
  let leg: Leg = { state: createGameStateWithLevel(level, puzzle), actions: [] };
  for (let i = 0; i < actions.length && leg.state.status === 'playing'; i++) {
    const next =
      tryAction(level, leg.state, actions[i]) ??
      tryViaChest(level, leg.state, actions[i], actions.slice(i + 1), light) ??
      tryAction(level, leg.state, actions[i], true);
    if (!next) return null;
    leg = { state: next.state, actions: [...leg.actions, ...next.actions] };
  }
  return leg.state.status === 'won' ? leg.actions : null;
}

/** A lanternfish caught before setting out, so the hero can see (Ship Wreck v2). */
export const LANTERNFISH = 'blowfish';

/**
 * The player's actions that win `puzzle`, or `null` when its solution cannot be played (it was not certified).
 * `lanternfishAt`: the hero first catches a lanternfish there to see by, if the solution leaves room to carry one.
 */
export function planWalkthrough(
  level: LevelDefinition,
  puzzle: PuzzleData,
  options: { lanternfishAt?: { x: number; y: number } } = {}
): Action[] | null {
  const solution = solutionToActions(level.id, puzzle);
  if (options.lanternfishAt && !(puzzle.startItems ?? []).includes(LANTERNFISH)) {
    const catchLight: Action = { type: 'catchFish', fishType: LANTERNFISH, ...options.lanternfishAt };
    const lit = plan(level, puzzle, [catchLight, ...solution], LANTERNFISH);
    if (lit) return lit;
  }
  return plan(level, puzzle, solution, null);
}
