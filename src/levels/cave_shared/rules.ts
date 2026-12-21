/**
 * Shared cave rules (docs/HEADLESS_ENGINE_PLAN.md §2.4 `cave_shared`), composed by `underground` and `deep_cave`:
 * - **rocks and rock segments**: pickaxe rocks drop loot that does not fit on the floor; the hero walks to the
 *   segment being hit; trading with the goal does not win (the treasure hoard does);
 * - **chasms / guardians**: what the walk goes around (`occluderType`);
 * - **treasure hoard**: clicking a treasure collects them all and wins;
 * - **peeking**: a locked creature's wants can be read across the barrier (`inspectsAcrossBarrier`);
 * - **braziers**: the `lightBrazier` action (Abyssal Descent); lit braziers live in `levelState.litBraziers`;
 * - **geometry and light** (`cave`): corridor walls, camp-fire radius, minimum world height, read by the
 *   reachability/visibility selectors in `src/engine/selectors.ts`.
 * Crates (searchable containers) and pickaxe trades are core rules (`src/engine/interact.ts`).
 */
import type {
  ActionHandler,
  CaveConfig,
  GameState,
  HeroPos,
  LevelRules,
  LevelState
} from '../../engine/types.ts';
import { copyState, rejectWith } from '../../engine/results.ts';
import { isSegmentedRock } from '../../logic/rules.ts';
import { getSegmentedRockSegmentCenter } from '../../logic/visibility.ts';
import type { PuzzleEntity } from '../../types/index.ts';

const isChasm = (entity: PuzzleEntity) => Boolean(entity.isGatekeeper && entity.gateType === 'chasm');
const isGuardian = (entity: PuzzleEntity) => Boolean(entity.isGatekeeper && entity.gateType === 'guardian');

/** A rock the pickaxe breaks (a rock gatekeeper or an extra rock); not a chasm, guardian or the final gate. */
export function isCaveRock(entity: PuzzleEntity): boolean {
  return Boolean(
    (entity.isGatekeeper && entity.id !== 'final_gate' && !isChasm(entity) && !isGuardian(entity)) || entity.isExtraRock
  );
}

/** Lit cave braziers (`levelState.litBraziers`). */
export function litBraziersOf(state: GameState): string[] {
  const lit = state.levelState.litBraziers;
  return Array.isArray(lit) ? (lit as string[]) : [];
}

/** Walk to a cave brazier and light it (`{ type: 'lightBrazier', brazierId, arrivalPos? }`). */
const lightBrazier: ActionHandler = (state, action) => {
  const brazierId = String(action.brazierId);
  const brazier = state.puzzle.geometry?.braziers?.find(b => b.id === brazierId);
  if (!brazier) return rejectWith(state, 'unknown_entity');
  if (!state.unlockedZones.includes(brazier.zone)) {
    const gate = state.puzzle.puzzleEntities.find(
      ent => ent.isGatekeeper && !state.defeated.includes(ent.id) && ent.unlocksZones?.includes(brazier.zone)
    );
    return rejectWith(state, 'zone_locked', gate?.id);
  }
  const s = copyState(state);
  const arrival = (action.arrivalPos as HeroPos | undefined) ?? { x: brazier.x, y: brazier.y, zone: brazier.zone };
  s.hero = { ...s.hero, x: arrival.x, y: arrival.y, zone: arrival.zone };
  const lit = litBraziersOf(state);
  s.levelState.litBraziers = lit.includes(brazierId) ? lit : [...lit, brazierId];
  return {
    state: s,
    events: [
      { type: 'HeroMoved', to: { x: brazier.x, y: brazier.y, zone: brazier.zone } },
      { type: 'LevelEvent', name: 'brazierLit', data: { brazierId, alreadyLit: lit.includes(brazierId) } }
    ],
    undoable: true
  };
};

export interface CaveRulesOptions extends Partial<LevelRules> {
  id: string;
  cave: CaveConfig;
}

/** A cave level's rules: the shared cave mechanics plus the level's own hooks (`options`). */
export function createCaveRules(options: CaveRulesOptions): LevelRules {
  const { cave } = options;
  return {
    initLevelState: (_puzzle, _level, init: LevelState) => ({
      litBraziers: Array.isArray(init.litBraziers) ? [...(init.litBraziers as string[])] : []
    }),
    actions: { lightBrazier },
    isBreakableRock: isCaveRock,
    occluderType: entity => (isCaveRock(entity) ? 'rock' : isChasm(entity) ? 'chasm' : isGuardian(entity) ? 'guardian' : null),
    collectsTreasureHoard: true,
    // The goal is reached through the treasure hoard, never by a trade.
    isVictory: () => false,
    inspectsAcrossBarrier: (state, entity, selection) =>
      !entity.isPreset &&
      selection.length === 0 &&
      !state.defeated.includes(entity.id) &&
      Boolean(entity.requires && entity.requires.length > 0),
    approachPoint: (_state, entity, segment) =>
      isSegmentedRock(entity) && typeof segment === 'number' && segment >= 0
        ? getSegmentedRockSegmentCenter(entity, segment, cave.walls)
        : null,
    ...options
  };
}
