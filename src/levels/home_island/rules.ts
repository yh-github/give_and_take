/**
 * River Island. Trades, the troll and the goal are the ordinary ones. New here: what grows wild runs out. A place has
 * a few apples (flowers, fish, mushrooms) within reach, and each one picked grows back after a while.
 */
import { copyState, unchanged } from '../../engine/results.ts';
import type { GameState, LevelRules } from '../../engine/types.ts';
import type { PuzzleEntity } from '../../types/index.ts';

/** For each place, when (on the game's clock) each thing picked there will have grown back. */
type Regrowing = Record<string, number[]>;

const regrowingOf = (state: GameState): Regrowing => (state.levelState.regrowing as Regrowing | undefined) ?? {};

/** How many are left to pick at `entity`, or `null` for anything that is not a foraging place. */
export function stockLeft(state: GameState, entity: PuzzleEntity): number | null {
  if (typeof entity.stock !== 'number') return null;
  return Math.max(0, entity.stock - (regrowingOf(state)[entity.id]?.length ?? 0));
}

/** Three ways out: down the mine, down the river on a raft, or behind the falls into the deep caves. */
const ENDINGS: Record<string, string> = { miner: 'cave', raft_dock: 'sea', hollow: 'deep' };

export const homeIslandRules: LevelRules = {
  id: 'home_island',
  zone2GatekeeperId: 'troll',
  stockLeft,

  initLevelState: (_puzzle, _level, init) => ({ regrowing: init.regrowing ?? {} }),

  isVictory: (_state, entity, defaultWin) => defaultWin || entity.id in ENDINGS,
  victoryOutcome: (_state, entity) => ENDINGS[entity.id],

  // The solver may take what it needs: everything grows back.
  canInteract: (state, entity, _level, options) =>
    !options?.abstract && stockLeft(state, entity) === 0 ? { reason: 'on_cooldown', entityId: entity.id } : null,

  afterAction(_before, action, result, { options }) {
    if (options?.abstract || action.type !== 'interact' || result.rejected) return result;
    const place = result.state.puzzle.puzzleEntities.find(e => e.id === action.entityId);
    if (typeof place?.stock !== 'number' || !result.events.some(e => e.type === 'ItemsGranted')) return result;
    const state = copyState(result.state);
    const regrowing = regrowingOf(state);
    state.levelState.regrowing = {
      ...regrowing,
      [place.id]: [...(regrowing[place.id] ?? []), state.clockMs + Number(place.regrowMs)]
    };
    return { ...result, state };
  },

  tick(state) {
    const regrowing = Object.entries(regrowingOf(state));
    if (!regrowing.some(([, times]) => times.some(at => at <= state.clockMs))) return unchanged(state);
    const next = regrowing
      .map(([id, times]) => [id, times.filter(at => at > state.clockMs)] as const)
      .filter(([, times]) => times.length > 0);
    return unchanged({ ...state, levelState: { ...state.levelState, regrowing: Object.fromEntries(next) } });
  },

  // An undone apple hangs on its tree again, but time does not run backwards.
  resumeUndone: (restored, current) => ({ ...restored, clockMs: current.clockMs }),

  entityView: {
    persistentPresetIds: [],
    hideGenericExitBadge: true
  }
};
