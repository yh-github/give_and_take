/**
 * Air verification (docs/HEADLESS_ENGINE_PLAN.md Phase 4): delegates to `replaySolution` in `src/engine/replay.ts`
 * to measure both a literal player (no surfacing trips) and a diver (surfaces before drowning).
 */
import LEVEL_LOGIC_REGISTRY from '../../src/levels/logicRegistry.ts';
import { replaySolution } from '../../src/engine/index.ts';
import type { PuzzleData } from '../../src/types/index.ts';

export interface AirReplayOutcome {
  won: boolean;
  failure: string | null;
  refills: number;
  minAir: number;
  actions: number;
}

export interface AirReplayReport {
  levelId: string;
  literal: AirReplayOutcome;
  diver: AirReplayOutcome;
}

/** Replays `puzzle.solution` on `levelId` in the engine with air, as a literal player and as a diver. */
export function replayUnderAir(levelId: string, puzzle: PuzzleData): AirReplayReport {
  const level = LEVEL_LOGIC_REGISTRY[levelId];
  if (!level) throw new Error(`Unknown level "${levelId}"`);
  const literal = replaySolution(level, puzzle, { allowSurfacing: false });
  const diver = replaySolution(level, puzzle, { allowSurfacing: true });
  return {
    levelId,
    literal: {
      won: literal.won,
      failure: literal.failure,
      refills: literal.refills,
      minAir: literal.minAir ?? Number.NaN,
      actions: literal.actionsExecuted
    },
    diver: {
      won: diver.won,
      failure: diver.failure,
      refills: diver.refills,
      minAir: diver.minAir ?? Number.NaN,
      actions: diver.actionsExecuted
    }
  };
}
