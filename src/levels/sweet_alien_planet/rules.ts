/**
 * Sweet Alien Planet, Candy Meadow: pay the Ice Cream Girl with an ingredient, pick scoops from her shuffled buckets,
 * and feed the aliens the cones they ask for. A fed alien stops guarding its patch, which opens a new flavor.
 *
 * Nothing runs out (patches regrow, the Splitter eats any mistake), so there are no dead ends.
 */
import { MAX_UNIQUE_ITEMS } from '../../constants.ts';
import { copyState, rejectWith, unchanged } from '../../engine/results.ts';
import type { Action, ActionHandler, EngineEvent, GameState, LevelRules, StepResult } from '../../engine/types.ts';
import type { PuzzleEntity } from '../../types/index.ts';
import {
  coneFitsOrder,
  coneId,
  isFinishedCone,
  isIngredient,
  scoopsOf,
  unfinishedCones,
  type IceCreamOrder
} from './cones.ts';
import type { FlavorId } from './iceCreamLogic.ts';
import {
  advanceMixing,
  createScoopShuffle,
  finishMixing,
  PAID_BUCKET,
  shuffleOf,
  startMixing,
  type ScoopShuffle,
  type ShuffleSettings
} from './scoopShuffleEngine.ts';

/** What an entity does on this planet (its `role` in the puzzle; aliens with an `order` have none). */
export type SweetAlienRole = 'patch' | 'girl' | 'trash';

const roleOf = (entity: PuzzleEntity) => entity.role as SweetAlienRole | undefined;
const orderOf = (entity: PuzzleEntity) => entity.order as IceCreamOrder | undefined;

/** Asked for when nothing in the backpack will do; no such item exists. */
const NOTHING_FITS = ['fitting_cone'];

/** The last wrong cone each alien ate, until it gets a right one. */
const wrongConesOf = (state: GameState): Record<string, string> =>
  (state.levelState.wrongCones as Record<string, string> | undefined) ?? {};

/** The alien that still guards this patch, if any. */
export const guardOf = (entity: PuzzleEntity, defeated: readonly string[]): string | null => {
  const guard = entity.guardedBy as string | undefined;
  return guard && !defeated.includes(guard) ? guard : null;
};

/** The flavors whose patches are open. */
function openFlavors(state: GameState): FlavorId[] {
  return state.puzzle.puzzleEntities
    .filter(e => roleOf(e) === 'patch' && !guardOf(e, state.defeated))
    .map(e => e.reward as FlavorId);
}

const hasRoomForNewCone = (inventory: readonly string[]) => new Set(inventory).size < MAX_UNIQUE_ITEMS;

const without = (inventory: readonly string[], itemId: string): string[] => {
  const at = inventory.indexOf(itemId);
  return at < 0 ? [...inventory] : [...inventory.slice(0, at), ...inventory.slice(at + 1)];
};

/** A cone the next scoop can go on: one of the unfinished ones, or a new one if there is a slot for it. */
const canBuildOn = (state: GameState, target: string | null): boolean =>
  target === null ? hasRoomForNewCone(state.inventory) : unfinishedCones(state.inventory).includes(target);

const canOpen = (state: GameState, shuffle: ScoopShuffle, bucketId: string): boolean =>
  shuffle.phase === 'pick' &&
  shuffle.picksLeft > 0 &&
  shuffle.slotOrder.includes(bucketId) &&
  !shuffle.opened.includes(bucketId) &&
  canBuildOn(state, shuffle.coneId);

const withShuffle = (state: GameState, shuffle: ScoopShuffle | null): GameState => ({
  ...state,
  levelState: { ...state.levelState, shuffle }
});

/** An action on the running shuffle. None is an undo step: a bucket cannot be closed again. */
const onShuffle =
  (play: (state: GameState, shuffle: ScoopShuffle, action: Action) => StepResult | null): ActionHandler =>
  (state, action) => {
    const shuffle = shuffleOf(state);
    return (shuffle && play(state, shuffle, action)) ?? rejectWith(state, 'unsupported');
  };

const pickScoop = onShuffle((state, shuffle, action) => {
  const bucketId = String((action as { bucketId?: unknown }).bucketId);
  if (!canOpen(state, shuffle, bucketId)) return null;
  const { flavor } = shuffle.buckets.find(b => b.id === bucketId)!;
  const opened: ScoopShuffle = {
    ...shuffle,
    picksLeft: shuffle.picksLeft - 1,
    opened: [...shuffle.opened, bucketId]
  };
  if (flavor === null) {
    const empty: EngineEvent = { type: 'LevelEvent', name: 'emptyBucketOpened', data: { bucketId } };
    return { state: withShuffle(state, opened), events: [empty], undoable: false };
  }
  const cone = coneId([...(shuffle.coneId ? scoopsOf(shuffle.coneId)! : []), flavor]);
  const s = copyState(state);
  const events: EngineEvent[] = [];
  if (shuffle.coneId) {
    s.inventory = without(s.inventory, shuffle.coneId);
    events.push({ type: 'ItemsConsumed', entityId: bucketId, items: [shuffle.coneId] });
  }
  s.inventory.push(cone);
  events.push({ type: 'ItemsGranted', entityId: bucketId, item: cone, count: 1 });
  events.push({ type: 'LevelEvent', name: 'scoopPicked', data: { bucketId, flavor } });
  s.levelState.shuffle = { ...opened, coneId: cone } satisfies ScoopShuffle;
  return { state: s, events, undoable: false };
});

export const sweetAlienPlanetRules: LevelRules = {
  id: 'sweet_alien_planet',
  minSaveVersion: 4,

  initLevelState: (_puzzle, _level, init) => ({
    shuffle: init.shuffle ?? null,
    wrongCones: init.wrongCones ?? {}
  }),

  canInteract(state, entity) {
    if (shuffleOf(state)) return { reason: 'on_cooldown', entityId: entity.id };
    const guard = guardOf(entity, state.defeated);
    return guard ? { reason: 'zone_locked', entityId: guard } : null;
  },

  tradeTerms(state, entity) {
    const held = [...new Set(state.inventory)];
    const order = orderOf(entity);
    let accepted: string[];
    if (order) {
      // The first one offered is taken, so a cone that fits goes before one that is only eaten.
      const fits = held.filter(id => coneFitsOrder(id, order));
      const wrong = order.eatsWrongCones ? held.filter(id => isFinishedCone(id) && !fits.includes(id)) : [];
      accepted = [...fits, ...wrong];
    } else if (roleOf(entity) === 'girl') accepted = held.filter(isIngredient);
    else if (roleOf(entity) === 'trash') accepted = held;
    else return null;
    return { requires: accepted.length > 0 ? accepted : NOTHING_FITS, reqType: 'OR' };
  },

  // Orders can be read from anywhere.
  allowsFreeInspect: () => true,

  beforeTrade({ state, entity, selection }) {
    if (roleOf(entity) !== 'girl') return null;
    // The trade takes the first item held that was offered.
    const paid = state.inventory.find(id => isIngredient(id) && selection.includes(id));
    const left = paid ? without(state.inventory, paid) : state.inventory;
    return unfinishedCones(left).length > 0 || hasRoomForNewCone(left)
      ? null
      : { reason: 'inventory_full', entityId: entity.id };
  },

  onTradeAccepted({ state, entity, selection, events }) {
    const consumed = events.find(e => e.type === 'ItemsConsumed');
    const taken = consumed?.type === 'ItemsConsumed' ? consumed.items[0] : selection[0];
    const order = orderOf(entity);
    if (order) {
      const { [entity.id]: _before, ...wrongCones } = wrongConesOf(state);
      const isWrong = !coneFitsOrder(taken, order);
      state.levelState.wrongCones = isWrong ? { ...wrongCones, [entity.id]: taken } : wrongCones;
      if (isWrong) events.push({ type: 'LevelEvent', name: 'wrongConeEaten', entityId: entity.id });
      return;
    }
    if (roleOf(entity) !== 'girl') return;
    const paid = taken as FlavorId;
    const unfinished = unfinishedCones(state.inventory);
    const { shuffle, rng } = createScoopShuffle(state.rng, {
      paid,
      flavors: openFlavors(state),
      settings: entity.shuffle as unknown as ShuffleSettings,
      // The cone the player held out, else the one being built.
      coneId: selection.find(id => unfinished.includes(id)) ?? unfinished[0] ?? null
    });
    state.rng = rng;
    state.levelState.shuffle = shuffle;
    events.push({ type: 'LevelEvent', name: 'shuffleStarted', entityId: entity.id });
  },

  // A wrong cone is eaten, but the alien still waits for the right one.
  keepsEntityAfterTrade: (state, entity) => entity.id in wrongConesOf(state),
  isVictory: (state, entity, defaultWin) => defaultWin && !(entity.id in wrongConesOf(state)),
  dislikedItem: (state, entity) => wrongConesOf(state)[entity.id] ?? null,

  actions: {
    startMix: onShuffle((state, shuffle) =>
      shuffle.phase === 'peek' ? unchanged(withShuffle(state, startMixing(shuffle, state.clockMs))) : null
    ),
    skipMix: onShuffle((state, shuffle) =>
      shuffle.phase === 'pick' ? null : unchanged(withShuffle(state, finishMixing(shuffle)))
    ),
    chooseCone: onShuffle((state, shuffle, action) => {
      const target = ((action as { coneId?: string | null }).coneId ?? null);
      return canBuildOn(state, target) ? unchanged(withShuffle(state, { ...shuffle, coneId: target })) : null;
    }),
    pickScoop,
    leaveShuffle: onShuffle((state, shuffle) => (shuffle.phase === 'pick' ? unchanged(withShuffle(state, null)) : null))
  },

  legalActions(state) {
    const shuffle = shuffleOf(state);
    if (!shuffle) return [];
    if (shuffle.phase !== 'pick') {
      return [...(shuffle.phase === 'peek' ? [{ type: 'startMix' }] : []), { type: 'skipMix' }];
    }
    const targets = [null, ...unfinishedCones(state.inventory)].filter(
      target => target !== shuffle.coneId && shuffle.picksLeft > 0 && canBuildOn(state, target)
    );
    return [
      ...shuffle.slotOrder.filter(id => canOpen(state, shuffle, id)).map(bucketId => ({ type: 'pickScoop', bucketId })),
      ...targets.map(target => ({ type: 'chooseCone', coneId: target })),
      { type: 'leaveShuffle' }
    ];
  },

  tick(state) {
    const shuffle = shuffleOf(state);
    const next = shuffle && advanceMixing(shuffle, state.clockMs);
    return unchanged(next === shuffle ? state : withShuffle(state, next));
  },

  // Undo gives the ingredient back, but the dice stay rolled: the same buckets would no longer be a secret.
  resumeUndone: (restored, current) => ({ ...restored, rng: current.rng }),

  /** The certified solution pays for each scoop and opens the bucket it paid for. */
  expandSolutionStep: (actions, entity) =>
    roleOf(entity) === 'girl'
      ? [...actions, { type: 'skipMix' }, { type: 'pickScoop', bucketId: PAID_BUCKET }, { type: 'leaveShuffle' }]
      : actions,

  entityView: {
    // Fed aliens stay in full color.
    persistentPresetIds: ['common_alien', 'water_alien', 'spirits_alien'],
    fullBagTip: { icon: '🗑️', dictKey: 'inventoryFullTipTrash' }
  }
};

