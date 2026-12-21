/**
 * Engine scenario driver (HEADLESS_ENGINE_PLAN.md Phase 1): `init` → `createGameState`, `step` → engine
 * `step()`, `observe` → plain selectors over `GameState`. Undo is a stack of previous `GameState`s pushed
 * whenever a step reports `undoable` (§2.1; Phase 2 moves the stack into the engine).
 *
 * Scenarios that need a mechanic the engine does not model yet are reported by `supports()` and stay
 * legacy-only until their phase lands (camp chest → Phase 2, air/fishing/boats → Phase 4, ninja catching
 * and the Moon Gate → Phase 5).
 */
import LEVEL_LOGIC_REGISTRY from '../../src/levels/logicRegistry.ts';
import { createGameState, getLevelRules, step as engineStep } from '../../src/engine/index.ts';
import type { Action, GameState } from '../../src/engine/index.ts';
import { isCampChestItem, isHeroAtCamp } from '../../src/logic/campChest.ts';
import { isDivingLevel } from '../../src/logic/underwater.ts';
import type { LevelDefinition, PuzzleData } from '../../src/types/index.ts';
import { loadFrozenPuzzle, type FrozenPuzzleLevelId } from '../fixtures/puzzleFixtures.ts';
import type {
  ObservedState,
  Scenario,
  ScenarioAction,
  ScenarioDriver,
  ScenarioFixture,
  ScenarioSettings,
  StateExpectation,
  StepOutcome
} from './types.ts';

export interface EngineDriverState {
  level: LevelDefinition;
  game: GameState;
  history: GameState[];
}

const CORE_ACTIONS = new Set(['interact', 'undo']);
/** Expectation fields for mechanics the engine does not model yet. */
const UNMODELLED_FIELDS: ReadonlyArray<keyof StateExpectation> = ['air', 'outOfAir', 'portalPlaced'];

function levelOf(levelId: string): LevelDefinition {
  const level = LEVEL_LOGIC_REGISTRY[levelId];
  if (!level) throw new Error(`Unknown level "${levelId}"`);
  return level;
}

function resolvePuzzle(fixture: ScenarioFixture): PuzzleData {
  if (fixture.puzzle === 'frozen') return loadFrozenPuzzle(fixture.level as FrozenPuzzleLevelId);
  return structuredClone(fixture.puzzle);
}

/** Why the engine cannot run `scenario` yet (`null` = it can). */
export function engineSupports(scenario: Scenario): string | null {
  const level = levelOf(scenario.fixture.level);
  const levelActions = new Set(Object.keys(getLevelRules(level.id).actions ?? {}));
  const unsupported = scenario.actions.find(a => !CORE_ACTIONS.has(a.type) && !levelActions.has(a.type));
  if (unsupported) return `action "${unsupported.type}" is not an engine action on ${level.id} yet`;
  if (scenario.fixture.start?.air !== undefined) return 'air is not modelled by the engine yet (Phase 4)';
  const checks: StateExpectation[] = [scenario.expect, ...scenario.actions.flatMap(a => (a.then ? [a.then] : []))];
  for (const check of checks) {
    const field = UNMODELLED_FIELDS.find(f => check[f] !== undefined);
    if (field) return `checks "${field}", which the engine does not model yet`;
  }
  if (scenario.actions.some(a => a.then?.rejected === 'not_enough_air')) return 'air is not modelled by the engine yet (Phase 4)';
  return null;
}

export const engineDriver: ScenarioDriver<EngineDriverState> = {
  name: 'engine (src/engine step)',

  supports: engineSupports,

  init(fixture: ScenarioFixture, settings: ScenarioSettings): EngineDriverState {
    const level = levelOf(fixture.level);
    const puzzle = resolvePuzzle(fixture);
    const start = fixture.start ?? {};
    const game = createGameState(level, puzzle, {
      settings: { ...settings },
      inventory: start.inventory,
      defeated: start.defeated,
      unlockedZones: start.unlockedZones,
      campItems: start.campItems,
      hero: start.hero,
      form: start.isTransformed === undefined ? undefined : start.isTransformed ? 'merman' : 'human',
      levelState: {
        hasUnlockedMerman: Boolean(start.hasUnlockedMerman || start.isTransformed),
        ninjaFoundIds: start.ninjaFoundIds ?? []
      }
    });
    return { level, game, history: [] };
  },

  step(state: EngineDriverState, action: ScenarioAction): StepOutcome<EngineDriverState> {
    if (action.type === 'undo') {
      if (state.history.length === 0) return { state, rejected: 'nothing_to_undo' };
      return {
        state: { ...state, game: state.history[state.history.length - 1], history: state.history.slice(0, -1) }
      };
    }
    const result = engineStep(state.game, action as Action, state.level);
    const next: EngineDriverState = {
      level: state.level,
      game: result.state,
      history: result.undoable ? [...state.history, state.game] : state.history
    };
    return result.rejected ? { state: next, rejected: result.rejected.reason } : { state: next };
  },

  observe(state: EngineDriverState): ObservedState {
    const { game, level } = state;
    const campPos = game.puzzle.geometry?.campPos || level.campPos;
    const ls = game.levelState;
    return {
      inventory: [...game.inventory],
      defeated: [...game.defeated],
      unlockedZones: [...game.unlockedZones],
      chest: game.campItems.filter(ci => isCampChestItem(game.levelId, ci)).map(ci => ci.id),
      worldItems: game.campItems.filter(ci => !isCampChestItem(game.levelId, ci)).map(ci => ci.id),
      air: isDivingLevel(level) ? Number.NaN : null,
      isTransformed: game.hero.form === 'merman',
      hasUnlockedMerman: Boolean(ls.hasUnlockedMerman),
      status: game.status,
      outOfAir: false,
      hero: { x: game.hero.x, y: game.hero.y, zone: game.hero.zone },
      atCamp: isHeroAtCamp(level, game.hero, campPos, 1),
      historyDepth: state.history.length,
      ninjaFoundIds: Array.isArray(ls.ninjaFoundIds) ? [...(ls.ninjaFoundIds as string[])] : [],
      portalPlaced: {}
    };
  }
};
