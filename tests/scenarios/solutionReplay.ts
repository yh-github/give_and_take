/**
 * Turns a generator `solution` (SolutionStep[]) into scenario actions, so every frozen fixture's certified
 * solution can be replayed through the same runner/driver as the hand-written scenarios.
 *
 * The solver's steps are abstract; the translation adds the clicks a player needs around them:
 * - Ninja Garden: catch a hidden ninja before trading with it; portal sockets are filled with
 *   `placePortalStone` and rotated until they match.
 * - Caves: the solver stops at the goal rock; the player still walks into the exit/treasure to win.
 * - Ship Wreck v2: the solver stops at the strongroom's guardian; the player still bursts the chest open.
 */
import { isPortalSectionMatched, rotatePortalOrientation, DEFAULT_PORTAL_ORIENTATION } from '../../src/levels/ninja_garden/logic.ts';
import { isSectionedPortal } from '../../src/logic/rules.ts';
import { getLevelRules } from '../../src/levels/rulesRegistry.ts';
import { STRONGROOM_CHEST_CLICKS } from '../../src/levels/sea_shared/rules.ts';
import type { PortalStoneOrientation, PuzzleData, SolutionStep } from '../../src/types/index.ts';
import type { ScenarioAction, ScenarioStep } from './types.ts';

const unique = (items: readonly string[]): string[] => Array.from(new Set(items));

function stepToActions(levelId: string, puzzle: PuzzleData, step: SolutionStep, caught: Set<string>): ScenarioAction[] {
  if (step.isEnvironmentAction) {
    if (step.isBoatTrade) {
      return [{ type: 'boatTrade', itemId: step.itemId!, reqItem: step.reqItem || 'fish' }];
    }
    return [{ type: 'catchFish', fishType: step.itemId! }];
  }
  const entity = puzzle.puzzleEntities.find(e => e.id === step.entityId);
  if (!entity) throw new Error(`Solution references unknown entity "${step.entityId}"`);
  const offer = step.itemId ? [step.itemId] : unique(step.usedItems ?? []);

  if (levelId === 'ninja_garden' && isSectionedPortal(entity) && typeof step.segmentIndex === 'number') {
    const sec = entity.portalSections!.find(s => s.index === step.segmentIndex)!;
    const actions: ScenarioAction[] = [
      { type: 'placePortalStone', entityId: entity.id, section: sec.index, itemId: offer[0] }
    ];
    let orient: PortalStoneOrientation = { ...DEFAULT_PORTAL_ORIENTATION };
    for (let i = 0; i < 4 && !isPortalSectionMatched(sec, offer[0], orient); i++) {
      orient = rotatePortalOrientation(orient);
      actions.push({ type: 'rotatePortalStone', entityId: entity.id, section: sec.index });
    }
    return actions;
  }

  const actions: ScenarioAction[] = [];
  if (levelId === 'ninja_garden' && entity.id.startsWith('ninja_') && !caught.has(entity.id)) {
    caught.add(entity.id);
    actions.push({ type: 'catchNinja', entityId: entity.id });
  }
  actions.push({
    type: 'interact',
    entityId: entity.id,
    offer,
    ...(typeof step.segmentIndex === 'number' ? { segment: step.segmentIndex } : {})
  });
  return actions;
}

/** The scenario steps that replay `puzzle.solution`, followed by the finishing click(s) the player needs. */
export function solutionToSteps(levelId: string, puzzle: PuzzleData): ScenarioStep[] {
  const caught = new Set<string>();
  const steps: ScenarioStep[] = puzzle.solution.flatMap(step => stepToActions(levelId, puzzle, step, caught));
  // Cave goals: the solver ends on the last barrier; the exit / treasure pickup is the winning click.
  // One click wins (a cave treasure collects every treasure at once).
  const finishers = puzzle.puzzleEntities.filter(e => e.isExit || e.isTreasure);
  const solvedIds = new Set(puzzle.solution.map(s => s.entityId));
  if (finishers.length > 0 && !finishers.some(f => solvedIds.has(f.id))) {
    steps.push({ type: 'interact', entityId: finishers[0].id, offer: [] });
  }
  if (getLevelRules(levelId).sea?.strongroom) {
    for (let i = 0; i < STRONGROOM_CHEST_CLICKS; i++) steps.push({ type: 'openStrongroom' });
  }
  return steps;
}
