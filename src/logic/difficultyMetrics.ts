/**
 * Difficulty metrics for the Level Checker (docs/HEADLESS_ENGINE_PLAN.md §5.5): what a player has to choose
 * between on the way to the goal, and which of those choices make the goal unreachable.
 *
 * The puzzle's solution is walked trade by trade in the engine's abstract mode. Free items (pickups, fish, boat
 * swaps) are always in the bag, and the bag has no size limit: the player can fetch them at any moment and has a
 * camp chest. So the numbers do not depend on the order in which the solver happened to collect things.
 *
 * `assessPuzzleDifficulty` (solver.ts) is a different, cheaper estimate that generators use to pick candidates.
 */
import { createGameStateWithLevel, legalActionsWithLevel, stepWithLevel } from '../engine/kernel.ts';
import type { Action, GameState, InteractAction, LegalActionsOptions, StepOptions } from '../engine/types.ts';
import { resolveLevelRules } from '../levels/rulesRegistry.ts';
import type { LevelDefinition, PuzzleData, PuzzleEntity } from '../types/index.ts';
import { isSegmentedRock, pickDefaultRockSegmentIndex } from './rules.ts';
import { solutionStepToAction, solvePuzzleWithMeta } from './solver.ts';

export interface DifficultyMetrics {
  /** Moments on the solution where at least two trades are on offer. */
  decisionPoints: number;
  /** Trades on offer per moment, on average. */
  branchingFactor: number;
  /** Trades on offer, over all moments, after which the goal can no longer be reached. */
  deadEnds: number;
  /** The different trades among `deadEnds`: one trap that stays open for five moments counts once. */
  traps: number;
  /** Most kinds of trade goods carried at once towards a later trade (free items do not count). */
  itemsInFlight: number;
  /** Trades whose outcome the search could not settle within its budget. They are not counted as dead ends. */
  undecided: number;
}

export interface DifficultyOptions {
  /** Search budget for each trade that is tried out. */
  maxProbeStates?: number;
}

const DEFAULT_PROBE_STATES = 20000;

const isFreePickup = (entity: PuzzleEntity): boolean =>
  Boolean(entity.isPreset && !entity.isGatekeeper && !entity.isGoal && !entity.requires?.length && entity.reward);

/** The most of each item that a single trade asks for. */
function largestDemands(entities: readonly PuzzleEntity[]): Map<string, number> {
  const demands = new Map<string, number>();
  for (const entity of entities) {
    const sections = (entity.portalSections ?? []).map(s => s.requiredItem);
    for (const list of [entity.requires ?? [], entity.returnRequires ?? [], sections]) {
      for (const item of list) {
        demands.set(item, Math.max(demands.get(item) ?? 0, list.filter(i => i === item).length));
      }
    }
  }
  return demands;
}

/** Kinds of trade goods carried at once, from when each was earned (`from`) to when it was last used (`to`). */
function peakKinds(carried: ReadonlyArray<{ item: string; from: number; to: number }>, moments: number): number {
  let peak = 0;
  for (let t = 0; t < moments; t++) {
    peak = Math.max(peak, new Set(carried.filter(c => c.from < t && t <= c.to).map(c => c.item)).size);
  }
  return peak;
}

const isSameTrade = (trade: InteractAction, action: Action): boolean =>
  action.type === 'interact' && trade.entityId === action.entityId && trade.segment === action.segment
  && String(trade.offer) === String(action.offer);

export function measureDifficulty(
  puzzle: PuzzleData,
  level: LevelDefinition,
  { maxProbeStates = DEFAULT_PROBE_STATES }: DifficultyOptions = {}
): DifficultyMetrics {
  const { puzzleEntities, goalEntityId } = puzzle;
  const rules = resolveLevelRules(level);
  const entityById = new Map(puzzleEntities.map(e => [e.id, e]));
  const demands = largestDemands(puzzleEntities);
  const stepOptions: StepOptions = { abstract: true, maxUnique: Infinity, entityById, rules };
  const legalOptions: LegalActionsOptions = {
    ...stepOptions,
    boatOfferedItems: [
      ...new Set([...(puzzleEntities.boatOfferedItems ?? []), puzzleEntities.boatOfferedItem].filter(i => i != null))
    ],
    boatTradeMap: puzzleEntities.boatTradeMap ?? {}
  };

  const apply = (state: GameState, action: Action) => stepWithLevel(state, action, level, stepOptions);
  const isWon = (state: GameState): boolean =>
    rules.isSolverGoalReached
      ? rules.isSolverGoalReached(state, level, goalEntityId)
      : state.defeated.includes(goalEntityId);

  const isMissing = (state: GameState, item: string): boolean =>
    state.inventory.filter(i => i === item).length < (demands.get(item) ?? 0);

  const isFreeAndWanted = (state: GameState, action: Action): boolean => {
    if (action.type === 'catchFish') return isMissing(state, String(action.fishType));
    if (action.type === 'boatTrade') return isMissing(state, String(action.itemId));
    if (action.type !== 'interact') return false;
    const entity = entityById.get(String(action.entityId))!;
    return isFreePickup(entity) && (!entity.isRepeatable || isMissing(state, entity.reward!));
  };

  /** Collects everything that is free from here. */
  const stockUp = (state: GameState): GameState => {
    for (;;) {
      const action = legalActionsWithLevel(state, level, legalOptions).find(a => isFreeAndWanted(state, a));
      if (!action) return state;
      state = apply(state, action).state;
    }
  };

  /** The trades a player could make now. Each item that a trader accepts instead of another is its own trade. */
  const tradesOnOffer = (state: GameState): InteractAction[] =>
    legalActionsWithLevel(state, level, legalOptions).filter((action): action is InteractAction => {
      // A stone placed in the Moon Gate can be taken back, so placing one is not a commitment.
      if (action.type !== 'interact') return false;
      const entity = entityById.get(String(action.entityId))!;
      if (entity.isPreset && !entity.requires?.length) return false;
      if (isSegmentedRock(entity)) {
        return !state.defeated.includes(entity.id)
          && action.segment === pickDefaultRockSegmentIndex(entity, state.defeated);
      }
      return Boolean(entity.reward || entity.isGatekeeper || entity.isGoal
        || entity.id === goalEntityId || entity.id === 'sea_witch');
    });

  const canStillWin = (state: GameState): boolean | 'undecided' => {
    const { result, exhausted } = solvePuzzleWithMeta(state.inventory, puzzleEntities, goalEntityId, level, {
      initialDef: state.defeated,
      initialTransformed: state.hero.form === 'merman',
      initialUnlockedMerman: Boolean(state.levelState.hasUnlockedMerman),
      initialHasTreasure: Boolean(state.levelState.hasDeepTreasure),
      initialLevelState: state.levelState,
      maxUnique: Infinity,
      maxStates: maxProbeStates
    });
    return exhausted ? 'undecided' : result !== null;
  };

  const offersPerMoment: number[] = [];
  const traps = new Set<string>();
  let deadEnds = 0;
  let undecided = 0;
  const carried: Array<{ item: string; from: number; to: number }> = [];
  const earned = new Map<string, number[]>();
  const earn = (item: string, count: number, moment: number) =>
    earned.set(item, [...(earned.get(item) ?? []), ...new Array<number>(count).fill(moment)]);
  for (const item of puzzle.startItems) earn(item, 1, -1);

  let state = createGameStateWithLevel(level, puzzle);
  let moment = 0;
  let previousEntityId: string | undefined;
  for (const solutionStep of puzzle.solution) {
    const entity = solutionStep.entityId ? entityById.get(solutionStep.entityId) : undefined;
    if (!entity || isFreePickup(entity)) continue;
    state = stockUp(state);
    const action = solutionStepToAction(solutionStep, entity)!;
    const result = apply(state, action);
    if (result.rejected) {
      throw new Error(`difficulty metrics: the solution is refused at "${entity.id}" (${result.rejected.reason})`);
    }

    // Hitting the same rock again, or the next phase of the same trade, carries out one decision.
    const isSameDecision = entity.id === previousEntityId;
    if (action.type === 'interact' && !isSameDecision && !isWon(result.state)) {
      const trades = tradesOnOffer(state);
      offersPerMoment.push(trades.length);
      for (const trade of trades) {
        const outcome = canStillWin(apply(state, trade).state);
        if (outcome === 'undecided' && !isSameTrade(trade, action)) undecided++;
        if (outcome === false) {
          if (isSameTrade(trade, action)) {
            throw new Error(`difficulty metrics: the search calls the solution's own trade "${entity.id}" a dead end`);
          }
          deadEnds++;
          traps.add(`${trade.entityId}|${trade.offer}`);
        }
      }
    }

    const offered = solutionStep.itemId ? [solutionStep.itemId] : solutionStep.usedItems ?? [];
    const consumed = result.events.flatMap(e => (e.type === 'ItemsConsumed' ? e.items : []));
    for (const item of consumed) {
      const from = earned.get(item)?.shift();
      if (from !== undefined) carried.push({ item, from, to: moment });
    }
    for (const item of new Set(offered)) {
      const from = consumed.includes(item) ? undefined : earned.get(item)?.[0];
      if (from !== undefined) carried.push({ item, from, to: moment });
    }
    for (const event of result.events) {
      if (event.type === 'ItemsGranted') earn(event.item, event.count, moment);
    }
    state = result.state;
    previousEntityId = entity.id;
    moment++;
  }

  return {
    decisionPoints: offersPerMoment.filter(n => n >= 2).length,
    branchingFactor: offersPerMoment.reduce((a, b) => a + b, 0) / Math.max(1, offersPerMoment.length),
    deadEnds,
    traps: traps.size,
    itemsInFlight: peakKinds(carried, moment),
    undecided
  };
}
