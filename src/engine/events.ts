/**
 * Selectors over a step's events (used by the View's event player and by tests).
 */
import type { EngineEvent, EngineEventType, GameState, HeroPos, StepResult } from './types.ts';

export type EngineEventOf<T extends EngineEventType> = Extract<EngineEvent, { type: T }>;

/** Where something carried the hero in this step, if anything did. */
export function carriedTo(result: Pick<StepResult, 'events'>): HeroPos | null {
  let to: HeroPos | null = null;
  for (const event of result.events) if (event.type === 'HeroMoved' && event.isCarried) to = event.to;
  return to;
}

/** The first event of `type` (optionally matching `where`) in `result`. */
export function findEngineEvent<T extends EngineEventType>(
  result: Pick<StepResult, 'events'>,
  type: T,
  where?: (event: EngineEventOf<T>) => boolean
): EngineEventOf<T> | undefined {
  for (const event of result.events) {
    if (event.type === type && (!where || where(event as EngineEventOf<T>))) return event as EngineEventOf<T>;
  }
  return undefined;
}

/**
 * Events that change the backpack, the world/chest items, the defeated set or the open zones. Replaying them
 * in order over the state before a step gives that step's result for those fields, which is how the View
 * shows a step piece by piece while it animates (`applyEngineEvent`).
 */
export function changesItemsOrProgress(event: EngineEvent): boolean {
  switch (event.type) {
    case 'ItemsConsumed':
    case 'ItemsGranted':
    case 'ItemsDropped':
    case 'ItemsReleased':
    case 'ItemsCollected':
    case 'EntityDefeated':
    case 'DefeatsRevoked':
    case 'TreasureHoardCollected':
    case 'ZoneUnlocked':
      return true;
    default:
      return false;
  }
}

function removeFirst(items: readonly string[], item: string, count: number): string[] {
  let left = count;
  return items.filter(id => {
    if (id === item && left > 0) {
      left -= 1;
      return false;
    }
    return true;
  });
}

/**
 * `state` with one event's effect on the backpack, world/chest items, defeated set and zones applied
 * (other fields are left alone). Never mutates `state`.
 */
export function applyEngineEvent(state: GameState, event: EngineEvent): GameState {
  switch (event.type) {
    case 'ItemsConsumed': {
      let inventory = [...state.inventory];
      for (const item of event.items) inventory = removeFirst(inventory, item, 1);
      return { ...state, inventory };
    }
    case 'ItemsGranted':
      return { ...state, inventory: [...state.inventory, ...Array.from({ length: event.count }, () => event.item)] };
    case 'ItemsDropped':
      return { ...state, campItems: [...state.campItems, ...event.items] };
    case 'ItemsReleased':
      return {
        ...state,
        inventory: removeFirst(state.inventory, event.item, event.count),
        campItems: [...state.campItems, ...event.items]
      };
    case 'ItemsCollected': {
      const uids = new Set(event.uids);
      return {
        ...state,
        inventory: [...state.inventory, ...Array.from({ length: event.count }, () => event.item)],
        campItems: state.campItems.filter(ci => !uids.has(ci.uid))
      };
    }
    case 'EntityDefeated':
      return state.defeated.includes(event.token) ? state : { ...state, defeated: [...state.defeated, event.token] };
    case 'DefeatsRevoked': {
      const revoked = new Set(event.tokens);
      return { ...state, defeated: state.defeated.filter(id => !revoked.has(id)) };
    }
    case 'TreasureHoardCollected':
      return { ...state, defeated: [...state.defeated, ...event.entityIds] };
    case 'ZoneUnlocked':
      return state.unlockedZones.includes(event.zone) ? state : { ...state, unlockedZones: [...state.unlockedZones, event.zone] };
    default:
      return state;
  }
}

export function hasEngineEvent<T extends EngineEventType>(
  result: Pick<StepResult, 'events'>,
  type: T,
  where?: (event: EngineEventOf<T>) => boolean
): boolean {
  return findEngineEvent(result, type, where) !== undefined;
}
