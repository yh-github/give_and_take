/**
 * Headless BFS puzzle solver, greedy simulator, and difficulty assessor built on the engine's
 * `legalActions` + `step` (in geometry-free abstract mode, §2.5).
 *
 * This file contains search, state canonicalization, move ordering, and metrics ONLY —
 * zero duplicated game rules and zero `level.id` branches.
 */
import { DEEP_CAVE_SLOT_HEIGHT, MAX_UNIQUE_ITEMS, SOLVER_MAX_ITERS } from '../constants.ts';
import {
  createGameStateWithLevel as createGameState,
  legalActionsWithLevel as legalActions,
  stepWithLevel as step
} from '../engine/kernel.ts';
import type { Action, GameState, LegalActionsOptions, StepOptions } from '../engine/types.ts';
import { resolveLevelRules } from '../levels/rulesRegistry.ts';
import { recordSolve } from './generationDiagnostics.ts';
import { uniqueCount } from './navigation.ts';
import {
  getBrokenRockSegmentIndices,
  getCompletedPortalSectionIndices,
  hasAdjacentBrokenGap,
  isSectionedPortal,
  isSegmentedRock,
  pickDefaultRockSegmentIndex
} from './rules.ts';
import type {
  AbstractPuzzleEntity,
  AssessDifficultyOptions,
  LevelDefinition,
  PuzzleData,
  PuzzleDifficultyReport,
  PuzzleDifficultyTier,
  PuzzleEntity,
  RockSegmentSpec,
  SolutionStep,
  SolverOptions,
  SolverResult
} from '../types/index.ts';

// ─── Engine wrappers for abstract solver calls ──────────────────────────────────

function buildNormalizedLevel(
  level: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null | undefined
): LevelDefinition {
  const mechanics = level?.mechanics ?? {};
  const fallbackId =
    level?.id ??
    (mechanics.hasTransformation
      ? mechanics.startsTransformed
        ? 'shipwreck'
        : 'underwater'
      : 'generic');
  return {
    id: fallbackId,
    name: fallbackId,
    items: [],
    entities: [],
    mapNodes: [],
    campPos: { x: 50, y: 16 },
    mechanics
  };
}

function buildPuzzleData(
  startItems: readonly string[],
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity>,
  goalEntityId: string
): PuzzleData {
  return {
    startItems: [...startItems],
    puzzleEntities: puzzleEntities as PuzzleEntity[],
    goalEntityId,
    solution: [],
    steps: 0
  };
}

function usesLegacyReturnTrip(
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity>,
  goalEntityId: string,
  level: LevelDefinition
): boolean {
  const hasTransformation = Boolean(level.mechanics.hasTransformation);
  const startsTransformed = Boolean(level.mechanics.startsTransformed);
  if (!hasTransformation || startsTransformed) return false;
  const witch = puzzleEntities.find(e => e.id === 'sea_witch');
  return Boolean(
    (Array.isArray(witch?.returnRequires) && witch!.returnRequires!.length > 0) ||
      goalEntityId !== 'giant_octopus'
  );
}

function isKrakenMode(
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity>,
  goalEntityId: string,
  level: LevelDefinition
): boolean {
  return Boolean(
    level.mechanics.hasTransformation &&
      !level.mechanics.startsTransformed &&
      goalEntityId === 'giant_octopus' &&
      !usesLegacyReturnTrip(puzzleEntities, goalEntityId, level)
  );
}

// ─── Search heuristics (macro-actions & pruning, no game rules) ─────────────────

function isNonEssentialExtraRock(entity: AbstractPuzzleEntity, goalEntityId: string): boolean {
  return Boolean(
    entity.isExtraRock &&
      !entity.isGatekeeper &&
      !entity.isGoal &&
      entity.id !== goalEntityId &&
      !entity.reward &&
      !entity.rockSegments?.some(s => Boolean(s.reward))
  );
}

function getCanonicalSegmentedRockPlans(
  entity: AbstractPuzzleEntity,
  defeated: readonly string[],
  allRequiredItems: ReadonlySet<string>,
  mustPeekRockIds?: ReadonlySet<string>
): RockSegmentSpec[][] {
  const segs = [...(entity.rockSegments || [])].sort((a, b) => a.index - b.index);
  if (segs.length === 0) return [];
  const broken = new Set(getBrokenRockSegmentIndices(entity, defeated));
  const reqAdj = Math.max(1, Math.min(segs.length, entity.requiredAdjacent || 2));
  const alreadyPassable =
    defeated.includes(entity.id) || hasAdjacentBrokenGap(Array.from(broken), reqAdj);

  const plans: RockSegmentSpec[][] = [];

  if (!alreadyPassable) {
    const bestByKey = new Map<string, { unbroken: RockSegmentSpec[]; score: number }>();
    for (let start = 0; start <= segs.length - reqAdj; start++) {
      const windowSegs = segs.slice(start, start + reqAdj);
      const unbroken = windowSegs.filter(s => !broken.has(s.index));
      if (unbroken.length === 0) continue;
      const usefulRewards = unbroken
        .filter(s => s.reward && allRequiredItems.has(s.reward))
        .map(s => s.reward!)
        .sort();
      const unwantedRewardPenalty = unbroken.filter(
        s => s.reward && !allRequiredItems.has(s.reward)
      ).length;
      const key = usefulRewards.join('|');
      const centerDist = Math.abs(start + (reqAdj - 1) * 0.5 - (segs.length - 1) * 0.5);
      const score = unbroken.length * 100 + unwantedRewardPenalty * 20 + centerDist;
      const prev = bestByKey.get(key);
      if (!prev || score < prev.score) {
        const ordered = [
          ...unbroken.filter(s => !s.reward),
          ...unbroken.filter(s => Boolean(s.reward))
        ];
        bestByKey.set(key, { unbroken: ordered, score });
      }
    }
    for (const entry of bestByKey.values()) plans.push(entry.unbroken);
  }

  for (const seg of segs) {
    if (!broken.has(seg.index) && seg.reward && allRequiredItems.has(seg.reward)) {
      if (!plans.some(p => p.length === 1 && p[0].index === seg.index)) plans.push([seg]);
    }
  }

  if (mustPeekRockIds?.has(entity.id) && !alreadyPassable && broken.size === 0) {
    const peekSeg =
      segs.find(s => (s.index === 1 || s.index === 2) && (!s.reward || allRequiredItems.has(s.reward))) ||
      segs.find(s => !s.reward) ||
      segs[0];
    if (peekSeg && !plans.some(p => p.length === 1 && p[0].index === peekSeg.index)) {
      plans.push([peekSeg]);
    }
  }

  return plans;
}

function getActionStepDelta(
  ent: AbstractPuzzleEntity,
  goalEntityId: string,
  level: Pick<LevelDefinition, 'mechanics'> | null | undefined
): number {
  if (ent.isPreset && (!ent.requires || ent.requires.length === 0)) return 0;
  const isIntermediatePickaxeRock = Boolean(
    level?.mechanics?.isVertical &&
      level?.mechanics?.hasPickaxe &&
      ent.isGatekeeper &&
      ent.id !== goalEntityId &&
      ent.gateType !== 'guardian'
  );
  return isIntermediatePickaxeRock ? 0 : 1;
}

const countInList = (items: readonly string[], id: string): number => {
  let n = 0;
  for (let i = 0; i < items.length; i++) if (items[i] === id) n++;
  return n;
};

// ─── BFS Search node & result builder ───────────────────────────────────────────

interface SearchNode {
  game: GameState;
  sortedInv: string[];
  defIds: number[];
  defeatedSet: ReadonlySet<string>;
  unlockedZonesSet: ReadonlySet<number>;
  envFlags: readonly string[];
  parent: SearchNode | null;
  solStep?: SolutionStep;
  extraSteps?: SolutionStep[];
  steps: number;
}

interface SolveWithMetaResult {
  result: SolverResult | null;
  exhausted: boolean;
}

function buildSolverResult(node: SearchNode): SolverResult {
  const chain: SearchNode[] = [];
  let cursor: SearchNode | null = node;
  while (cursor && cursor.parent !== null) {
    chain.push(cursor);
    cursor = cursor.parent;
  }
  const path: SolutionStep[] = [];
  for (let i = chain.length - 1; i >= 0; i--) {
    const n = chain[i];
    if (n.extraSteps) {
      for (let j = 0; j < n.extraSteps.length; j++) path.push(n.extraSteps[j]);
    } else if (n.solStep) {
      path.push(n.solStep);
    }
  }
  return {
    inv: node.sortedInv,
    def: node.game.defeated,
    path,
    steps: node.steps,
    transformed: node.game.hero.form === 'merman',
    unlockedMerman: Boolean(node.game.levelState.hasUnlockedMerman),
    hasTreasure: Boolean(node.game.levelState.hasDeepTreasure)
  };
}

function actionToSolutionStep(
  before: GameState,
  after: GameState,
  action: Action,
  entity: PuzzleEntity | undefined,
  level: LevelDefinition
): SolutionStep {
  if (action.type === 'catchFish') {
    return { isEnvironmentAction: true, itemId: String(action.fishType) };
  }
  if (action.type === 'boatTrade') {
    return {
      isEnvironmentAction: true,
      isBoatTrade: true,
      itemId: String(action.itemId),
      reqItem: String(action.reqItem || 'fish')
    };
  }
  if (action.type === 'placePortalStone') {
    return {
      entityId: String(action.entityId),
      segmentIndex: Number(action.section),
      usedItems: [String(action.itemId)],
      reqType: 'AND'
    };
  }
  const offer = Array.isArray((action as { offer?: string[] }).offer)
    ? (action as { offer: string[] }).offer
    : [];
  const segIdx = (action as { segment?: number }).segment;
  if (entity && isSegmentedRock(entity) && typeof segIdx === 'number') {
    return {
      entityId: entity.id,
      segmentIndex: segIdx,
      usedItems: ['pickaxe'],
      reqType: 'AND'
    };
  }
  if (
    entity?.id === 'sea_witch' &&
    before.hero.form === 'merman' &&
    after.hero.form === 'human' &&
    Boolean(before.levelState.hasDeepTreasure) &&
    !level.mechanics.startsTransformed
  ) {
    return {
      entityId: entity.id,
      usedItems: Array.isArray(entity.returnRequires) ? entity.returnRequires : [],
      reqType: 'AND',
      isReturnTrip: true
    };
  }
  if (entity?.id === 'sea_witch' && offer.length === 0 && Boolean(before.levelState.hasUnlockedMerman)) {
    return { entityId: entity.id, usedItems: [], reqType: 'AND' };
  }
  if (entity?.reqType === 'OR' && offer.length > 0) {
    return { entityId: entity.id, itemId: offer[0], reqType: 'OR' };
  }
  return {
    entityId: entity?.id ?? String((action as { entityId?: string }).entityId ?? ''),
    usedItems: entity?.requires ?? offer,
    reqType: 'AND',
    ...(entity?.id === 'sea_witch' && level.mechanics.startsTransformed ? { isReturnTrip: true } : {})
  };
}

export function solutionStepToAction(solStep: SolutionStep, entity: PuzzleEntity | undefined): Action | null {
  if (solStep.isEnvironmentAction) {
    if (solStep.isBoatTrade) {
      return { type: 'boatTrade', itemId: solStep.itemId!, reqItem: solStep.reqItem || 'fish' };
    }
    return { type: 'catchFish', fishType: solStep.itemId! };
  }
  if (!entity) return null;
  if (isSectionedPortal(entity) && typeof solStep.segmentIndex === 'number') {
    const itemId = solStep.itemId ?? solStep.usedItems?.[0] ?? '';
    return { type: 'placePortalStone', entityId: entity.id, section: solStep.segmentIndex, itemId };
  }
  const offer = solStep.itemId ? [solStep.itemId] : Array.from(new Set(solStep.usedItems ?? []));
  return {
    type: 'interact',
    entityId: entity.id,
    offer,
    ...(typeof solStep.segmentIndex === 'number' ? { segment: solStep.segmentIndex } : {})
  };
}

// ─── Public BFS Solver ──────────────────────────────────────────────────────────

/**
 * BFS puzzle solver. Searches `legalActions` + `step` (abstract mode) to find the
 * shortest path from starting inventory to the goal.
 */
export function solvePuzzle(
  startItems: readonly string[],
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity> & {
    boatOfferedItem?: string | null;
    boatOfferedItems?: string[];
    boatTradeMap?: Record<string, string>;
  },
  goalEntityId: string,
  level: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null | undefined,
  options: SolverOptions = {}
): SolverResult | null {
  const { result } = solvePuzzleWithMeta(startItems, puzzleEntities, goalEntityId, level, options);
  recordSolve(result !== null);
  return result;
}

export function solvePuzzleWithMeta(
  startItems: readonly string[],
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity> & {
    boatOfferedItem?: string | null;
    boatOfferedItems?: string[];
    boatTradeMap?: Record<string, string>;
  },
  goalEntityId: string,
  level: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null | undefined,
  options: SolverOptions = {}
): SolveWithMetaResult {
  const normLevel = buildNormalizedLevel(level);
  const rules = resolveLevelRules(normLevel);
  const hasTransformation = Boolean(normLevel.mechanics.hasTransformation);
  const startsTransformed = Boolean(normLevel.mechanics.startsTransformed);
  const krakenMode = isKrakenMode(puzzleEntities, goalEntityId, normLevel);

  const singleBoatItem = options?.boatOfferedItem || puzzleEntities?.boatOfferedItem || null;
  const boatOfferedItems: string[] = Array.from(
    new Set(
      [
        ...(options?.boatOfferedItems || []),
        ...(puzzleEntities?.boatOfferedItems || []),
        ...(singleBoatItem ? [singleBoatItem] : [])
      ].filter((id): id is string => Boolean(id))
    )
  );
  const boatTradeMap: Record<string, string> = {
    ...(puzzleEntities?.boatTradeMap || {}),
    ...(options?.boatTradeMap || {})
  };
  const maxIters = options?.maxStates ?? SOLVER_MAX_ITERS;
  const maxUnique = options?.maxUnique ?? MAX_UNIQUE_ITEMS;
  const mustPeekList = options?.mustPeekRockIds ? Array.from(new Set(options.mustPeekRockIds)) : [];
  const mustPeekSet = mustPeekList.length > 0 ? new Set(mustPeekList) : undefined;
  const mustPeekPrefixes = mustPeekList.map(rId => `${rId}#s`);

  const puzzleData = buildPuzzleData(startItems, puzzleEntities, goalEntityId);
  const entityById = new Map<string, PuzzleEntity>();
  const allRequiredItems = new Set<string>();
  const activeEntities: PuzzleEntity[] = [];
  const segmentedRockMeta = new Map<string, { sortedSegs: RockSegmentSpec[]; segTokens: string[] }>();
  const segPlanCache = new Map<string, RockSegmentSpec[][]>();

  for (let i = 0; i < puzzleEntities.length; i++) {
    const e = puzzleEntities[i] as PuzzleEntity;
    entityById.set(e.id, e);
    if (e.requires) for (let j = 0; j < e.requires.length; j++) allRequiredItems.add(e.requires[j]);
    if (e.returnRequires) for (let j = 0; j < e.returnRequires.length; j++) allRequiredItems.add(e.returnRequires[j]);
    if (e.portalSections) {
      for (let j = 0; j < e.portalSections.length; j++) allRequiredItems.add(e.portalSections[j].requiredItem);
    }
    if (isSegmentedRock(e)) {
      const sortedSegs = [...(e.rockSegments || [])].sort((a, b) => a.index - b.index);
      segmentedRockMeta.set(e.id, { sortedSegs, segTokens: sortedSegs.map(s => `${e.id}#s${s.index}`) });
    }
  }
  for (let i = 0; i < puzzleEntities.length; i++) {
    const e = puzzleEntities[i] as PuzzleEntity;
    if (isNonEssentialExtraRock(e, goalEntityId)) continue;
    if (
      !e.isGatekeeper &&
      !e.isGoal &&
      e.id !== goalEntityId &&
      e.id !== 'sea_witch' &&
      !isSectionedPortal(e) &&
      (!e.reward || !allRequiredItems.has(e.reward)) &&
      !e.rockSegments?.some(s => Boolean(s.reward && allRequiredItems.has(s.reward)))
    ) {
      continue;
    }
    activeEntities.push(e);
  }

  const stepOpts: StepOptions = { abstract: true, maxUnique, entityById, rules };

  // Compact token interning for O(log n) canonical state keys
  const defTokenToId = new Map<string, number>();
  let nextDefId = 0;
  const getDefId = (token: string): number => {
    const existing = defTokenToId.get(token);
    if (existing !== undefined) return existing;
    const assigned = nextDefId++;
    defTokenToId.set(token, assigned);
    return assigned;
  };
  const computeDefIds = (def: readonly string[]): number[] => {
    const ids = def.map(getDefId);
    ids.sort((a, b) => a - b);
    return ids;
  };
  const updateDefIds = (prevIds: number[], prevDef: readonly string[], nextDef: readonly string[]): number[] => {
    if (nextDef.length === prevDef.length) return prevIds;
    if (nextDef.length < prevDef.length) return computeDefIds(nextDef);
    const ids = prevIds.slice();
    for (let i = prevDef.length; i < nextDef.length; i++) {
      const id = getDefId(nextDef[i]);
      let lo = 0;
      let hi = ids.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (ids[mid] < id) lo = mid + 1;
        else hi = mid;
      }
      if (lo >= ids.length || ids[lo] !== id) {
        ids.splice(lo, 0, id);
      }
    }
    return ids;
  };
  const nextDefeatedSet = (prevSet: ReadonlySet<string>, prevDef: readonly string[], nextDef: readonly string[]): ReadonlySet<string> => {
    if (nextDef.length === prevDef.length) return prevSet;
    return new Set(nextDef);
  };
  const nextZonesSet = (prevSet: ReadonlySet<number>, prevZones: readonly number[], nextZones: readonly number[]): ReadonlySet<number> => {
    if (nextZones.length === prevZones.length) return prevSet;
    return new Set(nextZones);
  };
  const hasDefId = (sortedIds: readonly number[], id: number): boolean => {
    let lo = 0;
    let hi = sortedIds.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const val = sortedIds[mid];
      if (val === id) return true;
      if (val < id) lo = mid + 1;
      else hi = mid - 1;
    }
    return false;
  };
  const hasDefToken = (sortedIds: readonly number[], token: string): boolean => {
    const id = defTokenToId.get(token);
    return id !== undefined && hasDefId(sortedIds, id);
  };

  type DemandEntry =
    | { id: string; isPortal: true; ent: AbstractPuzzleEntity }
    | { id: string; isPortal: false; reqCounts: Array<[string, number]> };

  const demandEntries: DemandEntry[] = [];
  for (let i = 0; i < puzzleEntities.length; i++) {
    const ent = puzzleEntities[i];
    if (isSectionedPortal(ent)) {
      demandEntries.push({ id: ent.id, isPortal: true, ent });
      continue;
    }
    if (!ent.isGatekeeper && !ent.isGoal && ent.id !== goalEntityId && ent.id !== 'sea_witch') {
      if (!ent.reward || !allRequiredItems.has(ent.reward)) continue;
    }
    const counts = new Map<string, number>();
    if (ent.requires) for (const req of ent.requires) counts.set(req, (counts.get(req) || 0) + 1);
    if (ent.returnRequires) for (const req of ent.returnRequires) counts.set(req, (counts.get(req) || 0) + 1);
    if (counts.size > 0) {
      demandEntries.push({ id: ent.id, isPortal: false, reqCounts: Array.from(counts.entries()) });
    }
  }

  const buildDemandMap = (def: readonly string[], defIds: readonly number[]): Map<string, number> => {
    const demand = new Map<string, number>();
    for (let i = 0; i < demandEntries.length; i++) {
      const entry = demandEntries[i];
      if (hasDefToken(defIds, entry.id)) continue;
      if (entry.isPortal) {
        const doneSet = new Set(getCompletedPortalSectionIndices(entry.ent, def));
        for (const sec of entry.ent.portalSections || []) {
          if (!doneSet.has(sec.index)) demand.set(sec.requiredItem, (demand.get(sec.requiredItem) || 0) + 1);
        }
      } else {
        for (const [itemId, count] of entry.reqCounts) {
          demand.set(itemId, (demand.get(itemId) || 0) + count);
        }
      }
    }
    return demand;
  };

  const makeRawStateKey = (
    g: GameState,
    sortedInv: readonly string[],
    defIds: readonly number[],
    envFlags: readonly string[]
  ): string => {
    const base =
      sortedInv.join(',') +
      '|' +
      defIds.join(',') +
      '|' +
      (g.hero.form === 'merman' ? '1' : '0') +
      (g.levelState.hasUnlockedMerman ? '1' : '0') +
      (g.levelState.hasDeepTreasure ? '1' : '0');
    return envFlags.length > 0 ? base + '|' + envFlags.join(',') : base;
  };

  const makeStateKey = (node: SearchNode): string =>
    makeRawStateKey(node.game, node.sortedInv, node.defIds, node.envFlags);

  const sectionedPortalEntity = puzzleEntities.find(isSectionedPortal) || null;
  const portalRequiredSet = sectionedPortalEntity
    ? new Set((sectionedPortalEntity.portalSections || []).map(s => s.requiredItem))
    : null;

  const scoreSectionedState = (node: SearchNode): number => {
    if (!sectionedPortalEntity || !portalRequiredSet) return 0;
    const doneSecs = getCompletedPortalSectionIndices(sectionedPortalEntity, node.game.defeated).length;
    let portalInInv = 0;
    for (let i = 0; i < node.sortedInv.length; i++) {
      if (portalRequiredSet.has(node.sortedInv[i])) portalInInv++;
    }
    return doneSecs * 1000 + portalInInv * 250 + node.game.defeated.length * 10 - node.steps;
  };

  type HeapEntry = { node: SearchNode; score: number };
  const heap: HeapEntry[] = [];
  const dequeFront: SearchNode[] = [];
  const dequeBack: SearchNode[] = [];
  let dequeBackHead = 0;

  const heapPush = (node: SearchNode) => {
    const score = scoreSectionedState(node);
    heap.push({ node, score });
    let idx = heap.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (heap[parent].score >= heap[idx].score) break;
      const tmp = heap[parent];
      heap[parent] = heap[idx];
      heap[idx] = tmp;
      idx = parent;
    }
  };
  const heapPop = (): SearchNode | undefined => {
    if (heap.length === 0) return undefined;
    const top = heap[0].node;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let idx = 0;
      const len = heap.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let largest = idx;
        if (left < len && heap[left].score > heap[largest].score) largest = left;
        if (right < len && heap[right].score > heap[largest].score) largest = right;
        if (largest === idx) break;
        const tmp = heap[idx];
        heap[idx] = heap[largest];
        heap[largest] = tmp;
        idx = largest;
      }
    }
    return top;
  };
  const popDeque = (): SearchNode | undefined => {
    if (dequeFront.length > 0) return dequeFront.pop();
    if (dequeBackHead < dequeBack.length) {
      const n = dequeBack[dequeBackHead++];
      if (dequeBackHead >= dequeBack.length) {
        dequeBack.length = 0;
        dequeBackHead = 0;
      }
      return n;
    }
    return undefined;
  };
  const hasPending = (): boolean =>
    sectionedPortalEntity ? heap.length > 0 : dequeFront.length > 0 || dequeBackHead < dequeBack.length;

  const visited = new Set<string>();
  const enqueue = (node: SearchNode, front = false) => {
    const key = makeStateKey(node);
    if (visited.has(key)) return;
    visited.add(key);
    if (sectionedPortalEntity) heapPush(node);
    else if (front) dequeFront.push(node);
    else dequeBack.push(node);
  };
  const tryEnqueueRaw = (
    curr: SearchNode,
    nextState: GameState,
    nextEnvFlags: readonly string[],
    steps: number,
    buildStep: () => { solStep?: SolutionStep; extraSteps?: SolutionStep[] },
    front = false
  ): SearchNode | null => {
    const sortedInv = [...nextState.inventory].sort();
    const defIds = updateDefIds(curr.defIds, curr.game.defeated, nextState.defeated);
    const key = makeRawStateKey(nextState, sortedInv, defIds, nextEnvFlags);
    if (visited.has(key)) return null;
    visited.add(key);
    const stepInfo = buildStep();
    const node: SearchNode = {
      game: nextState,
      sortedInv,
      defIds,
      defeatedSet: nextDefeatedSet(curr.defeatedSet, curr.game.defeated, nextState.defeated),
      unlockedZonesSet: nextZonesSet(curr.unlockedZonesSet, curr.game.unlockedZones, nextState.unlockedZones),
      envFlags: nextEnvFlags,
      parent: curr,
      steps,
      ...stepInfo
    };
    if (sectionedPortalEntity) heapPush(node);
    else if (front) dequeFront.push(node);
    else dequeBack.push(node);
    return node;
  };

  const addEnvFlag = (flags: readonly string[], flag: string): readonly string[] => {
    if (flags.includes(flag)) return flags;
    return [...flags, flag].sort();
  };

  const initTransformed =
    options?.initialTransformed !== undefined ? Boolean(options.initialTransformed) : startsTransformed;
  const initUnlocked =
    options?.initialUnlockedMerman !== undefined ? Boolean(options.initialUnlockedMerman) : initTransformed;

  const startState = createGameState(normLevel, puzzleData, {
    inventory: [...startItems],
    defeated: [...(options?.initialDef || [])],
    form: initTransformed ? 'merman' : 'human',
    levelState: {
      ...options?.initialLevelState,
      hasUnlockedMerman: initUnlocked,
      hasDeepTreasure: Boolean(options?.initialHasTreasure)
    }
  });

  // Compute initial unlocked zones from any `initialDef` gatekeepers
  if (options?.initialDef && options.initialDef.length > 0) {
    const initialZones = new Set<number>(startState.unlockedZones);
    for (const ent of puzzleEntities) {
      if (ent.isGatekeeper && startState.defeated.includes(ent.id)) {
        ent.unlocksZones?.forEach(z => initialZones.add(z));
        if (ent.zone !== undefined) initialZones.add(ent.zone);
      }
    }
    startState.unlockedZones = Array.from(initialZones);
  }

  enqueue({
    game: startState,
    sortedInv: [...startState.inventory].sort(),
    defIds: computeDefIds(startState.defeated),
    defeatedSet: new Set(startState.defeated),
    unlockedZonesSet: new Set(startState.unlockedZones),
    envFlags: [],
    parent: null,
    steps: 0
  });

  const isGoalReached = (game: GameState): boolean =>
    rules.isSolverGoalReached
      ? rules.isSolverGoalReached(game, normLevel, goalEntityId)
      : game.defeated.includes(goalEntityId);

  const legalOpts: LegalActionsOptions = {
    abstract: true,
    maxUnique,
    boatOfferedItems,
    boatTradeMap,
    defeatedSet: undefined,
    unlockedZonesSet: undefined,
    entities: activeEntities,
    entityById,
    rules
  };

  let iters = 0;

  while (hasPending()) {
    iters++;
    if (iters > maxIters) return { result: null, exhausted: true };

    const curr = (sectionedPortalEntity ? heapPop() : popDeque())!;

    // Goal check
    const satisfiesPeek =
      !mustPeekSet ||
      mustPeekList.every(
        (rId, pIdx) =>
          hasDefToken(curr.defIds, rId) ||
          curr.game.defeated.some(d => d.startsWith(mustPeekPrefixes[pIdx]))
      );
    if (satisfiesPeek && isGoalReached(curr.game)) {
      return { result: buildSolverResult(curr), exhausted: false };
    }

    let demandMap: Map<string, number> | null = null;
    const getRemainingDemand = (itemId: string): number => {
      if (demandMap === null) demandMap = buildDemandMap(curr.game.defeated, curr.defIds);
      return demandMap.get(itemId) || 0;
    };

    const defeatedSet = curr.defeatedSet;
    legalOpts.defeatedSet = defeatedSet;
    legalOpts.unlockedZonesSet = curr.unlockedZonesSet;
    const actions = legalActions(curr.game, normLevel, legalOpts);

    // 1. Sectioned portal dominance: if a held stone isn't needed by any other entity, place it now.
    if (sectionedPortalEntity && !hasDefToken(curr.defIds, sectionedPortalEntity.id)) {
      let dominantNode: SearchNode | null = null;
      for (const act of actions) {
        if (act.type !== 'placePortalStone' || act.entityId !== sectionedPortalEntity.id) continue;
        const itemId = String(act.itemId);
        const otherNeeds = activeEntities.some(
          other =>
            other.id !== sectionedPortalEntity.id &&
            !hasDefToken(curr.defIds, other.id) &&
            ((other.requires || []).includes(itemId) || (other.returnRequires || []).includes(itemId))
        );
        if (!otherNeeds) {
          const res = step(curr.game, act, normLevel, stepOpts);
          if (!res.rejected) {
            const completesPortal = res.state.defeated.includes(sectionedPortalEntity.id);
            dominantNode = {
              game: res.state,
              sortedInv: [...res.state.inventory].sort(),
              defIds: updateDefIds(curr.defIds, curr.game.defeated, res.state.defeated),
              defeatedSet: nextDefeatedSet(curr.defeatedSet, curr.game.defeated, res.state.defeated),
              unlockedZonesSet: nextZonesSet(curr.unlockedZonesSet, curr.game.unlockedZones, res.state.unlockedZones),
              envFlags: curr.envFlags,
              parent: curr,
              solStep: actionToSolutionStep(curr.game, res.state, act, entityById.get(sectionedPortalEntity.id), normLevel),
              steps: curr.steps + (completesPortal ? 1 : 0)
            };
            break;
          }
        }
      }
      if (dominantNode) {
        enqueue(dominantNode);
        continue;
      }
    }

    const forcedMoves: SearchNode[] = [];
    const seenUnlockedPresetRewards = new Set<string>();
    const seenKeepReqRewardKeys = new Set<string>();
    const handledSegmentedRocks = new Set<string>();

    for (let aIdx = 0; aIdx < actions.length; aIdx++) {
      const act = actions[aIdx];

      // ── Fishing actions ──
      if (act.type === 'catchFish') {
        const fishId = String(act.fishType);
        if (krakenMode) {
          const directNeed = getRemainingDemand(fishId);
          let boatFishNeed = 0;
          for (const bItem of boatOfferedItems) {
            if ((boatTradeMap[bItem] || 'fish') !== fishId) continue;
            const need = getRemainingDemand(bItem);
            const have = countInList(curr.sortedInv, bItem);
            if (need > have) boatFishNeed += need - have;
          }
          const totalNeed = directNeed + boatFishNeed;
          if (totalNeed <= 0 || countInList(curr.sortedInv, fishId) >= totalNeed) continue;
          const res = step(curr.game, act, normLevel, stepOpts);
          if (res.rejected) continue;
          tryEnqueueRaw(curr, res.state, curr.envFlags, curr.steps, () => ({
            solStep: actionToSolutionStep(curr.game, res.state, act, undefined, normLevel)
          }));
        } else {
          if (curr.envFlags.includes('fish_node') || !allRequiredItems.has(fishId)) continue;
          const res = step(curr.game, act, normLevel, stepOpts);
          if (res.rejected) continue;
          const nextFlags = addEnvFlag(curr.envFlags, 'fish_node');
          tryEnqueueRaw(curr, res.state, nextFlags, curr.steps, () => ({
            solStep: actionToSolutionStep(curr.game, res.state, act, undefined, normLevel)
          }));
        }
        continue;
      }

      // ── Boat trade actions ──
      if (act.type === 'boatTrade') {
        const bItem = String(act.itemId);
        if (krakenMode) {
          const needed = getRemainingDemand(bItem);
          if (needed <= 0 || countInList(curr.sortedInv, bItem) >= needed) continue;
          const res = step(curr.game, act, normLevel, stepOpts);
          if (res.rejected) continue;
          tryEnqueueRaw(curr, res.state, curr.envFlags, curr.steps, () => ({
            solStep: actionToSolutionStep(curr.game, res.state, act, undefined, normLevel)
          }));
        } else {
          const flag = `roaming_boat_${bItem}`;
          if (!allRequiredItems.has(bItem) || curr.envFlags.includes(flag) || curr.sortedInv.includes(bItem)) continue;
          const res = step(curr.game, act, normLevel, stepOpts);
          if (res.rejected) continue;
          const nextFlags = addEnvFlag(curr.envFlags, flag);
          tryEnqueueRaw(curr, res.state, nextFlags, curr.steps, () => ({
            solStep: actionToSolutionStep(curr.game, res.state, act, undefined, normLevel)
          }));
        }
        continue;
      }

      // ── Portal placement actions ──
      if (act.type === 'placePortalStone') {
        const entId = String(act.entityId);
        const ent = entityById.get(entId);
        if (!ent) continue;
        const res = step(curr.game, act, normLevel, stepOpts);
        if (res.rejected) continue;
        const completesPortal = !defeatedSet.has(entId) && res.state.defeated.includes(entId);
        const itemId = String(act.itemId);
        const node: SearchNode = {
          game: res.state,
          sortedInv: [...res.state.inventory].sort(),
          defIds: updateDefIds(curr.defIds, curr.game.defeated, res.state.defeated),
          defeatedSet: nextDefeatedSet(curr.defeatedSet, curr.game.defeated, res.state.defeated),
          unlockedZonesSet: nextZonesSet(curr.unlockedZonesSet, curr.game.unlockedZones, res.state.unlockedZones),
          envFlags: curr.envFlags,
          parent: curr,
          solStep: actionToSolutionStep(curr.game, res.state, act, ent, normLevel),
          steps: curr.steps + (completesPortal ? 1 : 0)
        };
        const otherNeeds = activeEntities.some(
          other =>
            other.id !== entId &&
            !hasDefToken(curr.defIds, other.id) &&
            ((other.requires || []).includes(itemId) || (other.returnRequires || []).includes(itemId))
        );
        if (!otherNeeds) forcedMoves.push(node);
        else enqueue(node);
        continue;
      }

      if (act.type !== 'interact') continue;
      const entity = entityById.get(String(act.entityId));
      if (!entity) continue;

      // ── Segmented rock macro-plans (one expansion per entity per node) ──
      const segMeta = segmentedRockMeta.get(entity.id);
      if (segMeta) {
        if (handledSegmentedRocks.has(entity.id)) continue;
        handledSegmentedRocks.add(entity.id);
        const entityDefeated = defeatedSet.has(entity.id);
        const { sortedSegs, segTokens } = segMeta;
        let brokenMask = 0;
        const brokenList: number[] = [];
        const useMask = sortedSegs.length <= 30;
        if (!entityDefeated) {
          for (let sIdx = 0; sIdx < sortedSegs.length; sIdx++) {
            if (hasDefToken(curr.defIds, segTokens[sIdx])) {
              brokenList.push(sortedSegs[sIdx].index);
              if (useMask) brokenMask |= 1 << sIdx;
            }
          }
        }
        const cacheKey = entityDefeated
          ? `${entity.id}:DEF`
          : useMask
            ? `${entity.id}:${brokenMask}`
            : `${entity.id}:${brokenList.join(',')}`;
        let plans = segPlanCache.get(cacheKey);
        if (!plans) {
          plans = getCanonicalSegmentedRockPlans(entity, curr.game.defeated, allRequiredItems, mustPeekSet);
          segPlanCache.set(cacheKey, plans);
        }
        const pickaxeCount = countInList(curr.sortedInv, 'pickaxe');
        for (let pIdx = 0; pIdx < plans.length; pIdx++) {
          const plan = plans[pIdx];
          if (pickaxeCount < plan.length) continue;
          let st = curr.game;
          let stepDelta = 0;
          let ok = true;
          const planSteps: SolutionStep[] = [];
          for (let sIdx = 0; sIdx < plan.length; sIdx++) {
            const seg = plan[sIdx];
            const prevDef = st.defeated;
            const segAct: Action = { type: 'interact', entityId: entity.id, offer: ['pickaxe'], segment: seg.index };
            const res = step(st, segAct, normLevel, stepOpts);
            if (res.rejected) {
              ok = false;
              break;
            }
            if (seg.reward) stepDelta += 1;
            if (!prevDef.includes(goalEntityId) && res.state.defeated.includes(goalEntityId)) {
              stepDelta += 1;
            }
            st = res.state;
            planSteps.push({ entityId: entity.id, segmentIndex: seg.index, usedItems: ['pickaxe'], reqType: 'AND' });
          }
          if (!ok) continue;
          tryEnqueueRaw(curr, st, curr.envFlags, curr.steps + stepDelta, () => ({ extraSteps: planSteps }));
        }
        continue;
      }

      // ── Free preset pickups ──
      if (entity.isPreset && entity.reqType === 'AND' && (!entity.requires || entity.requires.length === 0)) {
        if (!entity.reward && !entity.isGoal) continue;
        if (entity.reward && !entity.isGoal && !allRequiredItems.has(entity.reward)) continue;
        if (entity.isRepeatable && entity.reward) {
          if (curr.sortedInv.includes(entity.reward) || getRemainingDemand(entity.reward) <= 0) continue;
        }
        if (
          entity.reward &&
          (!entity.rewardCount || entity.rewardCount === 1) &&
          (!entity.unlocksZones || entity.unlocksZones.length === 0)
        ) {
          if (seenUnlockedPresetRewards.has(entity.reward)) continue;
          seenUnlockedPresetRewards.add(entity.reward);
        }
        const res = step(curr.game, act, normLevel, stepOpts);
        if (res.rejected) continue;
        const node: SearchNode = {
          game: res.state,
          sortedInv: [...res.state.inventory].sort(),
          defIds: updateDefIds(curr.defIds, curr.game.defeated, res.state.defeated),
          defeatedSet: nextDefeatedSet(curr.defeatedSet, curr.game.defeated, res.state.defeated),
          unlockedZonesSet: nextZonesSet(curr.unlockedZonesSet, curr.game.unlockedZones, res.state.unlockedZones),
          envFlags: curr.envFlags,
          parent: curr,
          solStep: actionToSolutionStep(curr.game, res.state, act, entity, normLevel),
          steps: curr.steps
        };
        if (entity.reward === 'pickaxe' || (entity.reward && curr.sortedInv.includes(entity.reward))) {
          forcedMoves.push(node);
        } else {
          enqueue(node);
        }
        continue;
      }

      // ── Relevance & reusable-tool deduplication pruning ──
      if (!entity.isGatekeeper && !entity.isGoal && entity.id !== goalEntityId && entity.id !== 'sea_witch') {
        if (!entity.reward || !allRequiredItems.has(entity.reward)) continue;
      }
      if (
        !entity.isGatekeeper &&
        !entity.isGoal &&
        entity.id !== goalEntityId &&
        entity.keepRequires &&
        entity.keepRequires.length > 0 &&
        entity.reward
      ) {
        if (countInList(curr.sortedInv, entity.reward) >= getRemainingDemand(entity.reward)) continue;
        const keepKey = `${entity.keepRequires.join(',')}=>${entity.reward}`;
        if (seenKeepReqRewardKeys.has(keepKey)) continue;
        seenKeepReqRewardKeys.add(keepKey);
      }

      // ── Standard / multi-phase / Sea Witch trade via engine step() ──
      const res = step(curr.game, act, normLevel, stepOpts);
      if (res.rejected) continue;
      const completedEntity =
        (!defeatedSet.has(entity.id) && res.state.defeated.includes(entity.id)) ||
        (entity.id === 'sea_witch' && (res.state.hero.form !== curr.game.hero.form));
      const delta = completedEntity ? getActionStepDelta(entity, goalEntityId, normLevel) : 0;

      tryEnqueueRaw(curr, res.state, curr.envFlags, curr.steps + delta, () => ({
        solStep: actionToSolutionStep(curr.game, res.state, act, entity, normLevel)
      }));
    }

    if (forcedMoves.length > 0) {
      if (sectionedPortalEntity) {
        for (const fm of forcedMoves) enqueue(fm);
      } else {
        for (let i = forcedMoves.length - 1; i >= 0; i--) enqueue(forcedMoves[i], true);
      }
    }
  }

  return { result: null, exhausted: false };
}

// ─── Greedy play simulation (engine-backed) ─────────────────────────────────────

type GreedyPolicy = 'nearest' | 'shallow' | 'traders_first';

const GREEDY_POLICIES: readonly GreedyPolicy[] = ['nearest', 'shallow', 'traders_first'];

/** How many of the greedy ways to play (always take the next trade at hand) end up stuck: 0 means no real trap. */
export function countGreedyFailures(
  startItems: readonly string[],
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity>,
  goalEntityId: string,
  level: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null | undefined,
  startPos: { x: number; y: number }
): number {
  return GREEDY_POLICIES.filter(
    policy => !simulateGreedyPlay(startItems, puzzleEntities, goalEntityId, level, policy, startPos)
  ).length;
}

function simulateGreedyPlay(
  startItems: readonly string[],
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity>,
  goalEntityId: string,
  level: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null | undefined,
  policy: GreedyPolicy,
  startPos: { x: number; y: number }
): boolean {
  const normLevel = buildNormalizedLevel(level);
  const rules = resolveLevelRules(normLevel);
  const hasTransformation = Boolean(normLevel.mechanics.hasTransformation);
  const puzzleData = buildPuzzleData(startItems, puzzleEntities, goalEntityId);
  const entityById = new Map<string, PuzzleEntity>();
  const activeEntities: PuzzleEntity[] = [];
  for (const e of puzzleEntities as readonly PuzzleEntity[]) {
    entityById.set(e.id, e);
    if (!isNonEssentialExtraRock(e, goalEntityId)) activeEntities.push(e);
  }
  const stepOpts: StepOptions = { abstract: true, entityById, rules };
  const legalOpts: LegalActionsOptions = {
    abstract: true,
    entities: activeEntities,
    entityById,
    rules
  };
  let state = createGameState(normLevel, puzzleData, { inventory: [...startItems] });
  let curX = startPos.x;
  let curY = startPos.y;
  const maxSteps = puzzleEntities.length * 2 + 12;

  const isGoalReached = (s: GameState) =>
    rules.isSolverGoalReached
      ? rules.isSolverGoalReached(s, normLevel, goalEntityId)
      : s.defeated.includes(goalEntityId);

  for (let iter = 0; iter < maxSteps; iter++) {
    if (isGoalReached(state)) return true;

    const actions = legalActions(state, normLevel, legalOpts);

    const candidates: Array<{ action: Action; ent: PuzzleEntity; dist: number }> = [];
    for (const act of actions) {
      if (act.type !== 'interact' && act.type !== 'placePortalStone') continue;
      const ent = entityById.get(String(act.entityId));
      if (!ent) continue;
      // A rock that already opened a gap is behind the greedy player, who aims at the default segment otherwise.
      if (isSegmentedRock(ent) && act.type === 'interact') {
        if (state.defeated.includes(ent.id)) continue;
        if (act.segment !== pickDefaultRockSegmentIndex(ent, state.defeated)) continue;
      }

      // Test for immediate win on goal or Sea Witch return
      const res = step(state, act, normLevel, stepOpts);
      if (res.rejected) continue;
      if (isGoalReached(res.state)) return true;

      if (
        act.type === 'interact' && !isSegmentedRock(ent) &&
        !ent.reward && !ent.isGatekeeper && !ent.isGoal && ent.id !== 'sea_witch'
      ) {
        continue;
      }
      if (ent.id === goalEntityId && !hasTransformation && res.state.defeated.includes(goalEntityId)) {
        return true;
      }
      const ex = typeof ent.x === 'number' ? ent.x : curX;
      const ey = typeof ent.y === 'number' ? ent.y : ent.zone * 50;
      candidates.push({ action: act, ent, dist: Math.hypot(ex - curX, ey - curY) });
    }

    if (candidates.length === 0) return false;

    candidates.sort((a, b) => {
      if (policy === 'shallow') {
        const ay = typeof a.ent.y === 'number' ? a.ent.y : a.ent.zone * 50;
        const by = typeof b.ent.y === 'number' ? b.ent.y : b.ent.zone * 50;
        if (Math.abs(ay - by) > 1e-3) return ay - by;
        return a.dist - b.dist;
      }
      if (policy === 'traders_first') {
        const aRole = !a.ent.isGatekeeper && !a.ent.isPreset ? 0 : a.ent.isPreset ? 1 : 2;
        const bRole = !b.ent.isGatekeeper && !b.ent.isPreset ? 0 : b.ent.isPreset ? 1 : 2;
        if (aRole !== bRole) return aRole - bRole;
        return a.dist - b.dist;
      }
      return a.dist - b.dist;
    });

    const chosen = candidates[0];
    const next = step(state, chosen.action, normLevel, stepOpts);
    if (next.rejected) return false;
    state = next.state;
    if (typeof chosen.ent.x === 'number') curX = chosen.ent.x;
    if (typeof chosen.ent.y === 'number') curY = chosen.ent.y;
  }

  return isGoalReached(state);
}

// ─── Difficulty assessment (engine-backed) ──────────────────────────────────────

/**
 * Assesses puzzle difficulty beyond raw step count by measuring decision forks,
 * fatal/suboptimal greedy traps, backtracking depth, cross-zone dependencies,
 * multi-requirement gatekeepers, and inventory pressure.
 */
export function assessPuzzleDifficulty(
  startItems: readonly string[],
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity>,
  goalEntityId: string,
  level: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null | undefined,
  options: AssessDifficultyOptions = {}
): PuzzleDifficultyReport {
  const sol = options.solution ?? solvePuzzleWithMeta(startItems, puzzleEntities, goalEntityId, level, options).result;
  if (!sol) {
    return {
      solvable: false,
      steps: 0,
      score: 0,
      tier: 'unsolvable',
      greedySolvable: false,
      greedyTrapCount: 3,
      fatalTrapCount: 0,
      suboptimalTrapCount: 0,
      choiceForkCount: 0,
      backtrackCount: 0,
      maxBacktrackRows: 0,
      remoteDepCount: 0,
      multiReqGateCount: 0,
      peakInventory: uniqueCount(startItems)
    };
  }

  const normLevel = buildNormalizedLevel(level);
  const rules = resolveLevelRules(normLevel);
  const hasTransformation = Boolean(normLevel.mechanics.hasTransformation);
  const startsTransformed = Boolean(normLevel.mechanics.startsTransformed);
  const rowHeight = options.rowHeight || DEEP_CAVE_SLOT_HEIGHT;
  const startPos = options.campPos || { x: 50, y: 16 };
  const maxProbeStates = options.maxProbeStates ?? 500;
  const puzzleData = buildPuzzleData(startItems, puzzleEntities, goalEntityId);
  const entityById = new Map<string, PuzzleEntity>();
  for (const e of puzzleEntities as readonly PuzzleEntity[]) entityById.set(e.id, e);
  const stepOpts: StepOptions = { abstract: true, entityById, rules };
  const legalOpts: LegalActionsOptions = { abstract: true, entityById, rules };

  let state = createGameState(normLevel, puzzleData, { inventory: [...startItems] });
  let peakInventory = uniqueCount(state.inventory);
  let fatalTrapCount = 0;
  let suboptimalTrapCount = 0;
  let choiceForkCount = 0;
  let backtrackCount = 0;
  let maxBacktrackRows = 0;
  let remoteDepCount = 0;

  let lastZone = 1;
  const visitedZones = new Set<number>([1]);
  let maxYReached = typeof startPos.y === 'number' ? startPos.y : 0;
  let hasMoved = false;

  const itemSources = new Map<string, Array<{ zone: number; y: number }>>();
  for (const itemId of startItems) {
    const arr = itemSources.get(itemId) || [];
    arr.push({ zone: 1, y: startPos.y });
    itemSources.set(itemId, arr);
  }

  // Remaining optimal steps from step i onward (computed via abstract replay)
  let simState = state;
  const stepDeltas = sol.path.map(s => {
    if (s.isEnvironmentAction || !s.entityId) return 0;
    const ent = entityById.get(s.entityId);
    if (!ent) return 1;
    const act = solutionStepToAction(s, ent);
    if (!act) return 0;
    const prevDef = simState.defeated;
    const res = step(simState, act, normLevel, stepOpts);
    if (res.rejected) return 0;
    simState = res.state;
    if (isSegmentedRock(ent)) {
      const segIdx = s.segmentIndex ?? pickDefaultRockSegmentIndex(ent, prevDef) ?? 0;
      const seg = ent.rockSegments?.find(rs => rs.index === segIdx);
      const opensGoal = !prevDef.includes(goalEntityId) && simState.defeated.includes(goalEntityId);
      return seg?.reward || opensGoal ? 1 : 0;
    }
    return !prevDef.includes(ent.id) && simState.defeated.includes(ent.id)
      ? getActionStepDelta(ent, goalEntityId, normLevel)
      : 0;
  });
  const remainingStepsFrom = new Array<number>(sol.path.length + 1).fill(0);
  for (let i = sol.path.length - 1; i >= 0; i--) {
    remainingStepsFrom[i] = remainingStepsFrom[i + 1] + stepDeltas[i];
  }

  for (let i = 0; i < sol.path.length; i++) {
    const solStep = sol.path[i];
    if (solStep.isEnvironmentAction) {
      const act = solutionStepToAction(solStep, undefined);
      if (act) {
        const res = step(state, act, normLevel, stepOpts);
        if (!res.rejected) state = res.state;
      }
      peakInventory = Math.max(peakInventory, uniqueCount(state.inventory));
      continue;
    }

    const ent = solStep.entityId ? entityById.get(solStep.entityId) : undefined;
    if (!ent) continue;

    const isNonPresetStep = !(ent.isPreset && (!ent.requires || ent.requires.length === 0));
    if (isNonPresetStep && ent.id !== goalEntityId) {
      const actions = legalActions(state, normLevel, legalOpts);
      const seenAltIds = new Set<string>();
      // `action` is null for a rock that can be hit, but not on its default segment (its gem does not fit the bag):
      // still a choice, but not one the trap probes follow.
      const affordableAlts: Array<{ entity: PuzzleEntity; action: Action | null }> = [];
      for (const act of actions) {
        if (act.type !== 'interact') continue;
        const cand = entityById.get(String(act.entityId));
        if (!cand || seenAltIds.has(cand.id)) continue;
        if (cand.id === goalEntityId && !hasTransformation) continue;
        if (cand.isPreset && (!cand.requires || cand.requires.length === 0)) continue;
        if (!cand.reward && !cand.isGatekeeper && !cand.isGoal && cand.id !== 'sea_witch') continue;
        const isCandWitchReturn =
          hasTransformation &&
          !startsTransformed &&
          cand.id === 'sea_witch' &&
          state.hero.form === 'merman' &&
          Boolean(state.levelState.hasDeepTreasure);
        if (state.defeated.includes(cand.id) && !isCandWitchReturn) continue;
        seenAltIds.add(cand.id);
        if (isSegmentedRock(cand)) {
          const defSegIdx = pickDefaultRockSegmentIndex(cand, state.defeated);
          const defAct = actions.find(
            a => a.type === 'interact' && a.entityId === cand.id && (a as { segment?: number }).segment === defSegIdx
          );
          affordableAlts.push({ entity: cand, action: defAct ?? null });
          continue;
        }
        affordableAlts.push({ entity: cand, action: act });
      }

      if (affordableAlts.length >= 2) choiceForkCount++;

      if (!options.skipTrapProbes) {
        const altCandidates = affordableAlts.filter(c => c.entity.id !== ent.id).slice(0, 4);
        for (const { entity: alt, action: altAct } of altCandidates) {
          if (!altAct) continue;
          const prevDef = state.defeated;
          const altRes = step(state, altAct, normLevel, stepOpts);
          if (altRes.rejected) continue;
          const probe = solvePuzzleWithMeta(
            altRes.state.inventory,
            puzzleEntities,
            goalEntityId,
            level,
            {
              ...options,
              initialDef: altRes.state.defeated,
              initialTransformed: altRes.state.hero.form === 'merman',
              initialHasTreasure: Boolean(altRes.state.levelState.hasDeepTreasure),
              initialLevelState: altRes.state.levelState,
              maxStates: maxProbeStates
            }
          );
          if (!probe.result) {
            if (!probe.exhausted) fatalTrapCount++;
          } else {
            const altSegIdx = (altAct as { segment?: number }).segment ?? 0;
            const altStepDelta = isSegmentedRock(alt)
              ? (alt.rockSegments?.find(rs => rs.index === altSegIdx)?.reward ||
                (!prevDef.includes(goalEntityId) && altRes.state.defeated.includes(goalEntityId))
                  ? 1
                  : 0)
              : !prevDef.includes(alt.id) && altRes.state.defeated.includes(alt.id)
                ? getActionStepDelta(alt, goalEntityId, normLevel)
                : 0;
            if (altStepDelta + probe.result.steps > remainingStepsFrom[i]) {
              suboptimalTrapCount++;
            }
          }
        }
      }
    }

    // Apply the actual solution step via engine
    const act = solutionStepToAction(solStep, ent);
    const res = act ? step(state, act, normLevel, stepOpts) : null;
    if (res && !res.rejected) state = res.state;

    const entY = typeof ent.y === 'number' ? ent.y : ent.zone * rowHeight * 0.5;
    const consumedEv = res?.events.find(e => e.type === 'ItemsConsumed');
    const consumedItems = consumedEv && consumedEv.type === 'ItemsConsumed' ? consumedEv.items : [];
    for (const cItem of consumedItems) {
      const srcs = itemSources.get(cItem);
      const src = srcs && srcs.length > 0 ? srcs.shift() : undefined;
      if (src) {
        const crossZone = src.zone !== ent.zone;
        const farY = Math.abs(src.y - entY) >= rowHeight * 0.85;
        if (crossZone || farY) remoteDepCount++;
      }
    }
    const grantedEv = res?.events.find(e => e.type === 'ItemsGranted');
    if (grantedEv && grantedEv.type === 'ItemsGranted') {
      const arr = itemSources.get(grantedEv.item) || [];
      for (let rc = 0; rc < grantedEv.count; rc++) arr.push({ zone: ent.zone, y: entY });
      itemSources.set(grantedEv.item, arr);
    }
    peakInventory = Math.max(peakInventory, uniqueCount(state.inventory));

    if (ent.id !== goalEntityId) {
      if (hasMoved) {
        const yBack = maxYReached - entY;
        if (yBack >= rowHeight * 0.75) {
          backtrackCount++;
          maxBacktrackRows = Math.max(maxBacktrackRows, Math.round((yBack / rowHeight) * 10) / 10);
        } else if (ent.zone !== lastZone && visitedZones.has(ent.zone)) {
          backtrackCount++;
        }
      }
      hasMoved = true;
      lastZone = ent.zone;
      visitedZones.add(ent.zone);
      if (entY > maxYReached) maxYReached = entY;
    }
  }

  const multiReqGateCount = puzzleEntities.filter(
    e => e.isGatekeeper && ((e.requires?.length || 0) >= 2 || (e.maxPhases || 1) >= 2 || (e.requiredAdjacent || 1) >= 2)
  ).length;

  const greedyTrapCount = countGreedyFailures(startItems, puzzleEntities, goalEntityId, level, startPos);
  const greedySolvable = greedyTrapCount === 0;

  const score = Math.round(
    Math.min(28, sol.steps * 1.6) +
      Math.min(45, fatalTrapCount * 15) +
      Math.min(30, greedyTrapCount * 10) +
      Math.min(20, choiceForkCount * 5) +
      Math.min(12, suboptimalTrapCount * 4) +
      Math.min(24, backtrackCount * 8) +
      Math.min(12, maxBacktrackRows * 4) +
      Math.min(18, multiReqGateCount * 6) +
      Math.min(12, remoteDepCount * 2) +
      (peakInventory >= 4 ? 5 : peakInventory === 3 ? 2 : 0)
  );

  let tier: PuzzleDifficultyTier = 'trivial';
  if (score >= 75) tier = 'hard';
  else if (score >= 52) tier = 'challenging';
  else if (score >= 32) tier = 'moderate';
  else if (score >= 16) tier = 'easy';

  return {
    solvable: true,
    steps: sol.steps,
    score,
    tier,
    greedySolvable,
    greedyTrapCount,
    fatalTrapCount,
    suboptimalTrapCount,
    choiceForkCount,
    backtrackCount,
    maxBacktrackRows,
    remoteDepCount,
    multiReqGateCount,
    peakInventory
  };
}
