/**
 * Air verification (docs/HEADLESS_ENGINE_PLAN.md Phase 4): does a certified sea puzzle's solution win in the engine
 * under air? The solver plans without air, so this replays its solution through `step` with air on.
 *
 * Two players are measured:
 * - **literal**: plays the solution's actions exactly (no trips for air). Shows how often the certified path
 *   alone would drown the diver.
 * - **diver**: the same actions, but before an action that would leave a human out of air (or be refused on the
 *   last breath) it first swims to the surface / the wreck's air pocket (`swimToSurface`, which refills). This
 *   is what a player does with the air button; the puzzle is "winnable under air" when this player wins.
 */
import LEVEL_LOGIC_REGISTRY from '../../src/levels/logicRegistry.ts';
import { createGameState, step } from '../../src/engine/index.ts';
import type { Action, GameState, StepResult } from '../../src/engine/index.ts';
import type { LevelDefinition, PuzzleData } from '../../src/types/index.ts';
import { solutionToSteps } from './solutionReplay.ts';

export interface AirReplayOutcome {
  won: boolean;
  /** Why it did not win (first failing action), if it did not. */
  failure: string | null;
  /** `swimToSurface` trips the diver inserted. */
  refills: number;
  /** Lowest air seen after any action (a human's margin). */
  minAir: number;
  actions: number;
}

export interface AirReplayReport {
  levelId: string;
  literal: AirReplayOutcome;
  diver: AirReplayOutcome;
}

const isDrowning = (r: StepResult) => Boolean(r.state.levelState.outOfAir);
const airOf = (s: GameState) => (typeof s.levelState.air === 'number' ? (s.levelState.air as number) : Number.NaN);

function play(level: LevelDefinition, puzzle: PuzzleData, actions: Action[], diver: boolean): AirReplayOutcome {
  let state = createGameState(level, puzzle);
  let refills = 0;
  let minAir = airOf(state);
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    let result = step(state, action, level);
    const wouldDrown = isDrowning(result) || result.rejected?.reason === 'not_enough_air';
    if (diver && wouldDrown) {
      const surfaced = step(state, { type: 'swimToSurface' }, level);
      if (!surfaced.rejected && surfaced.state !== state) {
        refills++;
        state = surfaced.state;
        result = step(state, action, level);
      }
    }
    if (isDrowning(result)) {
      return { won: false, failure: `step ${i} ${describe(action)}: out of air`, refills, minAir: 0, actions: actions.length };
    }
    if (result.rejected) {
      return {
        won: false,
        failure: `step ${i} ${describe(action)}: rejected (${result.rejected.reason})`,
        refills,
        minAir,
        actions: actions.length
      };
    }
    state = result.state;
    if (state.hero.form === 'human') minAir = Math.min(minAir, airOf(state));
  }
  return {
    won: state.status === 'won',
    failure: state.status === 'won' ? null : `ended ${state.status} after ${actions.length} actions`,
    refills,
    minAir,
    actions: actions.length
  };
}

function describe(action: Action): string {
  const a = action as Record<string, unknown>;
  return [a.type, a.entityId ?? a.itemId ?? a.fishType, Array.isArray(a.offer) ? `[${(a.offer as string[]).join(',')}]` : '']
    .filter(Boolean)
    .join(' ');
}

/** Replays `puzzle.solution` on `levelId` in the engine with air, as a literal player and as a diver. */
export function replayUnderAir(levelId: string, puzzle: PuzzleData): AirReplayReport {
  const level = LEVEL_LOGIC_REGISTRY[levelId];
  if (!level) throw new Error(`Unknown level "${levelId}"`);
  const actions = solutionToSteps(levelId, puzzle).map(({ then: _then, ...action }) => action as Action);
  return {
    levelId,
    literal: play(level, puzzle, actions, false),
    diver: play(level, puzzle, actions, true)
  };
}
