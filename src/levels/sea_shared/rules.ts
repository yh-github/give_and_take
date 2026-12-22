/**
 * Sea levels' engine rules (Under the Sea, Ship Wreck, Ship Wreck v2), docs/HEADLESS_ENGINE_PLAN.md §2.4:
 * open water (no zone gates), air (`air.ts`: every swim costs air, refills at the surface / air pockets / vents,
 * drowning), the Sea Witch transformation, Ship Wreck air pockets, the dolphin shuttle, roaming boats, fish
 * schools and kelp (`catchFish`), sand mounds (core crates), and the Giant Octopus approach.
 *
 * Module state (`levelState`): `air`, `outOfAir` (the drowning modal), `hasUnlockedMerman`, `hasDeepTreasure`,
 * the strongroom's `strongroomClicks`, and the time-based `dolphin` / `boats` (`sea_shared/time.ts`) and `fish`
 * (`sea_shared/fish.ts`), advanced by `tick`.
 */
import { MAX_UNIQUE_ITEMS, SURFACING_REVERTS_MERMAN } from '../../constants.ts';
import { copyState, declareVictory, nextUid, rejectWith, unchanged } from '../../engine/results.ts';
import type {
  Action,
  ActionContext,
  ActionHandler,
  EngineEvent,
  GameState,
  HeroPos,
  InteractAction,
  InteractContext,
  LegalActionsOptions,
  LevelAction,
  LevelRules,
  Rejection,
  StepOptions,
  StepResult
} from '../../engine/types.ts';
import { uniqueCount } from '../../logic/navigation.ts';
import { canFitInInventory, consumeRequiredItems } from '../../logic/rules.ts';
import {
  computeSeabedSinkPos,
  getMaxAir,
  getOutOfAirDropBounds,
  isAtAirRefillZone,
  isFishItem,
  isFloatingUnderwaterItem,
  isShipwreckAirPocketPos,
  resolveOutOfAirDrop,
  shouldRefillAirOnTrade
} from '../../logic/underwater.ts';
import type { CampItemState, LevelDefinition, Point2D, PuzzleEntity } from '../../types/index.ts';
import { SHIPWRECK_V2_CHEST_POS } from '../shipwreck_v2/geometry.ts';
import { MAROONED_SPIRIT_ID, SEA_CONFIGS, type SeaVariant } from './config.ts';
import { arrivesOnLastBreath, chargeAir, drowningReturnPos, type AirChargeResult, type OutOfAirPending } from './air.ts';
import { SCHOOL_FISH_ID, chaseFish, endChase, flushKelp, startleFishNear, withoutFish } from './fish.ts';
import {
  boatXAt,
  boatsOf,
  findBoat,
  initialSeaTimeState,
  resumeSavedSea,
  resumeUndoneSea,
  seaTick,
  sendDolphinUp,
  startDolphinRide
} from './time.ts';

export const SEA_WITCH_ID = 'sea_witch';
export const DOLPHIN_ID = 'dolphin_1';
export const GIANT_OCTOPUS_ID = 'giant_octopus';
export { MAROONED_SPIRIT_ID };
/** Where the hero stops in front of the Giant Octopus (its body fills the wreck's mouth). */
export const GIANT_OCTOPUS_APPROACH = { x: 54, y: 89 } as const;
/** Where a school fish is caught when the action does not say (open water, below the surface). */
export const DEFAULT_FISH_DEPTH = 30;

const isMerman = (state: GameState) => state.hero.form === 'merman';
const flag = (state: GameState, key: string) => Boolean(state.levelState[key]);

function findSeaWitch(state: GameState, entityById?: ReadonlyMap<string, PuzzleEntity>): PuzzleEntity | undefined {
  return entityById ? entityById.get(SEA_WITCH_ID) : state.puzzle.puzzleEntities.find(e => e.id === SEA_WITCH_ID);
}

function usesLegacyReturnTrip(
  state: GameState,
  level: LevelDefinition,
  entityById?: ReadonlyMap<string, PuzzleEntity>
): boolean {
  const hasTransformation = Boolean(level.mechanics.hasTransformation);
  const startsTransformed = Boolean(level.mechanics.startsTransformed);
  if (!hasTransformation || startsTransformed) return false;
  if (state.puzzle.goalEntityId !== GIANT_OCTOPUS_ID) return true;
  const witch = findSeaWitch(state, entityById);
  return Boolean(Array.isArray(witch?.returnRequires) && witch!.returnRequires!.length > 0);
}

function isKrakenMermanGoal(
  state: GameState,
  level: LevelDefinition,
  entityById?: ReadonlyMap<string, PuzzleEntity>
): boolean {
  return Boolean(
    level.mechanics.hasTransformation &&
      !level.mechanics.startsTransformed &&
      state.puzzle.goalEntityId === GIANT_OCTOPUS_ID &&
      !usesLegacyReturnTrip(state, level, entityById)
  );
}

/** Entity ids used in events for things that are not puzzle entities. */
export { SCHOOL_FISH_ID };
export const BOAT_ID = 'boat';

// ─── Air state ──────────────────────────────────────────────────────────────────

/** The hero's air (the max when the level state has none yet). */
export function airOf(state: GameState, level: Pick<LevelDefinition, 'mechanics'>): number {
  const air = state.levelState.air;
  return typeof air === 'number' ? air : getMaxAir(level);
}

/** The drowning modal waiting for `confirmOutOfAir`, if any. */
export function outOfAirOf(state: GameState): OutOfAirPending | null {
  const pending = state.levelState.outOfAir as OutOfAirPending | null | undefined;
  return pending ?? null;
}

function campPosOf(state: GameState, level: LevelDefinition): Point2D {
  return state.puzzle.geometry?.campPos || level.campPos;
}

/** `result` with an air charge applied to its state (copied if it is still the state before the action). */
function withAir(
  before: GameState,
  result: StepResult,
  level: LevelDefinition,
  charge: AirChargeResult,
  variant: SeaVariant
): StepResult {
  const from = airOf(before, level);
  const touchesForm = charge.surfaced && SURFACING_REVERTS_MERMAN && variant === 'underwater' && isMerman(result.state);
  if (charge.air === from && !charge.outOfAir && !touchesForm && airOf(result.state, level) === from) return result;
  const s = result.state === before ? copyState(before) : { ...result.state, levelState: { ...result.state.levelState } };
  s.levelState.air = charge.air;
  const events: EngineEvent[] = [...result.events];
  if (charge.air !== from) {
    events.push({ type: 'AirChanged', from, to: charge.air, reason: charge.refilled ? 'refill' : 'cost' });
  }
  if (charge.outOfAir) {
    s.levelState.outOfAir = charge.outOfAir;
    events.push({ type: 'LevelEvent', name: 'outOfAir', data: { lostAtSea: charge.outOfAir.lostAtSea } });
  }
  if (touchesForm) {
    // Surfacing turns a merman back into a human (off in this build: `SURFACING_REVERTS_MERMAN`).
    s.hero = { ...s.hero, form: 'human' };
    events.push({ type: 'HeroTransformed', form: 'human', entityId: 'surface' });
  }
  return { ...result, state: s, events };
}

/** Sets air to the max (a mermaid's gift, the witch's legs, a boat at the surface). */
function refill(level: LevelDefinition): AirChargeResult {
  return { air: getMaxAir(level), refilled: true, surfaced: false, outOfAir: null, cost: 0 };
}

// ─── Air after core actions ─────────────────────────────────────────────────────

function interactAir(
  before: GameState,
  action: InteractAction,
  result: StepResult,
  level: LevelDefinition,
  variant: SeaVariant
): StepResult {
  const moved = result.events.some(e => e.type === 'HeroMoved');
  if (!moved) return result;
  const reason = result.rejected?.reason;
  // A full backpack stops the hero before anything is paid for.
  if (reason === 'inventory_full') return result;
  const entity = before.puzzle.puzzleEntities.find(e => e.id === action.entityId);
  if (!entity) return result;
  const revisit = result.events.some(e => e.type === 'EntityRevisited' || (e.type === 'ContainerOpened' && e.revisit));
  // Under the Sea: the witch refuses a merman on arrival; nothing is paid.
  if (reason === 'already_done' && !revisit) return result;
  // The dolphin ride carries the hero (the shuttle settles air when it surfaces).
  if (result.events.some(e => e.type === 'LevelEvent' && e.name === 'dolphinRide')) return result;

  const s = result.state;
  const traded = !reason && result.events.some(e => e.type === 'ItemsConsumed');
  const witchGivesLegs = traded && entity.id === SEA_WITCH_ID && variant !== 'underwater';
  let charge: AirChargeResult;
  if (traded && shouldRefillAirOnTrade(entity, witchGivesLegs)) {
    charge = refill(level);
  } else {
    const isPickup = !reason && Boolean(entity.isPreset) && !entity.isGatekeeper;
    const refused = reason === 'requirements_unmet' || reason === 'not_enough_air';
    charge = chargeAir({
      level,
      air: airOf(before, level),
      isMerman: isMerman(before),
      at: { x: s.hero.x, y: action.entityPos?.y ?? entity.y },
      campPos: campPosOf(before, level),
      inventory: s.inventory,
      // Free pickups pay for what the hero carries away; everything else for what was carried there.
      preMoveItemCount: isPickup ? undefined : before.inventory.length,
      isVent: Boolean(entity.isVent) && !traded && !refused,
      dropPos: { x: s.hero.x, y: s.hero.y }
    });
  }
  let next = withAir(before, result, level, charge, variant);
  // A human who runs out of air on the winning action does not win (the trade itself still happened).
  if (next.state.status === 'won' && before.status === 'playing' && !isMerman(next.state) && charge.air <= 0) {
    next = {
      ...next,
      state: { ...next.state, status: 'playing', outcome: null },
      events: next.events.filter(e => e.type !== 'Victory')
    };
  }
  return next;
}

function goToCampAir(before: GameState, result: StepResult, level: LevelDefinition, variant: SeaVariant): StepResult {
  if (result.rejected) return result;
  const campPos = campPosOf(before, level);
  const walked = result.events.some(e => e.type === 'HeroMoved');
  const landed = result.state.hero;
  if (isAtAirRefillZone(level, landed, campPos)) {
    return withAir(before, result, level, { air: getMaxAir(level), refilled: true, surfaced: true, outOfAir: null, cost: 0 }, variant);
  }
  if (!walked) return result;
  return withAir(
    before,
    result,
    level,
    chargeAir({
      level,
      air: airOf(before, level),
      isMerman: isMerman(before),
      at: landed,
      campPos,
      inventory: result.state.inventory,
      preMoveItemCount: before.inventory.length,
      dropPos: landed
    }),
    variant
  );
}

function pickUpAir(before: GameState, action: Action, result: StepResult, level: LevelDefinition, variant: SeaVariant): StepResult {
  if (result.rejected) return result;
  const item = before.campItems.find(ci => ci.uid === (action as { uid?: unknown }).uid);
  if (!item) return result;
  const hero = result.state.hero;
  return withAir(
    before,
    result,
    level,
    chargeAir({
      level,
      air: airOf(before, level),
      isMerman: isMerman(before),
      at: { x: hero.x, y: item.y },
      campPos: campPosOf(before, level),
      inventory: result.state.inventory,
      dropPos: hero
    }),
    variant
  );
}

// ─── Level actions ──────────────────────────────────────────────────────────────

/** Charges air for a level action that moved the hero to `at` carrying `inventory`. */
function chargeLevelAction(before: GameState, result: StepResult, level: LevelDefinition, variant: SeaVariant, at: Point2D, preMove?: number): StepResult {
  return withAir(
    before,
    result,
    level,
    chargeAir({
      level,
      air: airOf(before, level),
      isMerman: isMerman(before),
      at,
      campPos: campPosOf(before, level),
      inventory: result.state.inventory,
      preMoveItemCount: preMove,
      dropPos: { x: result.state.hero.x, y: result.state.hero.y }
    }),
    variant
  );
}

/**
 * `{ type: 'catchFish', fishId, x, y, reeledIn? }`: the swim started by `chaseFish` ends at `(x, y)`. The fish is
 * caught when it was within reach at the tap and is still there (or when it was `reeledIn` in the timing-ring
 * mini-game); otherwise it was just a swim. Air is paid for the load *after* the catch (the fish is already in hand).
 */
function catchChasedFish(state: GameState, action: Record<string, unknown>, ctx: ActionContext, variant: SeaVariant): StepResult {
  const at = { x: Number(action.x), y: Number(action.y) };
  const ended = endChase(state, action.fishId, at, action.reeledIn === true);
  if (!ended || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return rejectWith(state, 'unknown_entity', SCHOOL_FISH_ID);
  const { caught, school } = ended;
  const s = copyState(state);
  s.hero = { ...s.hero, ...at };
  s.levelState.fish = school;
  const events: EngineEvent[] = [{ type: 'HeroMoved', to: { ...at, zone: s.hero.zone } }];
  const result: StepResult = { state: s, events, undoable: true };
  if (!caught) {
    result.rejected = { reason: 'got_away', entityId: SCHOOL_FISH_ID };
  } else if (!canFitInInventory(state.inventory, [], caught.type).fits) {
    result.rejected = { reason: 'inventory_full', entityId: SCHOOL_FISH_ID };
  } else {
    s.levelState.fish = { ...school, active: withoutFish(school, caught.id) };
    s.inventory.push(caught.type);
    events.push({ type: 'ItemsGranted', entityId: SCHOOL_FISH_ID, item: caught.type, count: 1 });
  }
  return chargeLevelAction(state, result, ctx.level, variant, at);
}

/**
 * `{ type: 'catchFish', fishType, x?, y? }`, without a `fishId`: the solver's and the replays' macro for "wait for a
 * fish of this type to pass and catch it" (they do not plan around the clock). The View always names the fish.
 */
function createCatchSeaFish(variant: SeaVariant): ActionHandler {
  return (state, action, ctx) => {
    if (!ctx.options?.abstract && action.fishId !== undefined) return catchChasedFish(state, action, ctx, variant);
    const fishType = typeof action.fishType === 'string' ? action.fishType : 'fish';
    if (!isFishItem(fishType)) return rejectWith(state, 'unknown_entity', SCHOOL_FISH_ID);
    if (!canFitInInventory(state.inventory, [], fishType, ctx.options?.maxUnique).fits) {
      return rejectWith(state, 'inventory_full', SCHOOL_FISH_ID);
    }
    const s = copyState(state);
    s.inventory.push(fishType);
    if (ctx.options?.abstract) {
      return {
        state: s,
        events: [{ type: 'ItemsGranted', entityId: SCHOOL_FISH_ID, item: fishType, count: 1 }],
        undoable: true
      };
    }
    const x = typeof action.x === 'number' ? action.x : state.hero.x;
    const y = typeof action.y === 'number' ? action.y : DEFAULT_FISH_DEPTH;
    const moved = x !== state.hero.x || y !== state.hero.y;
    s.hero = { ...s.hero, x, y };
    const events: EngineEvent[] = [
      ...(moved ? [{ type: 'HeroMoved', to: { x, y, zone: s.hero.zone } } as EngineEvent] : []),
      { type: 'ItemsGranted', entityId: SCHOOL_FISH_ID, item: fishType, count: 1 }
    ];
    return chargeLevelAction(state, { state: s, events, undoable: true }, ctx.level, variant, { x, y });
  };
}

/**
 * `{ type: 'boatTrade', itemId, reqItem?, x? }`: a passing boat takes `reqItem` (a fish by default) for
 * `itemId`. The hero meets it at the surface (`x`), which refills air.
 */
function createBoatTrade(variant: SeaVariant): ActionHandler {
  return (state, action, ctx) => {
    const isAbstract = Boolean(ctx.options?.abstract);
    const maxUnique = ctx.options?.maxUnique;
    // With a `boatId`, the boat must be on the water now (`tick` sails them); its offer and position count.
    const boat = !isAbstract && action.boatId !== undefined ? findBoat(state, action.boatId) : null;
    if (!isAbstract && action.boatId !== undefined && !boat) return rejectWith(state, 'unknown_entity', BOAT_ID);
    const offered = boat ? boat.offeredItem : String(action.itemId ?? '');
    const req = boat ? boat.reqItem : typeof action.reqItem === 'string' && action.reqItem ? action.reqItem : 'fish';
    if (!offered) return rejectWith(state, 'unknown_entity');

    if (isAbstract && action.macroFishCatch === true) {
      if (!canFitInInventory(state.inventory, [], offered, maxUnique).fits) {
        return rejectWith(state, 'inventory_full', BOAT_ID);
      }
      const s = copyState(state);
      s.inventory.push(offered);
      if (SURFACING_REVERTS_MERMAN) s.hero.form = 'human';
      return {
        state: s,
        events: [{ type: 'ItemsGranted', entityId: BOAT_ID, item: offered, count: 1 }],
        undoable: true
      };
    }

    if (!state.inventory.includes(req)) return rejectWith(state, 'requirements_unmet', BOAT_ID);
    if (!canFitInInventory(state.inventory, [req], offered, maxUnique).fits) return rejectWith(state, 'inventory_full', BOAT_ID);
    const s = copyState(state);
    s.inventory.splice(s.inventory.indexOf(req), 1);
    s.inventory.push(offered);
    if (isAbstract) {
      if (SURFACING_REVERTS_MERMAN) s.hero.form = 'human';
      return {
        state: s,
        events: [
          { type: 'ItemsConsumed', entityId: BOAT_ID, items: [req] },
          { type: 'ItemsGranted', entityId: BOAT_ID, item: offered, count: 1 }
        ],
        undoable: true
      };
    }
    const x = boat
      ? boatXAt(boat, state.clockMs - boat.spawnedAtMs)
      : typeof action.x === 'number' ? action.x : state.hero.x;
    if (boat) {
      const boats = boatsOf(state)!;
      s.levelState.boats = { ...boats, active: boats.active.filter(b => b.id !== boat.id) };
    }
    s.hero = { ...s.hero, x: Math.max(10, Math.min(90, x)), y: 19, zone: 1 };
    const result: StepResult = {
      state: s,
      events: [
        { type: 'HeroMoved', to: { x: s.hero.x, y: s.hero.y, zone: 1 } },
        { type: 'ItemsConsumed', entityId: BOAT_ID, items: [req] },
        { type: 'ItemsGranted', entityId: BOAT_ID, item: offered, count: 1 }
      ],
      undoable: true
    };
    return chargeLevelAction(state, result, ctx.level, variant, { x: s.hero.x, y: 19 });
  };
}

/**
 * `{ type: 'moveTo', x, y, zone? }`: swim to a spot in the water (a map click). Costs air for the load carried
 * (or refills at the surface / in an air pocket), and landing next to a fish scares it off.
 */
function createSeaMoveTo(variant: SeaVariant): ActionHandler {
  return (state, action, ctx) => {
    const x = Number(action.x);
    const y = Number(action.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return rejectWith(state, 'unsupported');
    if (variant !== 'underwater' && isMerman(state) && isShipwreckAirPocketPos(variant, x, y)) {
      return rejectWith(state, 'requires_human');
    }
    const s = copyState(state);
    const zone = typeof action.zone === 'number' ? action.zone : state.hero.zone;
    s.hero = { ...s.hero, x, y, zone };
    const events: EngineEvent[] = [{ type: 'HeroMoved', to: { x, y, zone } }];
    startleFishNear(s, { x, y }, events);
    return chargeLevelAction(state, { state: s, events, undoable: true }, ctx.level, variant, { x, y });
  };
}

/**
 * `{ type: 'swimToSurface' }`: the air button. Under the Sea: swim up to the camp; Ship Wreck: a human swims to
 * the air pocket (a merman needs no air). Refills air.
 */
function createSwimToSurface(variant: SeaVariant): ActionHandler {
  return (state, _action, ctx) => {
    const maxAir = getMaxAir(ctx.level);
    let to: HeroPos;
    if (variant === 'underwater') {
      const camp = campPosOf(state, ctx.level);
      if (state.hero.y <= camp.y + 2) return unchanged(state);
      to = { x: camp.x, y: camp.y, zone: 1 };
    } else {
      if (isMerman(state)) return rejectWith(state, 'requires_human');
      if (isShipwreckAirPocketPos(variant, state.hero.x, state.hero.y)) {
        if (airOf(state, ctx.level) >= maxAir) return unchanged(state);
        const s = copyState(state);
        return withAir(state, { state: s, events: [], undoable: false }, ctx.level, refill(ctx.level), variant);
      }
      to = { ...SEA_CONFIGS[variant].hull!.airPocketReturnPos };
    }
    const s = copyState(state);
    s.hero = { ...s.hero, ...to };
    const result: StepResult = { state: s, events: [{ type: 'HeroMoved', to }], undoable: true };
    const surfaced: AirChargeResult = { air: maxAir, refilled: true, surfaced: variant === 'underwater', outOfAir: null, cost: 0 };
    return withAir(state, result, ctx.level, surfaced, variant);
  };
}

/** Starts the level over (the wreck's open sea took the hero). */
function restart(state: GameState, ctx: ActionContext): StepResult {
  const { level, rules } = ctx;
  const camp = campPosOf(state, level);
  const fresh: GameState = {
    ...state,
    hero: { x: camp.x, y: camp.y, zone: 1, form: level.mechanics.startsTransformed ? 'merman' : 'human' },
    inventory: [...(state.puzzle.startItems ?? [])],
    campItems: [],
    defeated: [],
    unlockedZones: [1],
    levelState: rules.initLevelState ? rules.initLevelState(state.puzzle, level, {}) : {},
    status: 'playing',
    outcome: null
  };
  return { state: fresh, events: [{ type: 'LevelEvent', name: 'lostAtSea' }], undoable: false };
}

/**
 * `{ type: 'confirmOutOfAir', keep }`: the drowning hero keeps one item (`keep`, else the first); the rest float
 * or sink around where air ran out and fish swim away. The hero floats back to the camp (Under the Sea) or the
 * wreck's air pocket with full air. Lost at sea (outside a wreck's hull): the level starts over. Not an undo step.
 *
 * `outOfAirDrop` is the same with an explicit `dropPos` for a drowning the View detected itself.
 */
function createResolveOutOfAir(variant: SeaVariant, requirePending: boolean): ActionHandler {
  return (state, action, ctx) => {
    const pending = outOfAirOf(state);
    if (requirePending && !pending) return rejectWith(state, 'no_out_of_air');
    if (pending?.lostAtSea) return restart(state, ctx);
    const keep = typeof action.keep === 'string' ? action.keep : null;
    const dropPos = (action.dropPos as Point2D | undefined) ?? pending?.dropPos ?? { x: state.hero.x, y: state.hero.y };
    const drop = resolveOutOfAirDrop(state.inventory, keep, dropPos, 0, getOutOfAirDropBounds(ctx.level), {
      sinkToSeabed: variant === 'underwater'
    });
    const s = copyState(state);
    const events: EngineEvent[] = [];
    if (drop.nextInventory.length !== state.inventory.length) {
      const landed = drop.droppedFloatingItems.map(ci => ({ ...ci, uid: nextUid(s) }));
      const keptIndex = state.inventory.indexOf(drop.nextInventory[0]);
      let next = 0;
      state.inventory.forEach((item, idx) => {
        if (idx === keptIndex) return;
        const items = isFishItem(item) ? [] : [landed[next++]];
        events.push({ type: 'ItemsReleased', item, count: 1, items });
      });
      s.inventory = [...drop.nextInventory];
      s.campItems.push(...landed);
    }
    if (pending) {
      const camp = campPosOf(state, ctx.level);
      const to = drowningReturnPos(ctx.level, pending.dropPos) ?? { x: camp.x, y: camp.y, zone: 1 };
      s.hero = { ...s.hero, ...to };
      events.push({ type: 'HeroMoved', to });
      s.levelState.outOfAir = null;
      const from = airOf(state, ctx.level);
      s.levelState.air = getMaxAir(ctx.level);
      if (from !== s.levelState.air) events.push({ type: 'AirChanged', from, to: getMaxAir(ctx.level), reason: 'refill' });
    }
    if (events.length === 0) return unchanged(state);
    return { state: s, events, undoable: false };
  };
}

/** Clicks it takes to burst the strongroom chest open. */
export const STRONGROOM_CHEST_CLICKS = 3;

/** How often the strongroom chest has been hit so far. */
export const strongroomClicksOf = (state: GameState): number => Number(state.levelState.strongroomClicks) || 0;

/** Where the strongroom chest stands on this puzzle. */
export function strongroomChestPos(state: Pick<GameState, 'puzzle'>): Point2D {
  return state.puzzle.geometry?.chestPos || SHIPWRECK_V2_CHEST_POS;
}

/**
 * `{ type: 'openStrongroom' }` (Ship Wreck v2): click the strongroom chest. Locked until the guardian (the Marooned
 * Spirit) is satisfied: a hero far from the chest swims to the guardian and is refused. Once open, a human walks
 * up to the chest (the swim costs air) and the third click bursts it open and wins.
 */
function createOpenStrongroom(variant: SeaVariant, guardianId: string): ActionHandler {
  return (state, _action, ctx) => {
    if (isMerman(state)) return rejectWith(state, 'requires_human');
    const clicks = strongroomClicksOf(state);
    if (clicks >= STRONGROOM_CHEST_CLICKS) return rejectWith(state, 'already_done');
    const chest = strongroomChestPos(state);
    const hero = state.hero;
    const distToChest = Math.hypot(hero.x - chest.x, hero.y - chest.y);
    if (!state.defeated.includes(guardianId)) {
      const guardian = state.puzzle.puzzleEntities.find(e => e.id === guardianId);
      if (!guardian || distToChest <= 22) return rejectWith(state, 'requirements_unmet', guardianId);
      const s = copyState(state);
      const to: HeroPos = { x: guardian.x, y: guardian.y, zone: guardian.zone };
      s.hero = { ...s.hero, ...to };
      const walked: StepResult = {
        state: s,
        events: [{ type: 'HeroMoved', to, entityId: guardianId }],
        rejected: { reason: 'requirements_unmet', entityId: guardianId },
        undoable: true
      };
      return chargeLevelAction(state, walked, ctx.level, variant, to);
    }
    const s = copyState(state);
    const events: EngineEvent[] = [];
    const walks = !isShipwreckAirPocketPos(variant, hero.x, hero.y) || distToChest > 20;
    if (walks) {
      const to: HeroPos = { x: chest.x, y: chest.y, zone: 5 };
      s.hero = { ...s.hero, ...to };
      events.push({ type: 'HeroMoved', to });
    }
    s.levelState.strongroomClicks = clicks + 1;
    events.push({ type: 'LevelEvent', name: 'strongroomChestClicked', data: { clicks: clicks + 1 } });
    if (clicks + 1 >= STRONGROOM_CHEST_CLICKS) declareVictory(s, events, 'strongroom_chest');
    const result: StepResult = { state: s, events, undoable: walks };
    return walks ? chargeLevelAction(state, result, ctx.level, variant, s.hero) : result;
  };
}

/** Under the Sea: where an item let go of lands (the raft chest at the surface, else float or sink). */
function underwaterDropAt(state: GameState, itemId: string, level: LevelDefinition): Omit<CampItemState, 'uid'> | null {
  const cur = state.hero;
  if (cur.y <= 20) {
    const camp = state.puzzle.geometry?.campPos || level.campPos;
    return { id: itemId, x: camp.x, y: camp.y, isFloating: false, isSunken: false, inChest: true };
  }
  if (isFishItem(itemId)) return null;
  if (isFloatingUnderwaterItem(itemId)) {
    const x = Number(Math.max(14, Math.min(86, cur.x)).toFixed(2));
    const y = Number(Math.max(24, Math.min(88, cur.y)).toFixed(2));
    return { id: itemId, x, y, isFloating: true, isSunken: false };
  }
  const sink = computeSeabedSinkPos(cur.x, 0);
  return { id: itemId, x: sink.x, y: sink.y, isFloating: false, isSunken: true };
}

/** Actions a drowning hero can still take (the modal's choice). */
const OUT_OF_AIR_ACTIONS = new Set(['confirmOutOfAir', 'outOfAirDrop']);

function createSeaRules(variant: SeaVariant): LevelRules {
  const isWreck = variant === 'shipwreck' || variant === 'shipwreck_v2';
  const sea = SEA_CONFIGS[variant];
  return {
    id: variant,
    ignoresZones: true,
    // Under the Sea's air and merman rules changed in save version 2.
    ...(isWreck ? {} : { minSaveVersion: 2 }),
    sea,
    actions: {
      catchFish: createCatchSeaFish(variant),
      outOfAirDrop: createResolveOutOfAir(variant, false),
      confirmOutOfAir: createResolveOutOfAir(variant, true),
      moveTo: createSeaMoveTo(variant),
      swimToSurface: createSwimToSurface(variant),
      ...(sea.hasDolphin ? { sendDolphinUp } : {}),
      ...(sea.fishSchools ? { chaseFish } : {}),
      ...(sea.fishSchools === 'reef' ? { flushKelp } : {}),
      ...(sea.hasBoats ? { boatTrade: createBoatTrade(variant) } : {}),
      ...(sea.strongroom ? { openStrongroom: createOpenStrongroom(variant, sea.strongroom.guardianId) } : {})
    },
    ...(sea.canDropItems ? { dropItemAt: underwaterDropAt } : {}),

    initLevelState: (_puzzle, level, init) => ({
      hasUnlockedMerman: Boolean(init.hasUnlockedMerman),
      hasDeepTreasure: Boolean(init.hasDeepTreasure),
      air: typeof init.air === 'number' ? init.air : getMaxAir(level),
      outOfAir: (init.outOfAir as OutOfAirPending | null | undefined) ?? null,
      ...(sea.strongroom ? { strongroomClicks: Number(init.strongroomClicks) || 0 } : {}),
      ...initialSeaTimeState(sea, init)
    }),

    beforeAction(state: GameState, action: Action): Rejection | null {
      if (outOfAirOf(state) && !OUT_OF_AIR_ACTIONS.has(action.type)) return { reason: 'out_of_air_pending' };
      return null;
    },

    afterAction(before: GameState, action: Action, result: StepResult, ctx: ActionContext): StepResult {
      let next = result;
      if (action.type === 'interact') next = interactAir(before, action as InteractAction, result, ctx.level, variant);
      else if (action.type === 'goToCamp') next = goToCampAir(before, result, ctx.level, variant);
      else if (action.type === 'pickUpItem') next = pickUpAir(before, action, result, ctx.level, variant);
      return sea.hasDolphin ? startDolphinRide(before, action, next) : next;
    },

    tick: (state, dtMs, ctx) => seaTick(state, dtMs, ctx, sea),
    resumeSaved: state => resumeSavedSea(state, sea),
    resumeUndone: resumeUndoneSea,

    canInteract(state: GameState, entity: PuzzleEntity, level: LevelDefinition, options?: StepOptions): Rejection | null {
      // Ship Wreck: a merman cannot reach the dry air pockets (or anything that needs legs).
      if (isWreck && isMerman(state) && (entity.requiresHuman || isShipwreckAirPocketPos(variant, entity.x, entity.y))) {
        return { reason: 'requires_human', entityId: entity.id };
      }
      // In abstract solver mode, the Giant Octopus requires merman form (live play allows inspecting / drowning).
      if (options?.abstract && isKrakenMermanGoal(state, level, options.entityById)) {
        if ((entity.isGoal || entity.id === state.puzzle.goalEntityId) && !isMerman(state)) {
          return { reason: 'requires_transformation', entityId: SEA_WITCH_ID };
        }
      }
      // Deep zones beyond the Sea Witch need the merman form (levels that do not start transformed).
      if (level.mechanics.hasTransformation && !isMerman(state)) {
        const witch = findSeaWitch(state, options?.entityById);
        if (witch) {
          if (usesLegacyReturnTrip(state, level, options?.entityById) && entity.zone > (witch.zone || 1)) {
            return { reason: 'requires_transformation', entityId: witch.id };
          }
          if (
            variant !== 'underwater' &&
            !level.mechanics.startsTransformed &&
            entity.zone > (witch.zone || 2)
          ) {
            return { reason: 'requires_transformation', entityId: witch.id };
          }
        }
      }
      return null;
    },

    onInteract(ctx: InteractContext): StepResult | null {
      const { before, entity, level, options, state, events } = ctx;
      if (
        entity.id === SEA_WITCH_ID &&
        isMerman(before) &&
        usesLegacyReturnTrip(before, level)
      ) {
        if (!flag(before, 'hasDeepTreasure')) {
          return rejectWith(before, 'requirements_unmet', entity.id);
        }
        const retReqs = Array.isArray(entity.returnRequires) && entity.returnRequires.length > 0
          ? entity.returnRequires
          : [];
        const consumed = consumeRequiredItems(before.inventory, retReqs);
        if (!consumed) {
          return rejectWith(before, 'requirements_unmet', entity.id);
        }
        const maxUnique = options?.maxUnique ?? MAX_UNIQUE_ITEMS;
        if (uniqueCount(consumed.remaining) > maxUnique) {
          return rejectWith(before, 'inventory_full', entity.id);
        }
        state.inventory = consumed.remaining;
        if (retReqs.length > 0) {
          events.push({ type: 'ItemsConsumed', entityId: entity.id, items: [...retReqs] });
        }
        state.hero.form = 'human';
        events.push({ type: 'HeroTransformed', form: 'human', entityId: entity.id });
        if (!state.defeated.includes(entity.id)) state.defeated.push(entity.id);
        if (!state.defeated.includes('untransformed_exit')) state.defeated.push('untransformed_exit');
        events.push({ type: 'EntityDefeated', entityId: entity.id, token: 'untransformed_exit', final: true });
        declareVictory(state, events, entity.id);
        return { state, events, undoable: true };
      }
      return null;
    },

    approachPoint: (_state, entity) => (entity.id === GIANT_OCTOPUS_ID ? { ...GIANT_OCTOPUS_APPROACH } : null),

    allowsFreeInspect: (_state, entity) => entity.id === GIANT_OCTOPUS_ID,

    tradeState: state => ({
      witchGrantsMerman: !isWreck,
      isTransformed: isMerman(state),
      hasUnlockedMerman: flag(state, 'hasUnlockedMerman'),
      hasDeepTreasure: flag(state, 'hasDeepTreasure')
    }),

    beforeTrade(ctx: InteractContext): Rejection | null {
      const { entity, before, level, options } = ctx;
      // Under the Sea: the witch has nothing more to offer a merman (legacy return trip is handled in onInteract).
      if (variant === 'underwater' && entity.id === SEA_WITCH_ID && isMerman(before)) {
        return { reason: 'already_done', entityId: entity.id };
      }
      // Under the Sea: a human reaching the goal on the last breath is refused (and pays the swim).
      if (
        !options?.abstract &&
        sea.goalWitchCameo &&
        entity.id === before.puzzle.goalEntityId &&
        !isMerman(before) &&
        arrivesOnLastBreath(level, airOf(before, level), before.inventory, before.inventory.length)
      ) {
        return { reason: 'not_enough_air', entityId: entity.id };
      }
      return null;
    },

    onTradeAccepted(ctx: InteractContext): void {
      const { entity, state, events, options } = ctx;
      if (variant === 'underwater') {
        if (entity.id === SEA_WITCH_ID && !isMerman(state)) {
          state.hero.form = 'merman';
          state.levelState.hasUnlockedMerman = true;
          events.push({ type: 'HeroTransformed', form: 'merman', entityId: entity.id });
        }
        if (entity.isGoal || (options?.abstract && entity.id === state.puzzle.goalEntityId)) {
          state.levelState.hasDeepTreasure = true;
          events.push({ type: 'LevelEvent', name: 'deepTreasureFound', entityId: entity.id });
        }
      } else if (entity.id === SEA_WITCH_ID) {
        // Ship Wreck: the witch gives the hero legs back (and full air).
        state.hero.form = 'human';
        events.push({ type: 'HeroTransformed', form: 'human', entityId: entity.id });
      }
      if (options?.abstract && (entity.isGoal || entity.id === state.puzzle.goalEntityId)) {
        state.levelState.hasDeepTreasure = true;
      }
      if (entity.id === DOLPHIN_ID) {
        events.push({ type: 'LevelEvent', name: 'dolphinRide', entityId: entity.id });
      }
    },

    keepsEntityAfterTrade: (_state, entity) =>
      entity.id === DOLPHIN_ID || (variant === 'underwater' && entity.id === SEA_WITCH_ID),

    // Ship Wreck v2: satisfying the Marooned Spirit opens the strongroom; the chest click wins.
    isVictory: (_state, entity, defaultWin) => (sea.strongroom && entity.id === sea.strongroom.guardianId ? false : defaultWin),

    isSolverGoalReached(state: GameState, level: LevelDefinition, goalEntityId: string): boolean {
      if (level.mechanics.startsTransformed) {
        return state.defeated.includes(goalEntityId);
      }
      if (isKrakenMermanGoal(state, level)) {
        return state.defeated.includes(goalEntityId) && isMerman(state);
      }
      if (usesLegacyReturnTrip(state, level)) {
        return flag(state, 'hasDeepTreasure') && !isMerman(state) && state.defeated.includes('untransformed_exit');
      }
      return state.defeated.includes(goalEntityId);
    },

    legalActions(state: GameState, level: LevelDefinition, options?: LegalActionsOptions): Action[] {
      const actions: Action[] = [];
      const maxUnique = options?.maxUnique;
      const effectiveMax = maxUnique ?? MAX_UNIQUE_ITEMS;
      const fishTypes = sea.solverFishTypes ?? ['fish'];

      if (options?.abstract) {
        const invSet = new Set(state.inventory);
        const hasRoom = invSet.size < effectiveMax;
        if (level.mechanics.hasFish || level.mechanics.hasSchoolsOfFish) {
          for (const fishId of fishTypes) {
            if (invSet.has(fishId) || hasRoom) {
              actions.push({ type: 'catchFish', fishType: fishId });
            }
          }
        }
        const boatOffered = options.boatOfferedItems ?? [];
        const boatMap = options.boatTradeMap ?? {};
        if (boatOffered.length > 0 && sea.hasBoats) {
          const kraken = isKrakenMermanGoal(state, level, options.entityById);
          for (const bItem of boatOffered) {
            const reqFish = boatMap[bItem] || 'fish';
            if (kraken) {
              if (
                invSet.has(reqFish) &&
                (invSet.has(bItem) || hasRoom || canFitInInventory(state.inventory, [reqFish], bItem, maxUnique).fits)
              ) {
                actions.push({ type: 'boatTrade', itemId: bItem, reqItem: reqFish });
              }
            } else if (hasRoom) {
              actions.push({ type: 'boatTrade', itemId: bItem, reqItem: reqFish, macroFishCatch: true });
            } else if (
              invSet.has(reqFish) &&
              (invSet.has(bItem) || canFitInInventory(state.inventory, [reqFish], bItem, maxUnique).fits)
            ) {
              actions.push({ type: 'boatTrade', itemId: bItem, reqItem: reqFish });
            }
          }
        }
        return actions;
      }

      if (sea.strongroom && state.defeated.includes(sea.strongroom.guardianId) && !isMerman(state)) {
        if (strongroomClicksOf(state) < STRONGROOM_CHEST_CLICKS) {
          actions.push({ type: 'openStrongroom' });
        }
      }
      if (!isMerman(state) && airOf(state, level) < getMaxAir(level)) {
        actions.push({ type: 'swimToSurface' });
      }
      if (level.mechanics.hasFish || level.mechanics.hasSchoolsOfFish) {
        for (const fishId of fishTypes) {
          if (canFitInInventory(state.inventory, [], fishId, maxUnique).fits) {
            actions.push({ type: 'catchFish', fishType: fishId });
          }
        }
      }
      if (sea.hasBoats) {
        for (const boat of boatsOf(state)?.active ?? []) {
          if (state.inventory.includes(boat.reqItem) && canFitInInventory(state.inventory, [boat.reqItem], boat.offeredItem, maxUnique).fits) {
            actions.push({ type: 'boatTrade', boatId: boat.id, itemId: boat.offeredItem, reqItem: boat.reqItem });
          }
        }
      }
      return actions;
    }
  };
}

export const underwaterRules = createSeaRules('underwater');
export const shipwreckRules = createSeaRules('shipwreck');
export const shipwreckV2Rules = createSeaRules('shipwreck_v2');

export { createSeaRules };
export type { LevelAction };
