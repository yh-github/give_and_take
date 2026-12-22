/**
 * Ninja Garden engine rules: the garden has no zone gates, hidden ninjas cannot be clicked until caught, a
 * caught ninja may hand over a gift, and the Moon Gate is completed socket by socket (place, swap, remove and
 * rotate stones; `#sec` defeat tokens record matching sockets).
 *
 * Phase 5 moved hiding/glints/adaptation, critters, lantern toggling, the temple gong, the quick light sweep,
 * dark-step movement, and storm lightning into module state + actions + `tick` (`time.ts`, `config.ts`).
 */
import { copyState, declareVictory, rejectWith, unchanged } from '../../engine/results.ts';
import type {
  Action,
  ActionHandler,
  EngineEvent,
  GameState,
  HeroPos,
  InteractContext,
  LegalActionsOptions,
  LevelRules,
  StepOptions,
  StepResult
} from '../../engine/types.ts';
import { canFitInInventory, getCompletedPortalSectionIndices, isSectionedPortal } from '../../logic/rules.ts';
import type { PortalStoneOrientation, PuzzleEntity } from '../../types/index.ts';
import { NINJA_GARDEN_CONFIG } from './config.ts';
import {
  CRITTER_PERCHES,
  DEFAULT_LIT_BRAZIERS,
  GARDEN_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  TEMPLE_GONG_POS,
  isPointInGardenWallOrPond
} from './data.ts';
import {
  DEFAULT_PORTAL_ORIENTATION,
  clampGardenDarkStep,
  computeBrazierLightPolygons,
  computeSweepLightPolygon,
  fleeNinjasFromLight,
  hopCritters,
  isPortalSectionMatched,
  rotatePortalOrientation,
  scatterHiddenNinjas
} from './logic.ts';
import {
  normalizeNinjaGardenSettings,
  resolveNinjaGardenSettings,
  type NinjaGardenSettings
} from './presets.ts';
import {
  adaptationMovesOf,
  computeNextAdaptation,
  crittersOf,
  evaluateCatchNow,
  getGardenObstacleSegments,
  getGardenSettings,
  gongOf,
  hideUntilOf,
  hidingSlotsOf,
  initialNinjaTimeState,
  isGongCoolingDownAt,
  isSweepActiveAt,
  isSweepCoolingDownAt,
  lightningOf,
  litBraziersOf,
  ninjaTick,
  resumeSavedGarden,
  resumeUndoneGarden,
  scatterNonceOf,
  sweepOf
} from './time.ts';

export type PortalPlacement = Record<number, string>;
export type PortalOrientations = Record<number, PortalStoneOrientation>;

const foundIds = (levelState: Record<string, unknown>): string[] =>
  Array.isArray(levelState.ninjaFoundIds) ? (levelState.ninjaFoundIds as string[]) : [];
const asRecord = <T>(value: unknown): Record<number, T> =>
  value && typeof value === 'object' ? (value as Record<number, T>) : {};

/** The ninjas the hero has caught. */
export const foundNinjasOf = (state: GameState): string[] => foundIds(state.levelState);
export const portalPlacedOf = (state: GameState): PortalPlacement => asRecord<string>(state.levelState.portalPlaced);
export const portalOrientationsOf = (state: GameState): PortalOrientations =>
  asRecord<PortalStoneOrientation>(state.levelState.portalOrientations);

/** Where the hero stands to work on the Moon Gate's sockets. */
const portalApproach = (entity: PuzzleEntity) => ({
  x: entity.x,
  y: entity.y + NINJA_GARDEN_CONFIG.portalApproachOffsetY,
  zone: 1
});

function readArrivalPos(action: Record<string, unknown>, fallback: HeroPos): HeroPos {
  const pos = action.arrivalPos as Partial<HeroPos> | undefined;
  if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
    return { x: pos.x, y: pos.y, zone: typeof pos.zone === 'number' ? pos.zone : fallback.zone };
  }
  return fallback;
}

function unfoundNinjaIds(state: GameState): string[] {
  const found = foundIds(state.levelState);
  return state.puzzle.puzzleEntities
    .filter(e => e.id.startsWith('ninja_') && !found.includes(e.id) && !state.defeated.includes(e.id))
    .map(e => e.id);
}

/**
 * `{ type: 'catchNinja', entityId }`: marks the ninja found (a ninja who wants nothing hands over its gift at
 * once). Kept direct and non-moving for scenario/replay/differential parity.
 */
const catchNinja: ActionHandler = (state, action) => {
  const ninja = state.puzzle.puzzleEntities.find(e => e.id === action.entityId);
  if (!ninja) return rejectWith(state, 'unknown_entity');
  if (foundIds(state.levelState).includes(ninja.id) || state.defeated.includes(ninja.id)) {
    return rejectWith(state, 'already_done', ninja.id);
  }
  const s = copyState(state);
  const events: EngineEvent[] = [{ type: 'LevelEvent', name: 'ninjaCaught', entityId: ninja.id }];
  s.levelState.ninjaFoundIds = [...foundIds(state.levelState), ninja.id];
  if (!ninja.requires || ninja.requires.length === 0) {
    const gift = ninja.reward || 'banded_basalt';
    s.defeated.push(ninja.id);
    s.inventory.push(gift);
    events.push({ type: 'EntityDefeated', entityId: ninja.id, token: ninja.id, final: true });
    events.push({ type: 'ItemsGranted', entityId: ninja.id, item: gift, count: 1 });
  }
  return { state: s, events, undoable: true };
};

/**
 * `{ type: 'attemptCatchNinja', entityId }`: full rule check (light, sweep, peek phase, eye adaptation,
 * proximity) at `state.clockMs`. Walks the hero to the hiding spot's approach point either way.
 */
const attemptCatchNinja: ActionHandler = (state, action) => {
  const ninja = state.puzzle.puzzleEntities.find(e => e.id === action.entityId);
  if (!ninja) return rejectWith(state, 'unknown_entity');
  if (foundIds(state.levelState).includes(ninja.id) || state.defeated.includes(ninja.id)) {
    return rejectWith(state, 'already_done', ninja.id);
  }
  const slots = hidingSlotsOf(state);
  const spotId = slots[ninja.id] || (typeof ninja.hidingSpotId === 'string' ? ninja.hidingSpotId : '');
  const spot = HIDING_SPOTS.find(sp => sp.id === spotId);
  if (!spot) return rejectWith(state, 'unknown_entity', ninja.id);

  const evalResult = evaluateCatchNow(state, ninja.id, spot);
  const s = copyState(state);
  const events: EngineEvent[] = [];
  s.hero = { ...s.hero, ...evalResult.approachPos };
  events.push({ type: 'HeroMoved', to: evalResult.approachPos, entityId: ninja.id });
  s.levelState.adaptationMoves = evalResult.nextAdapt;
  s.levelState.passiveAdaptNextMs = null;

  if (!evalResult.catchable) {
    if (evalResult.adaptHideDeltaMs > 0) {
      s.levelState.hideUntil = {
        ...hideUntilOf(state),
        [ninja.id]: state.clockMs + evalResult.adaptHideDeltaMs
      };
    }
    events.push({
      type: 'LevelEvent',
      name: 'ninjaSpooked',
      entityId: ninja.id,
      data: { spotId: spot.id, reason: evalResult.spookReason }
    });
    return { state: s, events, rejected: { reason: 'hidden', entityId: ninja.id }, undoable: true };
  }

  s.levelState.ninjaFoundIds = [...foundIds(state.levelState), ninja.id];
  events.push({ type: 'LevelEvent', name: 'ninjaCaught', entityId: ninja.id, data: { spotId: spot.id } });
  if (!ninja.requires || ninja.requires.length === 0) {
    const gift = ninja.reward || 'banded_basalt';
    s.defeated.push(ninja.id);
    s.inventory.push(gift);
    events.push({ type: 'EntityDefeated', entityId: ninja.id, token: ninja.id, final: true });
    events.push({ type: 'ItemsGranted', entityId: ninja.id, item: gift, count: 1 });
  }
  return { state: s, events, undoable: true };
};

/**
 * `{ type: 'settleCatchAttempt', entityId, adaptationMoves, hideMs }`: the hero reached the hiding spot after an
 * attempt that was decided at the tap (`evaluateCatchNow`). The eyes take their new adaptation, and a ninja the
 * hero could not see yet ducks for `hideMs`. The View plays the rest: the refusal, or the ninja's offer and then
 * `catchNinja`.
 */
const settleCatchAttempt: ActionHandler = (state, action) => {
  const id = String(action.entityId ?? '');
  const s = copyState(state);
  s.levelState.adaptationMoves = Number(action.adaptationMoves) || 0;
  s.levelState.passiveAdaptNextMs = null;
  const hideMs = Number(action.hideMs) || 0;
  if (hideMs > 0) s.levelState.hideUntil = { ...hideUntilOf(state), [id]: state.clockMs + hideMs };
  return { state: s, events: [], undoable: false };
};

/** A finished walk: the eyes adapt to where the hero stands now (dazzled in, or just out of, lantern light). */
function settleWalk(before: GameState, s: GameState, to: HeroPos): void {
  const litBraziers = litBraziersOf(before);
  s.hero = { ...s.hero, ...to };
  s.levelState.adaptationMoves = computeNextAdaptation(
    to,
    litBraziers,
    adaptationMovesOf(before),
    getGardenSettings(before).adaptMoves,
    before.hero,
    litBraziers
  );
  s.levelState.passiveAdaptNextMs = null;
}

/** Every third walk across the garden makes a critter hop. */
function rustleCritters(before: GameState, s: GameState, events: EngineEvent[]): void {
  const nonce = scatterNonceOf(before) + 1;
  s.levelState.scatterNonce = nonce;
  const critters = crittersOf(before);
  if (nonce % 3 !== 0 || critters.length === 0) return;
  const picked = critters[nonce % critters.length];
  s.levelState.critters = hopCritters(critters, `critter_walk_${nonce}`, picked.id, {
    startled: false,
    nowMs: before.clockMs
  });
  events.push({ type: 'LevelEvent', name: 'critterHopped', entityId: picked.id, data: { startled: false } });
}

/**
 * `{ type: 'arrive', x, y, zone?, rustle? }`: a walk the View routed and animated has ended at `(x, y)`. `moveTo`
 * is the same for a plain click, with the garden's own checks on where the hero may go. `rustle`: a walk across
 * the floor (not to a lantern or the gate), which can startle a critter.
 */
const arrive: ActionHandler = (state, action) => {
  const x = Number(action.x);
  const y = Number(action.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return rejectWith(state, 'impassable');
  const s = copyState(state);
  const to: HeroPos = { x, y, zone: typeof action.zone === 'number' ? action.zone : state.hero.zone };
  const events: EngineEvent[] = [{ type: 'HeroMoved', to }];
  settleWalk(state, s, to);
  if (action.rustle) rustleCritters(state, s, events);
  return { state: s, events, undoable: false };
};

/**
 * `{ type: 'heroPace', walking, offerPending }`: what keeps the garden's clock-driven life waiting. Eyes adapt by
 * themselves only while the hero stands still (`walking`: the View is animating a walk), and nothing stirs while a
 * caught ninja makes an offer.
 */
const heroPace: ActionHandler = (state, action) => {
  const heroWalking = Boolean(action.walking);
  const offerPending = Boolean(action.offerPending);
  const wasPending = Boolean(state.levelState.offerPending);
  if (heroWalking === Boolean(state.levelState.heroWalking) && offerPending === wasPending) return unchanged(state);
  const s = copyState(state);
  s.levelState.heroWalking = heroWalking;
  s.levelState.offerPending = offerPending;
  if (wasPending && !offerPending) {
    s.levelState.critterNextHopMs = state.clockMs + NINJA_GARDEN_CONFIG.critterAutoHopIntervalMs;
  }
  return unchanged(s);
};

/** `{ type: 'moveTo', x, y }`: walk across the terraced garden with wall/pond checks and dark-step clamping. */
const moveTo: ActionHandler = (state, action) => {
  const x = Number(action.x);
  const y = Number(action.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return rejectWith(state, 'impassable');
  if (y < 4.5 || x < 6.5 || x > 93.5 || isPointInGardenWallOrPond({ x, y })) {
    return rejectWith(state, 'impassable');
  }

  const settings = getGardenSettings(state);
  const segments = getGardenObstacleSegments();
  const litBraziers = litBraziersOf(state);
  const brazierPolys = computeBrazierLightPolygons(litBraziers, segments, GARDEN_SCREENS);
  const sweepActive = isSweepActiveAt(sweepOf(state), state.clockMs);
  const sweepPoly = sweepActive ? computeSweepLightPolygon(state.hero, segments, GARDEN_SCREENS) : null;
  const lightning = lightningOf(state);
  const lightningActive = lightning.activeUntilMs !== null && state.clockMs < lightning.activeUntilMs;
  const darkStep = clampGardenDarkStep(
    { x, y },
    state.hero,
    brazierPolys,
    sweepPoly,
    adaptationMovesOf(state),
    settings.adaptMoves,
    lightningActive,
    GARDEN_SCREENS
  );

  const s = copyState(state);
  const events: EngineEvent[] = [];
  const to: HeroPos = { x: darkStep.point.x, y: darkStep.point.y, zone: state.hero.zone };
  events.push({ type: 'HeroMoved', to });
  if (darkStep.clamped) {
    events.push({ type: 'LevelEvent', name: 'darkStepClamped', data: { x: to.x, y: to.y } });
  }
  settleWalk(state, s, to);
  rustleCritters(state, s, events);
  return { state: s, events, undoable: true };
};

/** `{ type: 'toggleBrazier', brazierId, arrivalPos? }`: toggle a Tōrō stone lantern; lighting flushes exposed ninjas. */
const toggleBrazier: ActionHandler = (state, action) => {
  const brazierId = String(action.brazierId ?? '');
  const brazier = GARDEN_BRAZIERS.find(b => b.id === brazierId);
  if (!brazier) return rejectWith(state, 'unknown_entity', brazierId);

  const to = readArrivalPos(action, { x: brazier.x, y: brazier.y, zone: brazier.zone });
  const prevBraziers = litBraziersOf(state);
  const alreadyLit = prevBraziers.includes(brazier.id);
  const nextBraziers = alreadyLit
    ? prevBraziers.filter(id => id !== brazier.id)
    : [...prevBraziers, brazier.id];

  const settings = getGardenSettings(state);
  const segments = getGardenObstacleSegments();
  const s = copyState(state);
  const events: EngineEvent[] = [];
  s.hero = { ...s.hero, ...to };
  events.push({ type: 'HeroMoved', to, entityId: brazier.id });

  s.levelState.litBraziers = nextBraziers;
  s.levelState.adaptationMoves = computeNextAdaptation(
    to,
    nextBraziers,
    adaptationMovesOf(state),
    settings.adaptMoves,
    to,
    prevBraziers,
    segments
  );
  s.levelState.passiveAdaptNextMs = null;
  events.push({
    type: 'LevelEvent',
    name: 'brazierToggled',
    entityId: brazier.id,
    data: { lit: !alreadyLit }
  });

  if (!alreadyLit) {
    const unfound = unfoundNinjaIds(s);
    if (unfound.length > 0) {
      const nonce = scatterNonceOf(state) + 1;
      s.levelState.scatterNonce = nonce;
      const nextPolys = computeBrazierLightPolygons(nextBraziers, segments, GARDEN_SCREENS);
      const { fledIds, nextSlotMap, vanishGhosts } = fleeNinjasFromLight(
        unfound,
        hidingSlotsOf(state),
        nextPolys,
        `${state.seed || 'ng'}_flee_${nonce}`,
        GARDEN_SCREENS,
        state.clockMs
      );
      if (fledIds.length > 0) {
        s.levelState.hidingSlots = nextSlotMap;
        const hideMap = { ...hideUntilOf(state) };
        const until = state.clockMs + NINJA_GARDEN_CONFIG.lightFleeHideMs;
        for (const id of fledIds) hideMap[id] = until;
        s.levelState.hideUntil = hideMap;
        events.push({
          type: 'LevelEvent',
          name: 'ninjasFledLight',
          data: { fledIds, vanishGhosts }
        });
      }
    }
  }
  return { state: s, events, undoable: true };
};

/** `{ type: 'ringGong', arrivalPos? }`: ring the temple gong to scatter all unfound ninjas into dark spots. */
const ringGong: ActionHandler = (state, action) => {
  const gong = gongOf(state);
  if (isGongCoolingDownAt(gong, state.clockMs)) {
    return rejectWith(state, 'on_cooldown');
  }
  const defaultApproach: HeroPos = {
    x: TEMPLE_GONG_POS.x + (state.hero.x < TEMPLE_GONG_POS.x ? -5 : 5),
    y: TEMPLE_GONG_POS.y + 3,
    zone: 1
  };
  const to = readArrivalPos(action, defaultApproach);
  const settings = getGardenSettings(state);
  const segments = getGardenObstacleSegments();
  const litBraziers = litBraziersOf(state);

  const s = copyState(state);
  const events: EngineEvent[] = [];
  s.hero = { ...s.hero, ...to };
  events.push({ type: 'HeroMoved', to });
  s.levelState.adaptationMoves = computeNextAdaptation(
    to,
    litBraziers,
    adaptationMovesOf(state),
    settings.adaptMoves,
    state.hero,
    litBraziers,
    segments
  );
  s.levelState.passiveAdaptNextMs = null;
  s.levelState.gong = {
    rippleUntilMs: state.clockMs + NINJA_GARDEN_CONFIG.gongRippleMs,
    cooldownUntilMs: state.clockMs + NINJA_GARDEN_CONFIG.gongCooldownMs
  };

  let vanishGhosts: unknown[] = [];
  let decoyLogs: Array<{ id: string; x: number; y: number }> = [];
  const unfound = unfoundNinjaIds(s);
  if (unfound.length > 0) {
    const nonce = scatterNonceOf(state) + 1;
    s.levelState.scatterNonce = nonce;
    const activePolys = computeBrazierLightPolygons(litBraziers, segments, GARDEN_SCREENS);
    const scattered = scatterHiddenNinjas(
      unfound,
      hidingSlotsOf(state),
      activePolys,
      `${state.seed || 'ng'}_scatter_${nonce}`,
      [],
      GARDEN_SCREENS,
      state.clockMs
    );
    s.levelState.hidingSlots = scattered.nextSlotMap;
    vanishGhosts = scattered.vanishGhosts;
    const hideMap = { ...hideUntilOf(state) };
    const until = state.clockMs + NINJA_GARDEN_CONFIG.scatterHideMs;
    for (const id of unfound) hideMap[id] = until;
    s.levelState.hideUntil = hideMap;
    if (settings.hasKawarimiDecoy) {
      decoyLogs = scattered.vanishGhosts.slice(0, 2).map((g, idx) => ({
        id: `log_${nonce}_${idx}`,
        x: g.x,
        y: g.y
      }));
    }
  }
  events.push({
    type: 'LevelEvent',
    name: 'gongRung',
    data: { vanishGhosts, decoyLogs }
  });
  return { state: s, events, undoable: true };
};

/** `{ type: 'triggerSweep' }`: hero's quick light sweep around their current position (not an undo step). */
const triggerSweep: ActionHandler = (state) => {
  const sweep = sweepOf(state);
  if (isSweepActiveAt(sweep, state.clockMs) || isSweepCoolingDownAt(sweep, state.clockMs)) {
    return rejectWith(state, 'on_cooldown');
  }
  const s = copyState(state);
  s.levelState.sweep = {
    activeUntilMs: state.clockMs + NINJA_GARDEN_CONFIG.sweepDurationMs,
    cooldownUntilMs: state.clockMs + NINJA_GARDEN_CONFIG.sweepDurationMs + NINJA_GARDEN_CONFIG.sweepCooldownMs
  };
  return {
    state: s,
    events: [{ type: 'LevelEvent', name: 'sweepStarted' }],
    undoable: false
  };
};

/** `{ type: 'clickCritter', critterId, arrivalPos? }`: walk toward a nocturnal critter and startle it. */
const clickCritter: ActionHandler = (state, action) => {
  const critterId = String(action.critterId ?? '');
  const critters = crittersOf(state);
  const critter = critters.find(c => c.id === critterId);
  if (!critter) return rejectWith(state, 'unknown_entity', critterId);

  const perch = CRITTER_PERCHES.find(p => p.id === critter.perchId);
  const defaultApproach: HeroPos = perch
    ? { x: perch.x + (perch.x > 50 ? -6.5 : 6.5), y: perch.y, zone: 1 }
    : { x: state.hero.x, y: state.hero.y, zone: state.hero.zone };
  const to = readArrivalPos(action, defaultApproach);
  const settings = getGardenSettings(state);
  const litBraziers = litBraziersOf(state);
  const nonce = scatterNonceOf(state) + 1;

  const s = copyState(state);
  const events: EngineEvent[] = [];
  s.hero = { ...s.hero, ...to };
  events.push({ type: 'HeroMoved', to });
  s.levelState.adaptationMoves = computeNextAdaptation(
    to,
    litBraziers,
    adaptationMovesOf(state),
    settings.adaptMoves,
    state.hero,
    litBraziers
  );
  s.levelState.passiveAdaptNextMs = null;
  s.levelState.scatterNonce = nonce;
  s.levelState.critters = hopCritters(critters, `critter_hop_${nonce}`, critterId, {
    startled: true,
    nowMs: state.clockMs
  });
  events.push({ type: 'LevelEvent', name: 'critterHopped', entityId: critterId, data: { startled: true } });
  return { state: s, events, undoable: true };
};

/** Re-derives the Moon Gate's `#sec` tokens (and the gate itself) from the stones in its sockets. */
function syncPortal(s: GameState, entity: PuzzleEntity, events: EngineEvent[]): void {
  const sections = entity.portalSections || [];
  const placed = portalPlacedOf(s);
  const orientations = portalOrientationsOf(s);
  const prefix = `${entity.id}#sec`;
  const withdrawn = s.defeated.filter(id => id.startsWith(prefix) || id === entity.id);
  if (withdrawn.length > 0) events.push({ type: 'DefeatsRevoked', entityId: entity.id, tokens: withdrawn });
  s.defeated = s.defeated.filter(id => !id.startsWith(prefix) && id !== entity.id);
  for (const sec of sections) {
    if (isPortalSectionMatched(sec, placed[sec.index], orientations[sec.index])) {
      const token = `${prefix}${sec.index}`;
      s.defeated.push(token);
      events.push({ type: 'EntityDefeated', entityId: entity.id, token, final: false });
    }
  }
  const allMatched =
    sections.length > 0 && sections.every(sec => isPortalSectionMatched(sec, placed[sec.index], orientations[sec.index]));
  if (allMatched) {
    s.defeated.push(entity.id);
    events.push({ type: 'EntityDefeated', entityId: entity.id, token: entity.id, final: true });
    declareVictory(s, events, entity.id);
  }
}

/** The Moon Gate named by `action.entityId` and the socket `action.section`, or the refusal. */
function portalTarget(state: GameState, action: Record<string, unknown>): { entity: PuzzleEntity; section: number } | StepResult {
  const entity = state.puzzle.puzzleEntities.find(e => e.id === action.entityId);
  if (!entity || !isSectionedPortal(entity)) return rejectWith(state, 'unknown_entity');
  const section = Number(action.section);
  if (!entity.portalSections?.some(sec => sec.index === section)) return rejectWith(state, 'unknown_entity', entity.id);
  if (state.defeated.includes(entity.id)) return rejectWith(state, 'already_done', entity.id);
  return { entity, section };
}

const isRefusal = (target: unknown): target is StepResult => Boolean(target && typeof target === 'object' && 'state' in target);

/** `{ type: 'placePortalStone', entityId, section, itemId }`: puts a stone in a socket (swapping one out). */
export const placePortalStone: ActionHandler = (state, action, ctx) => {
  const target = portalTarget(state, action);
  if (isRefusal(target)) return target;
  const { entity, section } = target;
  const itemId = String(action.itemId ?? '');
  if (!state.inventory.includes(itemId)) return rejectWith(state, 'not_in_inventory', entity.id);
  const current = portalPlacedOf(state)[section];
  if (current === itemId) return rejectWith(state, 'already_done', entity.id);
  if (current && !canFitInInventory(state.inventory, [itemId], current, ctx.options?.maxUnique).fits) {
    return rejectWith(state, 'inventory_full', entity.id);
  }
  const s = copyState(state);
  const events: EngineEvent[] = [];
  if (!ctx.options?.abstract) {
    const to = portalApproach(entity);
    s.hero = { ...s.hero, ...to };
    events.push({ type: 'HeroMoved', to, entityId: entity.id });
  }
  s.inventory.splice(s.inventory.indexOf(itemId), 1);
  events.push({ type: 'ItemsConsumed', entityId: entity.id, items: [itemId] });
  if (current) {
    s.inventory.push(current);
    events.push({ type: 'ItemsGranted', entityId: entity.id, item: current, count: 1 });
  }
  const sec = entity.portalSections?.find(ps => ps.index === section);
  const orientation: PortalStoneOrientation = ctx.options?.abstract && sec && itemId === sec.requiredItem
    ? { rotation: sec.targetRotation ?? 0, flipped: Boolean(sec.targetFlipped) }
    : { ...DEFAULT_PORTAL_ORIENTATION };
  s.levelState.portalPlaced = { ...portalPlacedOf(state), [section]: itemId };
  s.levelState.portalOrientations = { ...portalOrientationsOf(state), [section]: orientation };
  syncPortal(s, entity, events);
  return { state: s, events, undoable: true };
};

/** `{ type: 'removePortalStone', entityId, section }`: takes a stone back out of its socket. */
const removePortalStone: ActionHandler = (state, action) => {
  const target = portalTarget(state, action);
  if (isRefusal(target)) return target;
  const { entity, section } = target;
  const current = portalPlacedOf(state)[section];
  if (!current) return rejectWith(state, 'requirements_unmet', entity.id);
  if (!canFitInInventory(state.inventory, [], current).fits) return rejectWith(state, 'inventory_full', entity.id);
  const s = copyState(state);
  const events: EngineEvent[] = [];
  const to = portalApproach(entity);
  s.hero = { ...s.hero, ...to };
  events.push({ type: 'HeroMoved', to, entityId: entity.id });
  const placed = { ...portalPlacedOf(state) };
  delete placed[section];
  const orientations = { ...portalOrientationsOf(state) };
  delete orientations[section];
  s.levelState.portalPlaced = placed;
  s.levelState.portalOrientations = orientations;
  s.inventory.push(current);
  events.push({ type: 'ItemsGranted', entityId: entity.id, item: current, count: 1 });
  syncPortal(s, entity, events);
  return { state: s, events, undoable: true };
};

/** `{ type: 'rotatePortalStone', entityId, section }`: turns a placed stone 90°. Not an undo step. */
export const rotatePortalStone: ActionHandler = (state, action) => {
  const target = portalTarget(state, action);
  if (isRefusal(target)) return target;
  const { entity, section } = target;
  if (!portalPlacedOf(state)[section]) return rejectWith(state, 'requirements_unmet', entity.id);
  const s = copyState(state);
  const events: EngineEvent[] = [];
  const orientations = portalOrientationsOf(state);
  s.levelState.portalOrientations = {
    ...orientations,
    [section]: rotatePortalOrientation(orientations[section] ?? DEFAULT_PORTAL_ORIENTATION)
  };
  syncPortal(s, entity, events);
  return { state: s, events, undoable: false };
};

export const ninjaGardenRules: LevelRules = {
  id: 'ninja_garden',
  ignoresZones: true,
  garden: NINJA_GARDEN_CONFIG,
  defaultLitBraziers: DEFAULT_LIT_BRAZIERS,
  entityView: {
    hideGenericExitBadge: true
  },
  actions: {
    catchNinja,
    attemptCatchNinja,
    settleCatchAttempt,
    arrive,
    heroPace,
    moveTo,
    toggleBrazier,
    ringGong,
    triggerSweep,
    clickCritter,
    placePortalStone,
    removePortalStone,
    rotatePortalStone
  },

  resolveSettings: ({ saved, explicit, targetSteps }) =>
    resolveNinjaGardenSettings(
      targetSteps,
      (saved || explicit || null) as Record<string, unknown> | null
    ) as unknown as Record<string, unknown>,

  normalizeSettings: settings =>
    normalizeNinjaGardenSettings(settings as Partial<NinjaGardenSettings>) as unknown as Record<string, unknown>,

  initLevelState: (puzzle, _level, init) => ({
    ninjaFoundIds: [...foundIds(init)],
    portalPlaced: { ...asRecord<string>(init.portalPlaced) },
    portalOrientations: { ...asRecord<PortalStoneOrientation>(init.portalOrientations) },
    ...initialNinjaTimeState(puzzle, init)
  }),

  canInteract(state, entity, _level, options?: StepOptions) {
    if (options?.abstract) return null;
    if (entity.id.startsWith('ninja_') && !foundIds(state.levelState).includes(entity.id) && !state.defeated.includes(entity.id)) {
      return { reason: 'hidden', entityId: entity.id };
    }
    return null;
  },

  legalActions(state: GameState, _level, options?: LegalActionsOptions): Action[] {
    const actions: Action[] = [];
    const entities = options?.entities ?? state.puzzle.puzzleEntities;
    const defeatedSet = options?.defeatedSet;
    const isDef = (id: string) => (defeatedSet ? defeatedSet.has(id) : state.defeated.includes(id));

    if (!options?.abstract) {
      const found = foundIds(state.levelState);
      for (const ent of entities) {
        if (ent.id.startsWith('ninja_') && !found.includes(ent.id) && !isDef(ent.id)) {
          actions.push({ type: 'catchNinja', entityId: ent.id });
        }
      }
    }

    const placed = portalPlacedOf(state);
    for (const ent of entities) {
      if (!isSectionedPortal(ent) || isDef(ent.id)) continue;
      const done = new Set(getCompletedPortalSectionIndices(ent, state.defeated));
      for (const sec of ent.portalSections || []) {
        if (done.has(sec.index)) continue;
        if (options?.abstract) {
          if (state.inventory.includes(sec.requiredItem) && placed[sec.index] !== sec.requiredItem) {
            actions.push({ type: 'placePortalStone', entityId: ent.id, section: sec.index, itemId: sec.requiredItem });
          }
        } else {
          if (placed[sec.index]) {
            actions.push({ type: 'rotatePortalStone', entityId: ent.id, section: sec.index });
          } else if (state.inventory.includes(sec.requiredItem)) {
            actions.push({ type: 'placePortalStone', entityId: ent.id, section: sec.index, itemId: sec.requiredItem });
          }
        }
      }
    }
    return actions;
  },

  onInteract(ctx: InteractContext): StepResult | null {
    const { entity, before, selection } = ctx;
    if (!isSectionedPortal(entity)) return null;
    if (selection.length > 0) {
      return { state: before, events: [], rejected: { reason: 'requirements_unmet', entityId: entity.id }, undoable: false };
    }
    return {
      state: before,
      events: [{ type: 'LevelEvent', name: 'portalInspected', entityId: entity.id }],
      undoable: false
    };
  },

  /** A ninja is caught before the first trade; a Moon Gate stone is placed and then turned until it fits. */
  expandSolutionStep(actions, entity, step, before) {
    if (isSectionedPortal(entity) && typeof step.segmentIndex === 'number') {
      const sec = entity.portalSections!.find(s => s.index === step.segmentIndex)!;
      const itemId = step.itemId || (step.usedItems ?? [])[0];
      const out: Action[] = [{ type: 'placePortalStone', entityId: entity.id, section: sec.index, itemId }];
      let orient: PortalStoneOrientation = { ...DEFAULT_PORTAL_ORIENTATION };
      for (let i = 0; i < 4 && !isPortalSectionMatched(sec, itemId, orient); i++) {
        orient = rotatePortalOrientation(orient);
        out.push({ type: 'rotatePortalStone', entityId: entity.id, section: sec.index });
      }
      return out;
    }
    const isUncaughtNinja =
      entity.id.startsWith('ninja_') && !before.some(a => a.type === 'catchNinja' && a.entityId === entity.id);
    return isUncaughtNinja ? [{ type: 'catchNinja', entityId: entity.id }, ...actions] : actions;
  },

  afterAction(before: GameState, action: Action, result: StepResult): StepResult {
    if (action.type !== 'interact' && action.type !== 'goToCamp') return result;
    const moved = result.events.some(e => e.type === 'HeroMoved');
    if (!moved) return result;
    if (result.state.hero.x === before.hero.x && result.state.hero.y === before.hero.y) return result;
    const settings = getGardenSettings(result.state);
    const litBraziers = litBraziersOf(result.state);
    const nextAdapt = computeNextAdaptation(
      result.state.hero,
      litBraziers,
      adaptationMovesOf(result.state),
      settings.adaptMoves,
      before.hero,
      litBraziers
    );
    const nextState: GameState = {
      ...result.state,
      levelState: {
        ...result.state.levelState,
        adaptationMoves: nextAdapt,
        passiveAdaptNextMs: null
      }
    };
    return { ...result, state: nextState };
  },

  tick: ninjaTick,
  resumeSaved: resumeSavedGarden,
  resumeUndone: resumeUndoneGarden
};
