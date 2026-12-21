/**
 * Ninja Garden engine rules: the garden has no zone gates, hidden ninjas cannot be clicked until caught, a
 * caught ninja may hand over a gift, and the Moon Gate is completed socket by socket (place, swap, remove and
 * rotate stones; `#sec` defeat tokens record matching sockets).
 *
 * Phase 2 moved the item and progress effects of catching ninjas and of the Moon Gate sockets here. Light,
 * peeking, critters, the gong and the catch timing itself stay in the View until Phase 5; the View mirrors
 * `ninjaFoundIds`, `portalPlaced` and `portalOrientations` (module state) in its own state until then.
 */
import { copyState, declareVictory, rejectWith } from '../../engine/results.ts';
import type { ActionHandler, EngineEvent, GameState, InteractContext, LevelRules, StepResult } from '../../engine/types.ts';
import { canFitInInventory, isSectionedPortal } from '../../logic/rules.ts';
import type { PortalStoneOrientation, PuzzleEntity } from '../../types/index.ts';
import { DEFAULT_PORTAL_ORIENTATION, isPortalSectionMatched, rotatePortalOrientation } from './logic.ts';

export type PortalPlacement = Record<number, string>;
export type PortalOrientations = Record<number, PortalStoneOrientation>;

const foundIds = (levelState: Record<string, unknown>): string[] =>
  Array.isArray(levelState.ninjaFoundIds) ? (levelState.ninjaFoundIds as string[]) : [];
const asRecord = <T>(value: unknown): Record<number, T> =>
  value && typeof value === 'object' ? (value as Record<number, T>) : {};

export const portalPlacedOf = (state: GameState): PortalPlacement => asRecord<string>(state.levelState.portalPlaced);
export const portalOrientationsOf = (state: GameState): PortalOrientations =>
  asRecord<PortalStoneOrientation>(state.levelState.portalOrientations);

/** Where the hero stands to work on the Moon Gate's sockets. */
const portalApproach = (entity: PuzzleEntity) => ({ x: entity.x, y: entity.y + 4.8, zone: 1 });

/**
 * `{ type: 'catchNinja', entityId }`: the ninja is found (and can be traded with); a ninja who wants nothing
 * hands over its gift at once. Spotting it in time is still the View's (Phase 5).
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
const placePortalStone: ActionHandler = (state, action) => {
  const target = portalTarget(state, action);
  if (isRefusal(target)) return target;
  const { entity, section } = target;
  const itemId = String(action.itemId ?? '');
  if (!state.inventory.includes(itemId)) return rejectWith(state, 'not_in_inventory', entity.id);
  const current = portalPlacedOf(state)[section];
  if (current === itemId) return rejectWith(state, 'already_done', entity.id);
  if (current && !canFitInInventory(state.inventory, [itemId], current).fits) return rejectWith(state, 'inventory_full', entity.id);
  const s = copyState(state);
  const events: EngineEvent[] = [];
  const to = portalApproach(entity);
  s.hero = { ...s.hero, ...to };
  events.push({ type: 'HeroMoved', to, entityId: entity.id });
  s.inventory.splice(s.inventory.indexOf(itemId), 1);
  events.push({ type: 'ItemsConsumed', entityId: entity.id, items: [itemId] });
  if (current) {
    s.inventory.push(current);
    events.push({ type: 'ItemsGranted', entityId: entity.id, item: current, count: 1 });
  }
  s.levelState.portalPlaced = { ...portalPlacedOf(state), [section]: itemId };
  s.levelState.portalOrientations = { ...portalOrientationsOf(state), [section]: { ...DEFAULT_PORTAL_ORIENTATION } };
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
const rotatePortalStone: ActionHandler = (state, action) => {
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
  actions: { catchNinja, placePortalStone, removePortalStone, rotatePortalStone },

  initLevelState: (_puzzle, _level, init) => ({
    ninjaFoundIds: [...foundIds(init)],
    portalPlaced: { ...asRecord<string>(init.portalPlaced) },
    portalOrientations: { ...asRecord<PortalStoneOrientation>(init.portalOrientations) }
  }),

  canInteract(state, entity) {
    if (entity.id.startsWith('ninja_') && !foundIds(state.levelState).includes(entity.id) && !state.defeated.includes(entity.id)) {
      return { reason: 'hidden', entityId: entity.id };
    }
    return null;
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
  }
};
