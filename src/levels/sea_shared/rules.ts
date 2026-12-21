/**
 * Sea levels' engine rules (Under the Sea, Ship Wreck, Ship Wreck v2): open water (no zone gates), the Sea
 * Witch transformation, Ship Wreck air pockets, the dolphin and the Giant Octopus approach.
 *
 * Phase 1 covers what the generic trade flow needs. Air, fishing, boats, kelp, sand mounds and the
 * dolphin ride itself are still played by the View and move here in Phase 4.
 */
import type { GameState, InteractContext, LevelRules, Rejection } from '../../engine/types.ts';
import { isShipwreckAirPocketPos } from '../../logic/underwater.ts';
import type { LevelDefinition, PuzzleEntity } from '../../types/index.ts';

export const SEA_WITCH_ID = 'sea_witch';
export const DOLPHIN_ID = 'dolphin_1';
export const GIANT_OCTOPUS_ID = 'giant_octopus';
/** Where the hero stops in front of the Giant Octopus (its body fills the wreck's mouth). */
export const GIANT_OCTOPUS_APPROACH = { x: 54, y: 89 } as const;

type SeaVariant = 'underwater' | 'shipwreck' | 'shipwreck_v2';

const isMerman = (state: GameState) => state.hero.form === 'merman';
const flag = (state: GameState, key: string) => Boolean(state.levelState[key]);

function createSeaRules(variant: SeaVariant): LevelRules {
  const isWreck = variant === 'shipwreck' || variant === 'shipwreck_v2';
  return {
    id: variant,
    ignoresZones: true,

    initLevelState: (_puzzle, _level, init) => ({
      hasUnlockedMerman: Boolean(init.hasUnlockedMerman),
      hasDeepTreasure: Boolean(init.hasDeepTreasure)
    }),

    canInteract(state: GameState, entity: PuzzleEntity, level: LevelDefinition): Rejection | null {
      // Ship Wreck: a merman cannot reach the dry air pockets (or anything that needs legs).
      if (isWreck && isMerman(state) && (entity.requiresHuman || isShipwreckAirPocketPos(variant, entity.x, entity.y))) {
        return { reason: 'requires_human', entityId: entity.id };
      }
      // Deep zones beyond the Sea Witch need the merman form (levels that do not start transformed).
      const witch = level.mechanics.hasTransformation
        ? state.puzzle.puzzleEntities.find(e => e.id === SEA_WITCH_ID)
        : null;
      if (
        variant !== 'underwater' &&
        !level.mechanics.startsTransformed &&
        witch &&
        !isMerman(state) &&
        entity.zone > (witch.zone || 2)
      ) {
        return { reason: 'requires_transformation', entityId: witch.id };
      }
      return null;
    },

    approachPoint: (_state, entity) => (entity.id === GIANT_OCTOPUS_ID ? { ...GIANT_OCTOPUS_APPROACH } : null),

    allowsFreeInspect: (_state, entity) => entity.id === GIANT_OCTOPUS_ID,

    tradeState: state => ({
      isTransformed: isMerman(state),
      hasUnlockedMerman: flag(state, 'hasUnlockedMerman'),
      hasDeepTreasure: flag(state, 'hasDeepTreasure')
    }),

    beforeTrade(ctx: InteractContext): Rejection | null {
      // Under the Sea: the witch has nothing more to offer a merman.
      if (variant === 'underwater' && ctx.entity.id === SEA_WITCH_ID && isMerman(ctx.state)) {
        return { reason: 'already_done', entityId: ctx.entity.id };
      }
      return null;
    },

    onTradeAccepted(ctx: InteractContext): void {
      const { entity, state, events } = ctx;
      if (variant === 'underwater') {
        if (entity.id === SEA_WITCH_ID && !isMerman(state)) {
          state.hero.form = 'merman';
          state.levelState.hasUnlockedMerman = true;
          events.push({ type: 'HeroTransformed', form: 'merman', entityId: entity.id });
        }
        if (entity.isGoal) {
          state.levelState.hasDeepTreasure = true;
          events.push({ type: 'LevelEvent', name: 'deepTreasureFound', entityId: entity.id });
        }
      } else if (entity.id === SEA_WITCH_ID) {
        // Ship Wreck: the witch gives the hero legs back (the View refills air when the form flips).
        state.hero.form = 'human';
        events.push({ type: 'HeroTransformed', form: 'human', entityId: entity.id });
      }
      if (entity.id === DOLPHIN_ID) {
        events.push({ type: 'LevelEvent', name: 'dolphinRide', entityId: entity.id });
      }
    },

    keepsEntityAfterTrade: (_state, entity) =>
      entity.id === DOLPHIN_ID || (variant === 'underwater' && entity.id === SEA_WITCH_ID),

    // Ship Wreck v2: satisfying the Marooned Spirit opens the strongroom; the chest click wins.
    isVictory: (_state, entity, defaultWin) =>
      variant === 'shipwreck_v2' && entity.id === 'marooned_spirit' ? false : defaultWin
  };
}

export const underwaterRules = createSeaRules('underwater');
export const shipwreckRules = createSeaRules('shipwreck');
export const shipwreckV2Rules = createSeaRules('shipwreck_v2');
