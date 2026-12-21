/**
 * Ninja Garden engine rules (Phase 1 part): the garden has no zone gates, hidden ninjas cannot be clicked
 * until caught, and clicking the Moon Gate only inspects it (stones go in socket by socket).
 *
 * Catching ninjas, light/peeking, critters, the gong and the portal sockets stay in the View until Phase 5.
 */
import type { InteractContext, LevelRules, StepResult } from '../../engine/types.ts';
import { isSectionedPortal } from '../../logic/rules.ts';

const foundIds = (levelState: Record<string, unknown>): string[] =>
  Array.isArray(levelState.ninjaFoundIds) ? (levelState.ninjaFoundIds as string[]) : [];

export const ninjaGardenRules: LevelRules = {
  id: 'ninja_garden',
  ignoresZones: true,

  initLevelState: (_puzzle, _level, init) => ({
    ninjaFoundIds: [...foundIds(init)]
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
