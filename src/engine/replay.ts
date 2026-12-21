/**
 * Replays a certified `puzzle.solution` through the full live engine (`step`) to verify that
 * every shipped puzzle is genuinely winnable under the real game rules (including air on sea levels).
 * Shared by `generator.ts` (certification) and the test suites (`solutionReplay.ts`, `airReplay.ts`).
 */
import { DEFAULT_PORTAL_ORIENTATION, isPortalSectionMatched, rotatePortalOrientation } from '../levels/ninja_garden/logic.ts';
import { getLevelRules } from '../levels/rulesRegistry.ts';
import { isSectionedPortal } from '../logic/rules.ts';
import { isDivingLevel } from '../logic/underwater.ts';
import type { LevelDefinition, PortalStoneOrientation, PuzzleData, SolutionStep } from '../types/index.ts';
import { createGameStateWithLevel, stepWithLevel } from './kernel.ts';
import type { Action, GameState, StepResult } from './types.ts';

const STRONGROOM_CLICKS = 3;
const unique = (items: readonly string[]): string[] => Array.from(new Set(items));

function solutionStepToActions(
  levelId: string,
  puzzle: PuzzleData,
  solStep: SolutionStep,
  caught: Set<string>
): Action[] {
  if (solStep.isEnvironmentAction) {
    if (solStep.isBoatTrade) {
      return [{ type: 'boatTrade', itemId: solStep.itemId!, reqItem: solStep.reqItem || 'fish' }];
    }
    return [{ type: 'catchFish', fishType: solStep.itemId! }];
  }
  const entity = puzzle.puzzleEntities.find(e => e.id === solStep.entityId);
  if (!entity) throw new Error(`Solution references unknown entity "${solStep.entityId}"`);
  const offer = solStep.itemId ? [solStep.itemId] : unique(solStep.usedItems ?? []);

  if (levelId === 'ninja_garden' && isSectionedPortal(entity) && typeof solStep.segmentIndex === 'number') {
    const sec = entity.portalSections!.find(s => s.index === solStep.segmentIndex)!;
    const actions: Action[] = [
      { type: 'placePortalStone', entityId: entity.id, section: sec.index, itemId: offer[0] }
    ];
    let orient: PortalStoneOrientation = { ...DEFAULT_PORTAL_ORIENTATION };
    for (let i = 0; i < 4 && !isPortalSectionMatched(sec, offer[0], orient); i++) {
      orient = rotatePortalOrientation(orient);
      actions.push({ type: 'rotatePortalStone', entityId: entity.id, section: sec.index });
    }
    return actions;
  }

  const actions: Action[] = [];
  if (levelId === 'ninja_garden' && entity.id.startsWith('ninja_') && !caught.has(entity.id)) {
    caught.add(entity.id);
    actions.push({ type: 'catchNinja', entityId: entity.id });
  }
  actions.push({
    type: 'interact',
    entityId: entity.id,
    offer,
    ...(typeof solStep.segmentIndex === 'number' ? { segment: solStep.segmentIndex } : {})
  });
  return actions;
}

/** Converts `puzzle.solution` into concrete player actions, adding the finishing click(s) per level. */
export function solutionToActions(levelId: string, puzzle: PuzzleData): Action[] {
  const caught = new Set<string>();
  const actions: Action[] = puzzle.solution.flatMap(solStep => solutionStepToActions(levelId, puzzle, solStep, caught));
  const finishers = puzzle.puzzleEntities.filter(e => e.isExit || e.isTreasure);
  const solvedIds = new Set(puzzle.solution.map(s => s.entityId));
  if (finishers.length > 0 && !finishers.some(f => solvedIds.has(f.id))) {
    actions.push({ type: 'interact', entityId: finishers[0].id, offer: [] });
  }
  if (getLevelRules(levelId).sea?.strongroom) {
    for (let i = 0; i < STRONGROOM_CLICKS; i++) actions.push({ type: 'openStrongroom' });
  }
  return actions;
}

export interface ReplayOptions {
  /**
   * On diving levels, insert a `swimToSurface` refill whenever the next action would drown the hero.
   *
   * Phase 4/6 certification policy (Option 2): `generateLevelPuzzle` passes `allowSurfacing: true` so
   * Under the Sea Expert (play-tested and balanced, requiring 1 surfacing trip across 100/100 seeds with
   * min air 3) stays certified without raising max air (which would trivialize air across all sea levels)
   * or making the BFS solver air-aware (which expands the search space for no gameplay benefit).
   * Trade-off: `puzzle.solution` records quest order, not necessarily a single-breath path.
   */
  allowSurfacing?: boolean;
}

export interface ReplayResult {
  won: boolean;
  state: GameState;
  actionsExecuted: number;
  refills: number;
  minAir: number | null;
  failure: string | null;
}

function describeAction(action: Action): string {
  const a = action as Record<string, unknown>;
  return [a.type, a.entityId ?? a.itemId ?? a.fishType, Array.isArray(a.offer) ? `[${(a.offer as string[]).join(',')}]` : '']
    .filter(Boolean)
    .join(' ');
}

const isDrowning = (r: StepResult) => Boolean(r.state.levelState.outOfAir);
const airOf = (s: GameState) => (typeof s.levelState.air === 'number' ? (s.levelState.air as number) : Number.NaN);

/**
 * Replays `puzzle.solution` through the real engine `step()`.
 * With `allowSurfacing: true` (used by `certifyPuzzle` in `src/logic/generator.ts`), diving levels insert
 * `swimToSurface` refills whenever an action would hit 0 air — see `ReplayOptions.allowSurfacing` for the
 * Phase 4/6 trade-offs.
 */
export function replaySolution(
  level: LevelDefinition,
  puzzle: PuzzleData,
  options: ReplayOptions = {}
): ReplayResult {
  const allowSurfacing = Boolean(options.allowSurfacing);
  const diving = isDivingLevel(level);
  const actions = solutionToActions(level.id, puzzle);
  let state = createGameStateWithLevel(level, puzzle);
  let refills = 0;
  let minAir: number | null = diving ? airOf(state) : null;

  for (let i = 0; i < actions.length; i++) {
    if (state.status === 'won') {
      return { won: true, state, actionsExecuted: i, refills, minAir, failure: null };
    }
    const action = actions[i];
    let result = stepWithLevel(state, action, level);
    if (diving && allowSurfacing && (isDrowning(result) || result.rejected?.reason === 'not_enough_air')) {
      const surfaced = stepWithLevel(state, { type: 'swimToSurface' }, level);
      if (!surfaced.rejected && surfaced.state !== state) {
        refills++;
        state = surfaced.state;
        result = stepWithLevel(state, action, level);
      }
    }
    if (diving && isDrowning(result)) {
      return {
        won: false,
        state: result.state,
        actionsExecuted: i + 1,
        refills,
        minAir: 0,
        failure: `step ${i} ${describeAction(action)}: out of air`
      };
    }
    if (result.rejected) {
      return {
        won: false,
        state: result.state,
        actionsExecuted: i + 1,
        refills,
        minAir,
        failure: `step ${i} ${describeAction(action)}: rejected (${result.rejected.reason})`
      };
    }
    state = result.state;
    if (diving && state.hero.form === 'human') {
      const a = airOf(state);
      if (Number.isFinite(a)) minAir = minAir === null ? a : Math.min(minAir, a);
    }
  }

  return {
    won: state.status === 'won',
    state,
    actionsExecuted: actions.length,
    refills,
    minAir,
    failure: state.status === 'won' ? null : `ended ${state.status} after ${actions.length} actions`
  };
}
