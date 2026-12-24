/**
 * Sweet Alien Planet: a trade puzzle where some aliens want a cone. The Ice Cream Girl takes an ingredient for a pick
 * from her shuffled buckets, puts a topping on a finished cone, and eats finished cones nobody wants.
 *
 * Ingredients run out, so they can be spent on the wrong alien. On Easy they grow on patches that never run out, and a
 * fed alien stops guarding its patch.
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
  isTopping,
  plainCones,
  scoopsOf,
  unfinishedCones,
  type IceCreamOrder
} from './cones.ts';
import { CUSTOMER_IDS, lookOf, TRADERS } from './data.ts';
import type { ToppingId } from './iceCreamLogic.ts';
import {
  advanceMixing,
  createScoopShuffle,
  finishMixing,
  shuffleOf,
  startMixing,
  type ScoopShuffle,
  type ShuffleSettings
} from './scoopShuffleEngine.ts';

/** What an entity does on this planet (its `role` in the puzzle; aliens with an `order` have none). */
export type SweetAlienRole = 'patch' | 'girl';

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

const hasRoomForNewCone = (inventory: readonly string[]) => new Set(inventory).size < MAX_UNIQUE_ITEMS;

const without = (inventory: readonly string[], itemId: string): string[] => {
  const at = inventory.indexOf(itemId);
  return at < 0 ? [...inventory] : [...inventory.slice(0, at), ...inventory.slice(at + 1)];
};

/** The cone a topping goes on: the one held out, else the first plain one. */
const coneToTop = (inventory: readonly string[], selection: readonly string[]): string | null => {
  const plain = plainCones(inventory);
  return plain.find(id => selection.includes(id)) ?? plain[0] ?? null;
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
  minSaveVersion: 5,

  initLevelState: (_puzzle, _level, init) => ({
    shuffle: init.shuffle ?? null,
    wrongCones: init.wrongCones ?? {}
  }),

  canInteract(state, entity) {
    if (shuffleOf(state)) return { reason: 'on_cooldown', entityId: entity.id };
    const guard = guardOf(entity, state.defeated);
    return guard ? { reason: 'zone_locked', entityId: guard } : null;
  },

  tradeTerms(state, entity, selection) {
    const held = [...new Set(state.inventory)];
    const order = orderOf(entity);
    const terms = (accepted: string[]) =>
      ({ requires: accepted.length > 0 ? accepted : NOTHING_FITS, reqType: 'OR' as const });
    // The first item on the list that is offered is the one taken.
    if (order) {
      const fits = held.filter(id => coneFitsOrder(id, order));
      const wrong = order.eatsWrongCones ? held.filter(id => isFinishedCone(id) && !fits.includes(id)) : [];
      const isWasted = !fits.some(id => selection.includes(id)) && wrong.some(id => selection.includes(id));
      return { ...terms([...fits, ...wrong]), ...(isWasted ? { reward: null } : {}) };
    }
    if (roleOf(entity) === 'girl') {
      return terms([
        ...held.filter(isIngredient),
        ...(plainCones(state.inventory).length > 0 ? held.filter(isTopping) : []),
        ...held.filter(isFinishedCone)
      ]);
    }
    return null;
  },

  // Orders can be read from anywhere.
  allowsFreeInspect: () => true,

  beforeTrade({ state, entity, selection }) {
    if (roleOf(entity) !== 'girl') return null;
    const taken = (entity.requires ?? []).find(id => selection.includes(id));
    if (!taken) return null;
    const left = without(state.inventory, taken);
    const target = isTopping(taken) ? coneToTop(left, selection) : null;
    const fits = target
      ? new Set([...without(left, target), coneId(scoopsOf(target)!, taken as ToppingId)]).size <= MAX_UNIQUE_ITEMS
      : !isIngredient(taken) || unfinishedCones(left).length > 0 || hasRoomForNewCone(left);
    return fits ? null : { reason: 'inventory_full', entityId: entity.id };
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
    if (isTopping(taken)) {
      const plain = coneToTop(state.inventory, selection)!;
      const topped = coneId(scoopsOf(plain)!, taken);
      state.inventory = [...without(state.inventory, plain), topped];
      events.push({ type: 'ItemsConsumed', entityId: entity.id, items: [plain] });
      events.push({ type: 'ItemsGranted', entityId: entity.id, item: topped, count: 1 });
      return;
    }
    // Any finished cone nobody wants.
    if (!isIngredient(taken)) return;
    const unfinished = unfinishedCones(state.inventory);
    const { shuffle, rng } = createScoopShuffle(state.rng, {
      paid: taken,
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

  /** A visit to the Ice Cream Girl goes on until she has given the scoops. */
  expandSolutionStep: (actions, _entity, { picks }) =>
    picks
      ? [
          ...actions,
          { type: 'skipMix' },
          ...picks.map(bucketId => ({ type: 'pickScoop', bucketId })),
          { type: 'leaveShuffle' }
        ]
      : actions,

  entityView: {
    // Fed aliens stay in full color.
    persistentPresetIds: CUSTOMER_IDS,
    // Beside the big sprites, not behind them, and out of the water.
    guardedRewardOffsetIds: Object.fromEntries(TRADERS.map(({ id, at }) => [
      id, `relative ${lookOf(id) === 'water_alien' ? '-top-[34px]' : 'top-[26px]'} ${at.x > 50 ? 'right-[24px]' : 'left-[24px]'}`
    ])),
    fullBagTip: { icon: '😋', dictKey: 'inventoryFullTipTrash' }
  }
};

