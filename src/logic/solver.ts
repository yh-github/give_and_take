import {
  DEEP_CAVE_SLOT_HEIGHT,
  MAX_UNIQUE_ITEMS,
  SOLVER_MAX_ITERS,
  SURFACING_REVERTS_MERMAN,
  UNDERWATER_FISH_ITEM_IDS
} from '../constants.ts';
import { uniqueCount } from './navigation.ts';
import {
  canFitInInventory,
  consumeRequiredItems,
  evaluateEntityTrade,
  getBrokenRockSegmentIndices,
  getCompletedPortalSectionIndices,
  getNextPhaseDefeatToken,
  hasAdjacentBrokenGap,
  isSectionedPortal,
  isSectionedPortalComplete,
  isSegmentedRock,
  pickDefaultRockSegmentIndex
} from './rules.ts';
import type {
  AbstractPuzzleEntity,
  AssessDifficultyOptions,
  LevelDefinition,
  PuzzleDifficultyReport,
  PuzzleDifficultyTier,
  RockSegmentSpec,
  SolutionStep,
  SolverOptions,
  SolverResult
} from '../types/index.ts';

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
    defeated.includes(entity.id) ||
    hasAdjacentBrokenGap(Array.from(broken), reqAdj);

  const plans: RockSegmentSpec[][] = [];

  if (!alreadyPassable) {
    // Enumerate contiguous gap windows of length `reqAdj`, deduplicating by gained required gems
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
      // Prefer windows with fewer hits, zero non-required reward clutter, and centered alignment
      const centerDist = Math.abs(start + (reqAdj - 1) * 0.5 - (segs.length - 1) * 0.5);
      const score = unbroken.length * 100 + unwantedRewardPenalty * 20 + centerDist;
      const prev = bestByKey.get(key);
      if (!prev || score < prev.score) {
        // Order plain hits first, reward hits last to preserve strict bag capacity bounds
        const ordered = [
          ...unbroken.filter(s => !s.reward),
          ...unbroken.filter(s => Boolean(s.reward))
        ];
        bestByKey.set(key, { unbroken: ordered, score });
      }
    }
    for (const entry of bestByKey.values()) {
      plans.push(entry.unbroken);
    }
  }

  // Also allow single-segment mining of any required gem pocket (e.g. if passable or only 1 pickaxe available)
  for (const seg of segs) {
    if (!broken.has(seg.index) && seg.reward && allRequiredItems.has(seg.reward)) {
      if (!plans.some(p => p.length === 1 && p[0].index === seg.index)) {
        plans.push([seg]);
      }
    }
  }

  // When verifying peek-resilience on off-path rocks, allow spending 1 pickaxe to peek an inner safe segment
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

function computeSimulatedUnlockedZones(
  puzzleEntities: readonly AbstractPuzzleEntity[],
  defeatedIds: readonly string[],
  hasTransformation: boolean
): Set<number> {
  const simUnlockedZones = new Set<number>([1]);
  if (hasTransformation) {
    puzzleEntities.forEach(e => {
      if (e.zone) simUnlockedZones.add(e.zone);
    });
    simUnlockedZones.add(2);
  }

  puzzleEntities.forEach(e => {
    if (e.isGatekeeper && defeatedIds.includes(e.id)) {
      if (e.unlocksZones) {
        e.unlocksZones.forEach(z => simUnlockedZones.add(z));
      }
      if (e.zone !== undefined) {
        simUnlockedZones.add(e.zone);
      }
    }
  });

  return simUnlockedZones;
}

/**
 * Returns true for decorative/post-exit diggable rocks (`isExtraRock`) that are not gatekeepers,
 * not goals, and hold no rewards, so the solver ignores them without branching on dead-end picks.
 */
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

/**
 * BFS puzzle solver. Finds the shortest path from starting inventory
 * to the goal, respecting zone gating, inventory limits, and
 * level-specific mechanics (transformation, treasure, etc.).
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
  const hasTransformation = Boolean(level?.mechanics?.hasTransformation);
  const startsTransformed = Boolean(level?.mechanics?.startsTransformed);
  const witchEntity = hasTransformation ? puzzleEntities.find(e => e.id === 'sea_witch') : null;
  const witchZone = witchEntity ? (witchEntity.zone || 1) : 1;
  const usesLegacyReturnTrip = Boolean(
    hasTransformation &&
      !startsTransformed &&
      ((Array.isArray(witchEntity?.returnRequires) && witchEntity!.returnRequires!.length > 0) ||
        goalEntityId !== 'giant_octopus')
  );
  const isKrakenMermanGoal = Boolean(
    hasTransformation && !startsTransformed && goalEntityId === 'giant_octopus' && !usesLegacyReturnTrip
  );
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

  const allRequiredItems = new Set<string>();
  puzzleEntities.forEach(e => {
    (e.requires || []).forEach(req => allRequiredItems.add(req));
    (e.returnRequires || []).forEach(req => allRequiredItems.add(req));
    (e.portalSections || []).forEach(sec => allRequiredItems.add(sec.requiredItem));
  });

  const countInInv = (inv: readonly string[], itemId: string): number => {
    let n = 0;
    for (const id of inv) if (id === itemId) n++;
    return n;
  };

  const countRemainingDemand = (itemId: string, defIds: readonly string[]): number => {
    let total = 0;
    for (const ent of puzzleEntities) {
      if (defIds.includes(ent.id)) continue;
      if (isSectionedPortal(ent)) {
        const doneSet = new Set(getCompletedPortalSectionIndices(ent, defIds));
        for (const sec of ent.portalSections || []) {
          if (!doneSet.has(sec.index) && sec.requiredItem === itemId) total++;
        }
        continue;
      }
      if (!ent.isGatekeeper && !ent.isGoal && ent.id !== goalEntityId && ent.id !== 'sea_witch') {
        if (!ent.reward || !allRequiredItems.has(ent.reward)) continue;
      }
      if (ent.requires) {
        for (const req of ent.requires) if (req === itemId) total++;
      }
      if (ent.returnRequires) {
        for (const req of ent.returnRequires) if (req === itemId) total++;
      }
    }
    return total;
  };

  const initTransformed =
    options?.initialTransformed !== undefined ? Boolean(options.initialTransformed) : startsTransformed;
  const initUnlocked =
    options?.initialUnlockedMerman !== undefined
      ? Boolean(options.initialUnlockedMerman)
      : initTransformed;

  const sectionedPortalEntity = puzzleEntities.find(isSectionedPortal) || null;
  const portalRequiredSet = sectionedPortalEntity
    ? new Set((sectionedPortalEntity.portalSections || []).map(s => s.requiredItem))
    : null;

  const scoreSectionedState = (st: SolverResult): number => {
    if (!sectionedPortalEntity || !portalRequiredSet) return 0;
    const doneSecs = getCompletedPortalSectionIndices(sectionedPortalEntity, st.def).length;
    let portalInInv = 0;
    for (const item of st.inv) {
      if (portalRequiredSet.has(item)) portalInInv++;
    }
    return doneSecs * 1000 + portalInInv * 250 + st.def.length * 10 - st.steps;
  };

  type HeapEntry = { state: SolverResult; score: number };
  const heap: HeapEntry[] = [];
  const queue: SolverResult[] = [];

  const heapPush = (state: SolverResult) => {
    const score = scoreSectionedState(state);
    heap.push({ state, score });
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

  const heapPop = (): SolverResult | undefined => {
    if (heap.length === 0) return undefined;
    const top = heap[0].state;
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

  const pushState = (st: SolverResult) => {
    if (sectionedPortalEntity) {
      heapPush(st);
    } else {
      queue.push(st);
    }
  };

  pushState({
    inv: [...startItems].sort(),
    def: [...(options?.initialDef || [])],
    path: [],
    steps: 0,
    transformed: initTransformed,
    unlockedMerman: initUnlocked,
    hasTreasure: Boolean(options?.initialHasTreasure)
  });

  const visited = new Set<string>();
  let iters = 0;

  while (sectionedPortalEntity ? heap.length > 0 : queue.length > 0) {
    iters++;
    if (iters > maxIters) return null;

    const curr = (sectionedPortalEntity ? heapPop() : queue.shift())!;

    // Victory condition
    const satisfiesPeek =
      !mustPeekSet ||
      mustPeekList.every(rId => curr.def.some(d => d === rId || d.startsWith(`${rId}#s`)));
    if (satisfiesPeek) {
      if (hasTransformation) {
        if (startsTransformed) {
          if (curr.def.includes(goalEntityId)) return curr;
        } else if (isKrakenMermanGoal) {
          if (curr.def.includes(goalEntityId) && curr.transformed) return curr;
        } else if (curr.hasTreasure && !curr.transformed && curr.def.includes('untransformed_exit')) {
          return curr;
        }
      } else {
        if (curr.def.includes(goalEntityId)) return curr;
      }
    }

    const stateKey =
      curr.inv.join(',') +
      '|' +
      [...curr.def].sort().join(',') +
      '|' +
      curr.transformed +
      '|' +
      Boolean(curr.unlockedMerman) +
      '|' +
      curr.hasTreasure;
    if (visited.has(stateKey)) continue;
    visited.add(stateKey);

    const canHoldMore = uniqueCount(curr.inv) < maxUnique;

    if (isKrakenMermanGoal && level?.mechanics?.hasSchoolsOfFish) {
      for (const fishId of UNDERWATER_FISH_ITEM_IDS) {
        const directNeed = countRemainingDemand(fishId, curr.def);
        let boatFishNeed = 0;
        for (const bItem of boatOfferedItems) {
          const reqFish = boatTradeMap[bItem] || 'fish';
          if (reqFish !== fishId) continue;
          const trinketNeed = countRemainingDemand(bItem, curr.def);
          const haveTrinket = countInInv(curr.inv, bItem);
          if (trinketNeed > haveTrinket) {
            boatFishNeed += trinketNeed - haveTrinket;
          }
        }
        const totalFishNeed = directNeed + boatFishNeed;
        if (totalFishNeed > 0 && countInInv(curr.inv, fishId) < totalFishNeed) {
          const { fits, nextInventory } = canFitInInventory(curr.inv, [], fishId, maxUnique);
          if (fits) {
            queue.push({
              inv: nextInventory.sort(),
              def: curr.def,
              path: [...curr.path, { isEnvironmentAction: true, itemId: fishId }],
              steps: curr.steps,
              transformed: curr.transformed,
              unlockedMerman: curr.unlockedMerman,
              hasTreasure: curr.hasTreasure
            });
          }
        }
      }
    } else if (
      (level?.mechanics?.hasFish || level?.mechanics?.hasSchoolsOfFish) &&
      !curr.def.includes('fish_node') &&
      canHoldMore
    ) {
      if (allRequiredItems.has('fish')) {
        queue.push({
          inv: [...curr.inv, 'fish'].sort(),
          def: [...curr.def, 'fish_node'],
          path: [...curr.path, { isEnvironmentAction: true, itemId: 'fish' }],
          steps: curr.steps,
          transformed: curr.transformed,
          unlockedMerman: curr.unlockedMerman,
          hasTreasure: curr.hasTreasure
        });
      }
      if (level?.id === 'shipwreck_v2' && allRequiredItems.has('blowfish')) {
        queue.push({
          inv: [...curr.inv, 'blowfish'].sort(),
          def: [...curr.def, 'fish_node'],
          path: [...curr.path, { isEnvironmentAction: true, itemId: 'blowfish' }],
          steps: curr.steps,
          transformed: curr.transformed,
          unlockedMerman: curr.unlockedMerman,
          hasTreasure: curr.hasTreasure
        });
      }
    }

    for (const bItem of boatOfferedItems) {
      const boatDefKey = `roaming_boat_${bItem}`;
      const reqFish = boatTradeMap[bItem] || 'fish';

      if (isKrakenMermanGoal) {
        const needed = countRemainingDemand(bItem, curr.def);
        if (needed <= 0 || countInInv(curr.inv, bItem) >= needed) continue;
        if (!curr.inv.includes(reqFish)) continue;
        const { fits, nextInventory } = canFitInInventory(curr.inv, [reqFish], bItem, maxUnique);
        if (fits) {
          queue.push({
            inv: nextInventory.sort(),
            def: curr.def,
            path: [...curr.path, { isEnvironmentAction: true, isBoatTrade: true, itemId: bItem, reqItem: reqFish }],
            steps: curr.steps,
            transformed: SURFACING_REVERTS_MERMAN ? false : curr.transformed,
            unlockedMerman: curr.unlockedMerman,
            hasTreasure: curr.hasTreasure
          });
        }
        continue;
      }

      if (!allRequiredItems.has(bItem) || curr.def.includes(boatDefKey) || curr.inv.includes(bItem)) continue;

      if (canHoldMore) {
        queue.push({
          inv: [...curr.inv, bItem].sort(),
          def: [...curr.def, boatDefKey],
          path: [...curr.path, { isEnvironmentAction: true, isBoatTrade: true, itemId: bItem, reqItem: reqFish }],
          steps: curr.steps,
          transformed: curr.transformed,
          unlockedMerman: curr.unlockedMerman,
          hasTreasure: curr.hasTreasure
        });
      } else if (curr.inv.includes(reqFish)) {
        const { fits, nextInventory } = canFitInInventory(curr.inv, [reqFish], bItem, maxUnique);
        if (fits) {
          queue.push({
            inv: nextInventory.sort(),
            def: [...curr.def, boatDefKey],
            path: [...curr.path, { isEnvironmentAction: true, isBoatTrade: true, itemId: bItem, reqItem: reqFish }],
            steps: curr.steps,
            transformed: curr.transformed,
            unlockedMerman: curr.unlockedMerman,
            hasTreasure: curr.hasTreasure
          });
        }
      }
    }

    const simUnlockedZones = computeSimulatedUnlockedZones(puzzleEntities, curr.def, hasTransformation);
    if (sectionedPortalEntity && !curr.def.includes(sectionedPortalEntity.id) && simUnlockedZones.has(sectionedPortalEntity.zone)) {
      const doneSet = new Set(getCompletedPortalSectionIndices(sectionedPortalEntity, curr.def));
      let dominantNext: SolverResult | null = null;
      for (const sec of sectionedPortalEntity.portalSections || []) {
        if (doneSet.has(sec.index)) continue;
        const idxInInv = curr.inv.indexOf(sec.requiredItem);
        if (idxInInv < 0) continue;
        const otherNeedsItem = puzzleEntities.some(
          other =>
            other.id !== sectionedPortalEntity.id &&
            !curr.def.includes(other.id) &&
            ((other.requires || []).includes(sec.requiredItem) || (other.returnRequires || []).includes(sec.requiredItem))
        );
        if (otherNeedsItem) continue;
        const nextInv = [...curr.inv];
        nextInv.splice(idxInInv, 1);
        const secToken = `${sectionedPortalEntity.id}#sec${sec.index}`;
        const nextDef = curr.def.includes(secToken) ? [...curr.def] : [...curr.def, secToken];
        const completesPortal = isSectionedPortalComplete(sectionedPortalEntity, nextDef);
        if (completesPortal && !nextDef.includes(sectionedPortalEntity.id)) {
          nextDef.push(sectionedPortalEntity.id);
        }
        dominantNext = {
          inv: nextInv.sort(),
          def: nextDef,
          path: [
            ...curr.path,
            {
              entityId: sectionedPortalEntity.id,
              segmentIndex: sec.index,
              usedItems: [sec.requiredItem],
              reqType: 'AND'
            }
          ],
          steps: curr.steps + (completesPortal ? 1 : 0),
          transformed: curr.transformed,
          unlockedMerman: curr.unlockedMerman,
          hasTreasure: curr.hasTreasure
        };
        break;
      }
      if (dominantNext) {
        pushState(dominantNext);
        continue;
      }
    }

    const forcedMoves: SolverResult[] = [];
    const seenUnlockedPresetRewards = new Set<string>();
    const seenKeepReqRewardKeys = new Set<string>();

    for (const entity of puzzleEntities) {
      if (isNonEssentialExtraRock(entity, goalEntityId)) continue;
      const entityIsSegmented = isSegmentedRock(entity);
      const entityIsSectionedPortal = isSectionedPortal(entity);
      if (!entityIsSegmented && !entityIsSectionedPortal && curr.def.includes(entity.id) && !(entity.id === 'sea_witch' && curr.transformed && curr.hasTreasure)) continue;
      if (entityIsSectionedPortal && curr.def.includes(entity.id)) continue;

      const isReverseAccess = Boolean(entity.isGatekeeper && entity.unlocksZones && entity.unlocksZones.some(z => simUnlockedZones.has(z)));
      if (!simUnlockedZones.has(entity.zone) && !isReverseAccess) continue;

      if (entityIsSectionedPortal) {
        const doneSet = new Set(getCompletedPortalSectionIndices(entity, curr.def));
        for (const sec of entity.portalSections || []) {
          if (doneSet.has(sec.index)) continue;
          const idxInInv = curr.inv.indexOf(sec.requiredItem);
          if (idxInInv < 0) continue;
          const nextInv = [...curr.inv];
          nextInv.splice(idxInInv, 1);
          const secToken = `${entity.id}#sec${sec.index}`;
          const nextDef = curr.def.includes(secToken) ? [...curr.def] : [...curr.def, secToken];
          const completesPortal = isSectionedPortalComplete(entity, nextDef);
          if (completesPortal && !nextDef.includes(entity.id)) {
            nextDef.push(entity.id);
          }
          const nextPortalState: SolverResult = {
            inv: nextInv.sort(),
            def: nextDef,
            path: [
              ...curr.path,
              {
                entityId: entity.id,
                segmentIndex: sec.index,
                usedItems: [sec.requiredItem],
                reqType: 'AND'
              }
            ],
            steps: curr.steps + (completesPortal ? 1 : 0),
            transformed: curr.transformed,
            unlockedMerman: curr.unlockedMerman,
            hasTreasure: curr.hasTreasure
          };
          const otherNeedsItem = puzzleEntities.some(
            other =>
              other.id !== entity.id &&
              !curr.def.includes(other.id) &&
              ((other.requires || []).includes(sec.requiredItem) || (other.returnRequires || []).includes(sec.requiredItem))
          );
          if (!otherNeedsItem) {
            forcedMoves.push(nextPortalState);
          } else {
            pushState(nextPortalState);
          }
        }
        continue;
      }

      if (entityIsSegmented) {
        const pickaxeCount = curr.inv.filter(it => it === 'pickaxe').length;
        if (pickaxeCount > 0) {
          const candidatePlans = getCanonicalSegmentedRockPlans(entity, curr.def, allRequiredItems, mustPeekSet);
          for (const plan of candidatePlans) {
            if (pickaxeCount < plan.length) continue;
            const brokenBefore = getBrokenRockSegmentIndices(entity, curr.def);
            const nextDef = [...curr.def];
            const nextPath = [...curr.path];
            const nextInv = [...curr.inv];
            let planStepDelta = 0;
            let planFits = true;

            for (const seg of plan) {
              const pIdx = nextInv.indexOf('pickaxe');
              if (pIdx < 0) {
                planFits = false;
                break;
              }
              nextInv.splice(pIdx, 1);
              if (seg.reward) {
                nextInv.push(seg.reward);
                if (uniqueCount(nextInv) > maxUnique) {
                  planFits = false;
                  break;
                }
                planStepDelta += 1;
              }
              const segToken = `${entity.id}#s${seg.index}`;
              if (!nextDef.includes(segToken)) nextDef.push(segToken);
              nextPath.push({
                entityId: entity.id,
                segmentIndex: seg.index,
                usedItems: ['pickaxe'],
                reqType: 'AND'
              });
            }
            if (!planFits) continue;

            const opensNow =
              !curr.def.includes(entity.id) &&
              hasAdjacentBrokenGap(
                [...brokenBefore, ...plan.map(s => s.index)],
                entity.requiredAdjacent || 2
              );
            if (opensNow) {
              if (!nextDef.includes(entity.id)) nextDef.push(entity.id);
              if (entity.id === goalEntityId) {
                planStepDelta += 1;
              }
            }

            queue.push({
              inv: nextInv.sort(),
              def: nextDef,
              path: nextPath,
              steps: curr.steps + planStepDelta,
              transformed: curr.transformed,
              unlockedMerman: curr.unlockedMerman,
              hasTreasure: curr.hasTreasure
            });
          }
        }
        continue;
      }

      if (hasTransformation) {
        if (startsTransformed) {
          if (entity.requiresHuman && curr.transformed) continue;
        } else if (isKrakenMermanGoal) {
          if ((entity.isGoal || entity.id === goalEntityId) && !curr.transformed) continue;
        } else if (entity.zone > witchZone && !curr.transformed) {
          continue;
        }
      }

      if (entity.isPreset && entity.reqType === 'AND' && (!entity.requires || entity.requires.length === 0)) {
        if (!entity.reward && !entity.isGoal) continue;
        if (entity.reward && !entity.isGoal && !allRequiredItems.has(entity.reward)) continue;
        if (entity.isRepeatable && entity.reward) {
          if (curr.inv.includes(entity.reward)) continue;
          const remainingDemand = countRemainingDemand(entity.reward, curr.def);
          if (remainingDemand <= 0) continue;
        }
        // Canonicalize identical free single-item preset pickups (e.g. mushrooms or surface ration crates) in unlocked zones to prevent N! BFS branching
        if (entity.reward && (!entity.rewardCount || entity.rewardCount === 1) && (!entity.unlocksZones || entity.unlocksZones.length === 0)) {
          if (seenUnlockedPresetRewards.has(entity.reward)) continue;
          seenUnlockedPresetRewards.add(entity.reward);
        }
        const { fits, nextInventory } = canFitInInventory(curr.inv, [], entity.reward ?? null, maxUnique, entity.rewardCount ?? 1);
        if (fits) {
          const nextState: SolverResult = {
            inv: nextInventory.sort(),
            def: entity.isRepeatable ? curr.def : [...curr.def, entity.id],
            path: [...curr.path, { entityId: entity.id, usedItems: [], reqType: 'AND' }],
            steps: curr.steps,
            transformed: curr.transformed,
            unlockedMerman: curr.unlockedMerman,
            hasTreasure: curr.hasTreasure
          };
          if (entity.reward === 'pickaxe' || (entity.reward && curr.inv.includes(entity.reward))) {
            forcedMoves.push(nextState);
          } else {
            pushState(nextState);
          }
        }
        continue;
      }

      // Skip transport-only elevators or pure red-herring traders whose reward is never required by any entity
      if (!entity.isGatekeeper && !entity.isGoal && entity.id !== goalEntityId && entity.id !== 'sea_witch') {
        if (!entity.reward || !allRequiredItems.has(entity.reward)) {
          continue;
        }
      }

      // Skip redundant identical reusable-tool resource nodes (e.g. multiple timber trees all needing axe -> wood)
      if (!entity.isGatekeeper && !entity.isGoal && entity.id !== goalEntityId && entity.keepRequires && entity.keepRequires.length > 0 && entity.reward) {
        const remainingDemand = countRemainingDemand(entity.reward, curr.def);
        if (countInInv(curr.inv, entity.reward) >= remainingDemand) {
          continue;
        }
        const keepKey = `${entity.keepRequires.join(',')}=>${entity.reward}`;
        if (seenKeepReqRewardKeys.has(keepKey)) {
          continue;
        }
        seenKeepReqRewardKeys.add(keepKey);
      }

      const isIntermediatePickaxeRock = Boolean(
        level?.mechanics?.isVertical &&
        level?.mechanics?.hasPickaxe &&
        entity.isGatekeeper &&
        entity.id !== goalEntityId &&
        entity.gateType !== 'guardian'
      );
      const stepDelta = isIntermediatePickaxeRock ? 0 : 1;

      if (isKrakenMermanGoal && entity.id === 'sea_witch') {
        if (curr.transformed) continue;
        if (curr.unlockedMerman) {
          queue.push({
            inv: curr.inv,
            def: curr.def,
            path: [...curr.path, { entityId: entity.id, usedItems: [], reqType: 'AND' }],
            steps: curr.steps + 1,
            transformed: true,
            unlockedMerman: true,
            hasTreasure: curr.hasTreasure
          });
          continue;
        }
        const consumedUnlock = consumeRequiredItems(curr.inv, entity.requires || []);
        if (consumedUnlock && uniqueCount(consumedUnlock.remaining) <= maxUnique) {
          queue.push({
            inv: consumedUnlock.remaining.sort(),
            def: curr.def, // Do not mark sea_witch defeated so player/solver can revisit to re-transform
            path: [...curr.path, { entityId: entity.id, usedItems: entity.requires, reqType: 'AND' }],
            steps: curr.steps + 1,
            transformed: true,
            unlockedMerman: true,
            hasTreasure: curr.hasTreasure
          });
        }
        continue;
      }

      if (entity.reqType === 'AND') {
        if (entity.id === 'sea_witch' && curr.transformed && !startsTransformed) {
          if (curr.hasTreasure) {
            const retReqs = Array.isArray(entity.returnRequires) && entity.returnRequires.length > 0
              ? entity.returnRequires
              : [];
            const retConsumed = consumeRequiredItems(curr.inv, retReqs);
            if (retConsumed) {
              const nextInv = retConsumed.remaining;
              if (uniqueCount(nextInv) <= maxUnique) {
                queue.push({
                  inv: nextInv.sort(),
                  def: [...curr.def, entity.id, 'untransformed_exit'],
                  path: [...curr.path, { entityId: entity.id, usedItems: retReqs, reqType: 'AND', isReturnTrip: true }],
                  steps: curr.steps + stepDelta,
                  transformed: false,
                  unlockedMerman: curr.unlockedMerman,
                  hasTreasure: true
                });
              }
            }
          }
          continue;
        }
        if (entity.id === 'sea_witch' && !curr.transformed && startsTransformed) {
          continue;
        }

        const consumedResult = consumeRequiredItems(curr.inv, entity.requires || []);
        const hasAll = consumedResult !== null;
        const keepSet = new Set(entity.keepRequires || []);
        const keptBack = consumedResult ? consumedResult.consumed.filter(id => keepSet.has(id)) : [];
        const tempInv = consumedResult ? [...consumedResult.remaining, ...keptBack] : [...curr.inv];

        if (hasAll) {
          const nextInv = [...tempInv];
          let nextTransformed = curr.transformed;
          let nextUnlocked = curr.unlockedMerman;
          let nextHasTreasure = curr.hasTreasure;
          const nextToken = getNextPhaseDefeatToken(entity, curr.def);
          const isFinalPhase = nextToken === entity.id;
          const nextDef = [...curr.def, nextToken];

          if (isFinalPhase) {
            if (entity.id === 'sea_witch') {
              nextTransformed = !startsTransformed;
              if (nextTransformed) nextUnlocked = true;
            }
            if ((entity.isGoal || entity.id === goalEntityId) && hasTransformation) nextHasTreasure = true;
            if (entity.reward) {
              const rCount = Math.max(1, Math.floor(Number(entity.rewardCount) || 1));
              for (let rc = 0; rc < rCount; rc++) {
                nextInv.push(entity.reward);
              }
            }
          }

          if (uniqueCount(nextInv) <= maxUnique) {
            const step: SolutionStep = {
              entityId: entity.id,
              usedItems: entity.requires,
              reqType: 'AND',
              isReturnTrip: entity.id === 'sea_witch' && startsTransformed
            };
            const effectiveStepDelta = isFinalPhase ? stepDelta : 0;
            pushState({
              inv: nextInv.sort(),
              def: nextDef,
              path: [...curr.path, step],
              steps: curr.steps + effectiveStepDelta,
              transformed: nextTransformed,
              unlockedMerman: nextUnlocked,
              hasTreasure: nextHasTreasure
            });
          }
        }
      } else {
        if (entity.id === 'sea_witch' && curr.transformed && !startsTransformed) {
          if (curr.hasTreasure) {
            const retReqs = Array.isArray(entity.returnRequires) && entity.returnRequires.length > 0
              ? entity.returnRequires
              : [];
            const retConsumed = consumeRequiredItems(curr.inv, retReqs);
            if (retConsumed) {
              const nextInv = retConsumed.remaining;
              if (uniqueCount(nextInv) <= maxUnique) {
                queue.push({
                  inv: nextInv.sort(),
                  def: [...curr.def, entity.id, 'untransformed_exit'],
                  path: [...curr.path, { entityId: entity.id, usedItems: retReqs, reqType: 'AND', isReturnTrip: true }],
                  steps: curr.steps + 1,
                  transformed: false,
                  unlockedMerman: curr.unlockedMerman,
                  hasTreasure: true
                });
              }
            }
          }
          continue;
        }
        if (entity.id === 'sea_witch' && !curr.transformed && startsTransformed) {
          continue;
        }

        const uniqueInv = Array.from(new Set(curr.inv));
        const keepSet = new Set(entity.keepRequires || []);
        for (let i = 0; i < uniqueInv.length; i++) {
          const itemId = uniqueInv[i];
          if ((entity.requires || []).includes(itemId)) {
            const newInv = [...curr.inv];
            if (!keepSet.has(itemId)) {
              newInv.splice(newInv.indexOf(itemId), 1);
            }
            let nextTransformed = curr.transformed;
            let nextUnlocked = curr.unlockedMerman;
            let nextHasTreasure = curr.hasTreasure;
            const nextToken = getNextPhaseDefeatToken(entity, curr.def);
            const isFinalPhase = nextToken === entity.id;
            const nextDef = [...curr.def, nextToken];

            if (isFinalPhase) {
              if (entity.id === 'sea_witch') {
                nextTransformed = !startsTransformed;
                if (nextTransformed) nextUnlocked = true;
              }
              if ((entity.isGoal || entity.id === goalEntityId) && hasTransformation) nextHasTreasure = true;
              if (entity.reward) {
                const rCount = Math.max(1, Math.floor(Number(entity.rewardCount) || 1));
                for (let rc = 0; rc < rCount; rc++) {
                  newInv.push(entity.reward);
                }
              }
            }

            if (uniqueCount(newInv) <= maxUnique) {
              const effectiveStepDelta = isFinalPhase ? stepDelta : 0;
              pushState({
                inv: newInv.sort(),
                def: nextDef,
                path: [...curr.path, { entityId: entity.id, itemId, reqType: 'OR' }],
                steps: curr.steps + effectiveStepDelta,
                transformed: nextTransformed,
                unlockedMerman: nextUnlocked,
                hasTreasure: nextHasTreasure
              });
            }
          }
        }
      }
    }

    if (forcedMoves.length > 0) {
      if (sectionedPortalEntity) {
        for (const fm of forcedMoves) pushState(fm);
      } else {
        queue.unshift(...forcedMoves);
      }
    }
  }
  return null;
}

type GreedyPolicy = 'nearest' | 'shallow' | 'traders_first';

function isEntityAccessibleInSim(
  ent: AbstractPuzzleEntity,
  unlockedZones: Set<number>,
  hasTransformation: boolean,
  witchZone: number,
  transformed: boolean,
  startsTransformed = false
): boolean {
  const isReverseAccess = Boolean(
    ent.isGatekeeper &&
    ent.unlocksZones &&
    ent.unlocksZones.some(z => unlockedZones.has(z))
  );
  if (!unlockedZones.has(ent.zone) && !isReverseAccess) return false;
  if (hasTransformation) {
    if (startsTransformed) {
      if (ent.requiresHuman && transformed) return false;
    } else if (ent.zone > witchZone && !transformed) {
      return false;
    }
  }
  return true;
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

function simulateGreedyPlay(
  startItems: readonly string[],
  puzzleEntities: ReadonlyArray<AbstractPuzzleEntity>,
  goalEntityId: string,
  level: (Pick<LevelDefinition, 'mechanics'> & { id?: string }) | null | undefined,
  policy: GreedyPolicy,
  startPos: { x: number; y: number }
): boolean {
  const hasTransformation = Boolean(level?.mechanics?.hasTransformation);
  const startsTransformed = Boolean(level?.mechanics?.startsTransformed);
  const witchEntity = hasTransformation ? puzzleEntities.find(e => e.id === 'sea_witch') : null;
  const witchZone = witchEntity ? (witchEntity.zone || 1) : 1;

  let inv = [...startItems];
  const def: string[] = [];
  let transformed = startsTransformed;
  let hasTreasure = false;
  let curX = startPos.x;
  let curY = startPos.y;
  const maxSteps = puzzleEntities.length * 2 + 12;

  for (let iter = 0; iter < maxSteps; iter++) {
    const unlockedZones = computeSimulatedUnlockedZones(puzzleEntities, def, hasTransformation);
    const evalState = {
      levelId: level?.id || (hasTransformation ? 'underwater' : undefined),
      isTransformed: transformed,
      hasDeepTreasure: hasTreasure
    };

    // Check immediate win condition
    const goalEnt = puzzleEntities.find(e => e.id === goalEntityId);
    if (hasTransformation) {
      if (startsTransformed) {
        if (hasTreasure && !transformed) return true;
      } else {
        if (
          hasTreasure &&
          transformed &&
          witchEntity &&
          isEntityAccessibleInSim(witchEntity, unlockedZones, true, witchZone, true, false) &&
          evaluateEntityTrade(inv, witchEntity, null, evalState).canDefeat
        ) {
          return true;
        }
        if (hasTreasure && !transformed) return true;
      }
    } else if (
      goalEnt &&
      !isSegmentedRock(goalEnt) &&
      !isSectionedPortal(goalEnt) &&
      !def.includes(goalEnt.id) &&
      getNextPhaseDefeatToken(goalEnt, def) === goalEnt.id &&
      isEntityAccessibleInSim(goalEnt, unlockedZones, false, witchZone, false, false) &&
      evaluateEntityTrade(inv, goalEnt, null, evalState).canDefeat
    ) {
      return true;
    }

    const candidates: Array<{
      ent: AbstractPuzzleEntity;
      nextInv: string[];
      dist: number;
      segmentIndex?: number;
    }> = [];

    for (const ent of puzzleEntities) {
      if (isNonEssentialExtraRock(ent, goalEntityId)) continue;
      if (isSectionedPortal(ent)) {
        if (def.includes(ent.id)) continue;
        if (!isEntityAccessibleInSim(ent, unlockedZones, hasTransformation, witchZone, transformed, startsTransformed)) continue;
        const doneSet = new Set(getCompletedPortalSectionIndices(ent, def));
        const nextSec = (ent.portalSections || []).find(s => !doneSet.has(s.index) && inv.includes(s.requiredItem));
        if (!nextSec) continue;
        const nextInv = [...inv];
        nextInv.splice(nextInv.indexOf(nextSec.requiredItem), 1);
        const completesNow = (ent.portalSections || []).every(s => s.index === nextSec.index || doneSet.has(s.index));
        if (ent.id === goalEntityId && !hasTransformation && completesNow) {
          return true;
        }
        const ex = typeof ent.x === 'number' ? ent.x : curX;
        const ey = typeof ent.y === 'number' ? ent.y : ent.zone * 50;
        candidates.push({ ent, nextInv, dist: Math.hypot(ex - curX, ey - curY), segmentIndex: nextSec.index });
        continue;
      }
      if (isSegmentedRock(ent)) {
        if (def.includes(ent.id)) continue;
        if (!isEntityAccessibleInSim(ent, unlockedZones, hasTransformation, witchZone, transformed, startsTransformed)) continue;
        const segIdx = pickDefaultRockSegmentIndex(ent, def);
        if (segIdx === null) continue;
        const seg = ent.rockSegments![segIdx];
        const brokenAfter = [...getBrokenRockSegmentIndices(ent, def), segIdx];
        const opensNow = hasAdjacentBrokenGap(brokenAfter, ent.requiredAdjacent || 2);
        if (ent.id === goalEntityId && !hasTransformation && opensNow) {
          if (evaluateEntityTrade(inv, { ...ent, reward: seg.reward ?? null, rewardCount: 1 }, null, evalState).canDefeat) {
            return true;
          }
          continue;
        }
        const trade = evaluateEntityTrade(inv, { ...ent, reward: seg.reward ?? null, rewardCount: 1 }, null, evalState);
        if (!trade.canDefeat) continue;
        const ex = typeof ent.x === 'number' ? ent.x : curX;
        const ey = typeof ent.y === 'number' ? ent.y : ent.zone * 50;
        candidates.push({ ent, nextInv: trade.nextInventory, dist: Math.hypot(ex - curX, ey - curY), segmentIndex: segIdx });
        continue;
      }

      const nextToken = getNextPhaseDefeatToken(ent, def);
      const isFinalPhase = nextToken === ent.id;
      if (ent.id === goalEntityId && !hasTransformation && isFinalPhase) continue;
      if (!ent.reward && !ent.isGatekeeper && !ent.isGoal && ent.id !== 'sea_witch') continue;
      const isWitchReturn = hasTransformation && !startsTransformed && ent.id === 'sea_witch' && transformed && hasTreasure;
      if (def.includes(ent.id) && !isWitchReturn) continue;
      if (!isEntityAccessibleInSim(ent, unlockedZones, hasTransformation, witchZone, transformed, startsTransformed)) continue;

      const trade = evaluateEntityTrade(
        inv,
        isFinalPhase ? ent : { ...ent, reward: null, rewardCount: 1 },
        null,
        evalState
      );
      if (!trade.canDefeat) continue;

      const ex = typeof ent.x === 'number' ? ent.x : curX;
      const ey = typeof ent.y === 'number' ? ent.y : ent.zone * 50;
      const dist = Math.hypot(ex - curX, ey - curY);
      candidates.push({ ent, nextInv: trade.nextInventory, dist });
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
        const aIsTrader = !a.ent.isGatekeeper && !a.ent.isPreset ? 0 : (a.ent.isPreset ? 1 : 2);
        const bIsTrader = !b.ent.isGatekeeper && !b.ent.isPreset ? 0 : (b.ent.isPreset ? 1 : 2);
        if (aIsTrader !== bIsTrader) return aIsTrader - bIsTrader;
        return a.dist - b.dist;
      }
      // nearest
      return a.dist - b.dist;
    });

    const chosen = candidates[0];
    const ent = chosen.ent;
    inv = chosen.nextInv;
    if (isSectionedPortal(ent) && chosen.segmentIndex !== undefined) {
      const secTok = `${ent.id}#sec${chosen.segmentIndex}`;
      if (!def.includes(secTok)) def.push(secTok);
      if (isSectionedPortalComplete(ent, def) && !def.includes(ent.id)) {
        def.push(ent.id);
      }
    } else if (isSegmentedRock(ent) && chosen.segmentIndex !== undefined) {
      const segTok = `${ent.id}#s${chosen.segmentIndex}`;
      if (!def.includes(segTok)) def.push(segTok);
      const brokenAfter = getBrokenRockSegmentIndices(ent, def);
      if (hasAdjacentBrokenGap(brokenAfter, ent.requiredAdjacent || 2) && !def.includes(ent.id)) {
        def.push(ent.id);
      }
    } else {
      const chosenToken = getNextPhaseDefeatToken(ent, def);
      const chosenIsFinal = chosenToken === ent.id;
      if (chosenIsFinal && ent.id === 'sea_witch' && hasTransformation) {
        if (startsTransformed) {
          transformed = false;
        } else {
          if (transformed && hasTreasure) {
            transformed = false;
            return true;
          }
          transformed = true;
        }
      }
      if (chosenIsFinal && (ent.isGoal || ent.id === goalEntityId) && hasTransformation) {
        hasTreasure = true;
      }
      if (!def.includes(chosenToken)) def.push(chosenToken);
    }
    if (typeof ent.x === 'number') curX = ent.x;
    if (typeof ent.y === 'number') curY = ent.y;
  }

  return false;
}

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
  const sol = options.solution ?? solvePuzzle(startItems, puzzleEntities, goalEntityId, level, options);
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

  const hasTransformation = Boolean(level?.mechanics?.hasTransformation);
  const startsTransformed = Boolean(level?.mechanics?.startsTransformed);
  const witchEntity = hasTransformation ? puzzleEntities.find(e => e.id === 'sea_witch') : null;
  const witchZone = witchEntity ? (witchEntity.zone || 1) : 1;
  const rowHeight = options.rowHeight || DEEP_CAVE_SLOT_HEIGHT;
  const startPos = options.campPos || { x: 50, y: 16 };
  const maxProbeStates = options.maxProbeStates ?? 500;
  const entityById = new Map(puzzleEntities.map(e => [e.id, e]));

  let inv = [...startItems];
  const def: string[] = [];
  let transformed = startsTransformed;
  let hasTreasure = false;

  let peakInventory = uniqueCount(inv);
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

  // Track where each item instance in inventory came from for remote-dependency measurement
  const itemSources = new Map<string, Array<{ zone: number; y: number }>>();
  for (const itemId of startItems) {
    const arr = itemSources.get(itemId) || [];
    arr.push({ zone: 1, y: startPos.y });
    itemSources.set(itemId, arr);
  }

  // Remaining optimal steps from step i onward
  const simPhaseDef: string[] = [];
  const stepDeltas = sol.path.map(step => {
    if (step.isEnvironmentAction || !step.entityId) return 0;
    const e = entityById.get(step.entityId);
    if (!e) return 1;
    if (isSegmentedRock(e)) {
      const segIdx = step.segmentIndex ?? pickDefaultRockSegmentIndex(e, simPhaseDef) ?? 0;
      const segTok = `${e.id}#s${segIdx}`;
      const seg = e.rockSegments?.[segIdx];
      if (!simPhaseDef.includes(segTok)) simPhaseDef.push(segTok);
      const opensNow =
        !simPhaseDef.includes(e.id) &&
        hasAdjacentBrokenGap(getBrokenRockSegmentIndices(e, simPhaseDef), e.requiredAdjacent || 2);
      if (opensNow) simPhaseDef.push(e.id);
      return seg?.reward || (opensNow && e.id === goalEntityId) ? 1 : 0;
    }
    const tok = getNextPhaseDefeatToken(e, simPhaseDef);
    if (!simPhaseDef.includes(tok)) simPhaseDef.push(tok);
    return tok === e.id ? getActionStepDelta(e, goalEntityId, level) : 0;
  });
  const remainingStepsFrom = new Array<number>(sol.path.length + 1).fill(0);
  for (let i = sol.path.length - 1; i >= 0; i--) {
    remainingStepsFrom[i] = remainingStepsFrom[i + 1] + stepDeltas[i];
  }

  for (let i = 0; i < sol.path.length; i++) {
    const step = sol.path[i];
    if (step.isEnvironmentAction) {
      if (step.reqItem) {
        const idx = inv.indexOf(step.reqItem);
        if (idx > -1) inv.splice(idx, 1);
      }
      if (step.itemId) {
        inv.push(step.itemId);
        peakInventory = Math.max(peakInventory, uniqueCount(inv));
      }
      continue;
    }

    const ent = step.entityId ? entityById.get(step.entityId) : undefined;
    if (!ent) continue;

    const unlockedZones = computeSimulatedUnlockedZones(puzzleEntities, def, hasTransformation);
    const evalState = {
      levelId: level?.id || (hasTransformation ? 'underwater' : undefined),
      isTransformed: transformed,
      hasDeepTreasure: hasTreasure
    };

    const isNonPresetStep = !(ent.isPreset && (!ent.requires || ent.requires.length === 0));
    if (isNonPresetStep && ent.id !== goalEntityId) {
      // Inspect all currently affordable non-preset alternatives (including decoys!)
      const affordableAlts: AbstractPuzzleEntity[] = [];
      for (const cand of puzzleEntities) {
        if (cand.id === goalEntityId && !hasTransformation) continue;
        if (cand.isPreset && (!cand.requires || cand.requires.length === 0)) continue;
        if (!cand.reward && !cand.isGatekeeper && !cand.isGoal && cand.id !== 'sea_witch') continue;
        const isCandWitchReturn = hasTransformation && !startsTransformed && cand.id === 'sea_witch' && transformed && hasTreasure;
        if (def.includes(cand.id) && !isCandWitchReturn) continue;
        if (!isEntityAccessibleInSim(cand, unlockedZones, hasTransformation, witchZone, transformed, startsTransformed)) continue;
        if (evaluateEntityTrade(inv, cand, null, evalState).canDefeat) {
          affordableAlts.push(cand);
        }
      }

      if (affordableAlts.length >= 2) {
        choiceForkCount++;
      }

      if (!options.skipTrapProbes) {
        const altCandidates = affordableAlts.filter(c => c.id !== ent.id).slice(0, 4);
        for (const alt of altCandidates) {
          const altIsSeg = isSegmentedRock(alt);
          const altSegIdx = altIsSeg ? pickDefaultRockSegmentIndex(alt, def) : null;
          if (altIsSeg && altSegIdx === null) continue;
          const altSeg = altIsSeg && altSegIdx !== null ? alt.rockSegments?.[altSegIdx] : undefined;
          const altToken = altIsSeg && altSegIdx !== null ? `${alt.id}#s${altSegIdx}` : getNextPhaseDefeatToken(alt, def);
          const altIsFinal = !altIsSeg && altToken === alt.id;
          const altReward = altIsSeg ? (altSeg?.reward ?? null) : (altIsFinal ? (alt.reward ?? null) : null);
          const altTrade = evaluateEntityTrade(
            inv,
            { ...alt, reward: altReward, rewardCount: altIsSeg ? 1 : (altIsFinal ? alt.rewardCount : 1) },
            null,
            evalState
          );
          if (!altTrade.canDefeat) continue;

          const altDef = def.includes(altToken) ? [...def] : [...def, altToken];
          let altOpensGoal = false;
          if (altIsSeg) {
            const altBrokenAfter = getBrokenRockSegmentIndices(alt, altDef);
            if (hasAdjacentBrokenGap(altBrokenAfter, alt.requiredAdjacent || 2) && !altDef.includes(alt.id)) {
              altDef.push(alt.id);
              altOpensGoal = alt.id === goalEntityId;
            }
          }
          const altTransformed = altIsFinal && alt.id === 'sea_witch' && hasTransformation
            ? (startsTransformed ? false : !(transformed && hasTreasure))
            : transformed;
          const altHasTreasure = (altIsFinal && (alt.isGoal || alt.id === goalEntityId) && hasTransformation)
            ? true
            : hasTreasure;

          const probe = solvePuzzle(altTrade.nextInventory, puzzleEntities, goalEntityId, level, {
            ...options,
            initialDef: altDef,
            initialTransformed: altTransformed,
            initialHasTreasure: altHasTreasure,
            maxStates: maxProbeStates
          });

          if (!probe) {
            fatalTrapCount++;
          } else {
            const altStepDelta = altIsSeg
              ? (altSeg?.reward || altOpensGoal ? 1 : 0)
              : (altIsFinal ? getActionStepDelta(alt, goalEntityId, level) : 0);
            if (altStepDelta + probe.steps > remainingStepsFrom[i]) {
              suboptimalTrapCount++;
            }
          }
        }
      }
    }

    // Apply the actual solution step
    const entIsSegmented = isSegmentedRock(ent);
    const activeSegIdx = entIsSegmented
      ? (step.segmentIndex ?? pickDefaultRockSegmentIndex(ent, def) ?? 0)
      : undefined;
    const activeSeg = entIsSegmented && activeSegIdx !== undefined ? ent.rockSegments?.[activeSegIdx] : undefined;
    const stepNextToken = entIsSegmented && activeSegIdx !== undefined
      ? `${ent.id}#s${activeSegIdx}`
      : getNextPhaseDefeatToken(ent, def);
    const stepIsFinal = !entIsSegmented && stepNextToken === ent.id;
    const selectedForStep = step.itemId ? [step.itemId] : null;
    const stepReward = entIsSegmented ? (activeSeg?.reward ?? null) : (stepIsFinal ? (ent.reward ?? null) : null);
    const trade = evaluateEntityTrade(
      inv,
      { ...ent, reward: stepReward, rewardCount: entIsSegmented ? 1 : (stepIsFinal ? ent.rewardCount : 1) },
      selectedForStep,
      evalState
    );
    const consumedItems = trade.canDefeat ? trade.itemsToConsume : (step.usedItems || (step.itemId ? [step.itemId] : []));

    const entY = typeof ent.y === 'number' ? ent.y : ent.zone * rowHeight * 0.5;
    for (const cItem of consumedItems) {
      const srcs = itemSources.get(cItem);
      const src = srcs && srcs.length > 0 ? srcs.shift() : undefined;
      if (src) {
        const crossZone = src.zone !== ent.zone;
        const farY = Math.abs(src.y - entY) >= rowHeight * 0.85;
        if (crossZone || farY) {
          remoteDepCount++;
        }
      }
    }

    if (stepReward) {
      const rCount = entIsSegmented ? 1 : Math.max(1, Math.floor(Number(ent.rewardCount) || 1));
      const arr = itemSources.get(stepReward) || [];
      for (let rc = 0; rc < rCount; rc++) {
        arr.push({ zone: ent.zone, y: entY });
      }
      itemSources.set(stepReward, arr);
    }

    if (trade.canDefeat) {
      inv = trade.nextInventory;
    } else {
      const fallback = canFitInInventory(
        inv,
        consumedItems,
        stepReward,
        undefined,
        entIsSegmented ? 1 : (stepIsFinal ? (ent.rewardCount ?? 1) : 1)
      );
      inv = fallback.nextInventory;
    }
    peakInventory = Math.max(peakInventory, uniqueCount(inv));

    if (stepIsFinal && ent.id === 'sea_witch' && hasTransformation) {
      transformed = startsTransformed ? false : !(transformed && hasTreasure);
    }
    if (stepIsFinal && (ent.isGoal || ent.id === goalEntityId) && hasTransformation) {
      hasTreasure = true;
    }
    if (!def.includes(stepNextToken)) def.push(stepNextToken);
    if (entIsSegmented) {
      const brokenAfter = getBrokenRockSegmentIndices(ent, def);
      if (hasAdjacentBrokenGap(brokenAfter, ent.requiredAdjacent || 2) && !def.includes(ent.id)) {
        def.push(ent.id);
      }
    }

    // Measure physical & zone backtracking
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

  const policies: GreedyPolicy[] = ['nearest', 'shallow', 'traders_first'];
  let greedyTrapCount = 0;
  for (const policy of policies) {
    if (!simulateGreedyPlay(startItems, puzzleEntities, goalEntityId, level, policy, startPos)) {
      greedyTrapCount++;
    }
  }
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
    (peakInventory >= 4 ? 5 : (peakInventory === 3 ? 2 : 0))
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
