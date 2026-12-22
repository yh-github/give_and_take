import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import riverCrossing from '../src/levels/home_village/definition.ts';
import waterfallCove from '../src/levels/waterfall_cove/definition.ts';
import { generateRiverCrossingPuzzle } from '../src/levels/home_village/generator.ts';
import { generateWaterfallCovePuzzle } from '../src/levels/waterfall_cove/generator.ts';
import { RIVER_PRESETS } from '../src/levels/home_village/presets.ts';
import { WATERFALL_PRESETS } from '../src/levels/waterfall_cove/presets.ts';
import { getRiverObstaclePolygons, getRiverObstacleSegments } from '../src/levels/home_village/data.ts';
import { getWaterfallObstaclePolygons, getWaterfallObstacleSegments } from '../src/levels/waterfall_cove/data.ts';
import { findGlobalPath } from '../src/logic/pathfinding.ts';
import { evaluateEntityTrade } from '../src/logic/rules.ts';
import { solvePuzzle } from '../src/logic/solver.ts';
import {
  CAMPAIGN_NODES,
  CAMPAIGN_STORAGE_KEY,
  buildActiveSettingsForCampaignNode,
  createInitialCampaignProgress,
  getAllowedPresetsForNode,
  getCampaignSummary,
  getUnlockedNodes,
  isNodeUnlocked,
  loadCampaignProgress,
  recordCampaignRestartLowerDifficulty,
  recordCampaignVictory,
  resetCampaignProgress,
  saveCampaignProgress,
  stepDownDifficulty,
  stepUpDifficulty
} from '../src/logic/campaign.ts';

describe('Campaign Progression Logic & River Crossing Stage 1 Generator', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const store = new Map();
    globalThis.window = {
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
        clear: () => store.clear()
      }
    };
  });

  afterEach(() => {
    globalThis.window = originalWindow;
  });

  it('starts with only home_village unlocked, raftBuilt false, and Normal recommended difficulty', () => {
    const progress = createInitialCampaignProgress();
    expect(progress.raftBuilt).toBe(false);
    expect(getUnlockedNodes(progress)).toEqual(['home_village']);
    for (const node of CAMPAIGN_NODES) {
      expect(progress.nodes[node.id].recommendedDifficulty).toBe('normal');
      expect(progress.nodes[node.id].completions).toBe(0);
      if (node.id !== 'home_village') {
        expect(isNodeUnlocked(node.id, progress)).toBe(false);
      }
    }
  });

  it('completing home_village builds the raft, unlocks waterfall_cove, and steps difficulty up', () => {
    const initial = createInitialCampaignProgress();
    const res = recordCampaignVictory(initial, 'home_village', 'normal');

    expect(res.raftJustBuilt).toBe(true);
    expect(res.progress.raftBuilt).toBe(true);
    expect(res.newlyUnlocked).toEqual(['waterfall_cove']);
    expect(res.nextReplayDifficulty).toBe('hard');
    expect(res.progress.nodes.home_village.recommendedDifficulty).toBe('hard');
    expect(res.progress.nodes.home_village.highestCompleted).toBe('normal');
    expect(res.progress.nodes.home_village.completedDifficulties).toEqual(['normal']);
    expect(res.progress.selectedNodeId).toBe('waterfall_cove');
    expect(isNodeUnlocked('underground', res.progress)).toBe(false);
    expect(isNodeUnlocked('underwater', res.progress)).toBe(false);
    expect(isNodeUnlocked('deep_cave', res.progress)).toBe(false);
    expect(isNodeUnlocked('shipwreck_v2', res.progress)).toBe(false);
  });

  it('branches waterfall_cove unlocks by exit outcome (sea -> underwater+ninja_garden, cave -> underground)', () => {
    let p = recordCampaignVictory(createInitialCampaignProgress(), 'home_village', 'normal').progress;

    const seaRes = recordCampaignVictory(p, 'waterfall_cove', 'easy', 'sea');
    p = seaRes.progress;
    expect(seaRes.newlyUnlocked).toEqual(['underwater', 'ninja_garden']);
    expect(p.selectedNodeId).toBe('underwater');
    expect(isNodeUnlocked('underground', p)).toBe(false);

    const caveRes = recordCampaignVictory(p, 'waterfall_cove', 'normal', 'cave');
    p = caveRes.progress;
    expect(caveRes.newlyUnlocked).toEqual(['underground']);
    expect(p.selectedNodeId).toBe('underground');
  });

  it('unlocks underground -> deep_cave and underwater -> shipwreck_v2 chains', () => {
    let p = recordCampaignVictory(createInitialCampaignProgress(), 'home_village', 'normal').progress;
    p = recordCampaignVictory(p, 'waterfall_cove', 'normal').progress;

    const ugRes = recordCampaignVictory(p, 'underground', 'normal');
    p = ugRes.progress;
    expect(ugRes.newlyUnlocked).toEqual(['deep_cave']);
    expect(p.selectedNodeId).toBe('deep_cave');

    const uwRes = recordCampaignVictory(p, 'underwater', 'hard');
    p = uwRes.progress;
    expect(uwRes.newlyUnlocked).toEqual(['shipwreck_v2']);
    expect(p.nodes.underwater.recommendedDifficulty).toBe('expert');

    const summary = getCampaignSummary(p);
    expect(summary.completedCount).toBe(4);
    expect(summary.totalCount).toBe(7);
    expect(summary.raftBuilt).toBe(true);
  });

  it('clamps stepUpDifficulty at node maxPreset (expert across all campaign nodes)', () => {
    expect(stepUpDifficulty('easy', 'expert')).toBe('normal');
    expect(stepUpDifficulty('normal', 'expert')).toBe('hard');
    expect(stepUpDifficulty('hard', 'expert')).toBe('expert');
    expect(stepUpDifficulty('expert', 'expert')).toBe('expert');

    expect(getAllowedPresetsForNode('ninja_garden')).toEqual(['easy', 'normal', 'hard', 'expert']);
    let p1 = recordCampaignVictory(createInitialCampaignProgress(), 'home_village', 'normal').progress;
    p1 = recordCampaignVictory(p1, 'waterfall_cove', 'normal', 'sea').progress;
    const ngRes = recordCampaignVictory(p1, 'ninja_garden', 'hard');
    expect(ngRes.nextReplayDifficulty).toBe('expert');
    expect(ngRes.progress.nodes.ninja_garden.recommendedDifficulty).toBe('expert');
  });

  it('steps difficulty down one tier on campaign restart and stops at easy', () => {
    expect(stepDownDifficulty('expert')).toBe('hard');
    expect(stepDownDifficulty('hard')).toBe('normal');
    expect(stepDownDifficulty('normal')).toBe('easy');
    expect(stepDownDifficulty('easy')).toBe('easy');

    const p0 = createInitialCampaignProgress();
    const r1 = recordCampaignRestartLowerDifficulty(p0, 'home_village', 'normal');
    expect(r1.wasLowered).toBe(true);
    expect(r1.nextDifficulty).toBe('easy');
    expect(r1.progress.nodes.home_village.recommendedDifficulty).toBe('easy');

    const r2 = recordCampaignRestartLowerDifficulty(r1.progress, 'home_village', 'easy');
    expect(r2.wasLowered).toBe(false);
    expect(r2.nextDifficulty).toBe('easy');
  });

  it('builds valid ActiveGameSettings for all 6 campaign nodes across allowed presets', () => {
    for (const node of CAMPAIGN_NODES) {
      for (const preset of getAllowedPresetsForNode(node.id)) {
        const settings = buildActiveSettingsForCampaignNode(node.id, preset);
        expect(settings.levelId).toBe(node.levelId);
        expect(settings.steps).toBeGreaterThan(0);
        expect(settings.diggers).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('persists, reloads, and resets campaign progress in localStorage', () => {
    const initial = createInitialCampaignProgress();
    const afterStart = recordCampaignVictory(initial, 'home_village', 'easy').progress;
    expect(saveCampaignProgress(afterStart)).toBe(true);
    expect(window.localStorage.getItem(CAMPAIGN_STORAGE_KEY)).toBeTruthy();

    const loaded = loadCampaignProgress();
    expect(loaded.raftBuilt).toBe(true);
    expect(loaded.nodes.home_village.recommendedDifficulty).toBe('normal');

    const reset = resetCampaignProgress();
    expect(reset.raftBuilt).toBe(false);
    expect(loadCampaignProgress().raftBuilt).toBe(false);
  });

  it('generates deterministic, solvable 0-item River Crossing puzzles with Axe->Wood->Raft across all presets', () => {
    for (const [presetId, preset] of Object.entries(RIVER_PRESETS)) {
      const p1 = generateRiverCrossingPuzzle(riverCrossing, preset.targetSteps, preset.numDiggers, `river-${presetId}-seed`);
      const p2 = generateRiverCrossingPuzzle(riverCrossing, preset.targetSteps, preset.numDiggers, `river-${presetId}-seed`);
      const pDiff = generateRiverCrossingPuzzle(riverCrossing, preset.targetSteps, preset.numDiggers, `river-${presetId}-other`);

      expect(p1).toBeTruthy();
      expect(p1.startItems).toEqual([]);
      expect(p1.goalEntityId).toBe('raft_dock');
      expect(p1.solution).toEqual(p2.solution);

      const trees = p1.puzzleEntities.filter(e => e.id.startsWith('timber_tree_'));
      const expectedTreeCount = presetId === 'easy' ? 8 : presetId === 'normal' ? 10 : presetId === 'hard' ? 13 : 16;
      expect(trees).toHaveLength(expectedTreeCount);
      for (const tree of trees) {
        expect(tree.requires).toEqual(['axe']);
        expect(tree.keepRequires).toEqual(['axe']);
        expect(tree.reward).toBe('wood');
        expect(tree.rewardCount).toBe(1);
      }
      expect(p1.geometry?.screens).toBeGreaterThanOrEqual(3.5);
      expect(p1.puzzleEntities.some(e => e.id === 'forage_apple' && e.reward === 'apple' && e.requires.length === 0 && e.isRepeatable === true)).toBe(true);
      expect(p1.puzzleEntities.some(e => e.id === 'forage_flower' && e.reward === 'flower' && e.requires.length === 0)).toBe(true);
      expect(p1.puzzleEntities.some(e => e.id === 'forage_mushroom' && e.reward === 'mushroom' && e.requires.length === 0 && e.zone === 2)).toBe(true);
      expect(p1.puzzleEntities.some(e => e.reward === 'egg' && e.requires.length === 0)).toBe(false);

      const raftDock = p1.puzzleEntities.find(e => e.id === 'raft_dock');
      expect(raftDock).toBeDefined();
      expect(raftDock.requires).toEqual(['wood', 'wood', 'wood', 'wood', 'rope']);

      const chopCheck = evaluateEntityTrade(['axe'], trees[0], ['axe']);
      expect(chopCheck.canDefeat).toBe(true);
      expect(chopCheck.itemsToConsume).toEqual([]);
      expect(chopCheck.nextInventory).toEqual(['axe', 'wood']);

      const raftCheck = evaluateEntityTrade(['wood', 'wood', 'wood', 'wood', 'rope'], raftDock, null);
      expect(raftCheck.canDefeat).toBe(true);
      expect(raftCheck.itemsToConsume).toHaveLength(5);
      expect(raftCheck.nextInventory).toEqual([]);

      const differs = JSON.stringify(p1.puzzleEntities) !== JSON.stringify(pDiff.puzzleEntities);
      expect(differs).toBe(true);

      const solved = solvePuzzle(p1.startItems, p1.puzzleEntities, 'raft_dock', riverCrossing);
      expect(solved).toBeTruthy();
      expect(solved.steps).toBeGreaterThanOrEqual(preset.targetSteps);

      for (const ent of p1.puzzleEntities) {
        if (ent.reward) {
          expect(ent.requires).not.toContain(ent.reward);
        }
        // Lantern, Pickaxe & Map must never appear randomly in Home Village; Rope & Axe only on their dedicated slots
        expect(ent.reward).not.toBe('lantern');
        expect(ent.reward).not.toBe('pickaxe');
        expect(ent.reward).not.toBe('map');
        expect(ent.requires || []).not.toContain('lantern');
        expect(ent.requires || []).not.toContain('pickaxe');
        expect(ent.requires || []).not.toContain('map');
        if (ent.id !== 'raft_dock') {
          expect(ent.requires || []).not.toContain('rope');
        }
        if (!ent.id.startsWith('timber_tree_')) {
          expect(ent.requires || []).not.toContain('axe');
        }
      }
    }
  });

  it('enforces river/mountain obstacle collision until the Bridge Troll unlocks Zone 2', () => {
    const pNormal = generateRiverCrossingPuzzle(riverCrossing, RIVER_PRESETS.normal.targetSteps, RIVER_PRESETS.normal.numDiggers, 'collision-check');
    const s = pNormal.geometry?.screens || riverCrossing.mechanics.screens;
    const layout = pNormal.geometry?.homeVillageLayout;
    const dockGoal = pNormal.puzzleEntities.find(e => e.id === 'raft_dock');
    const campStart = pNormal.geometry?.campPos || riverCrossing.campPos;
    const polys = getRiverObstaclePolygons(s, pNormal.geometry);
    const lockedSegs = getRiverObstacleSegments([], [1], [], s, pNormal.geometry);
    const lockedPath = findGlobalPath(
      { x: campStart.x, y: campStart.y * s },
      { x: 50, y: ((layout?.zoneSplitY || 30) - 8) * s },
      lockedSegs,
      { width: 100, height: 100 * s },
      polys
    );
    expect(lockedPath).toEqual([]);

    const unlockedSegs = getRiverObstacleSegments([], [1, 2], ['troll'], s, pNormal.geometry);
    const unlockedPath = findGlobalPath(
      { x: campStart.x, y: campStart.y * s },
      { x: dockGoal.x, y: dockGoal.y * s },
      unlockedSegs,
      { width: 100, height: 100 * s },
      polys
    );
    expect(unlockedPath.length).toBeGreaterThan(0);
  });

  it('generates deterministic, dual-exit solvable Waterfall Cove puzzles across all presets and seals Zone 2 until waterfall entered', () => {
    for (const [presetId, preset] of Object.entries(WATERFALL_PRESETS)) {
      const p1 = generateWaterfallCovePuzzle(waterfallCove, preset.targetSteps, preset.numDiggers, `wf-${presetId}-seed`);

      expect(p1).toBeTruthy();
      expect(p1.startItems).toEqual(['axe']);
      expect(p1.goalEntityId).toBe('hidden_cavern');
      // Building takes 24 attempts, so one preset is enough to see that a seed gives the same puzzle again.
      if (presetId === 'easy') {
        const again = generateWaterfallCovePuzzle(waterfallCove, preset.targetSteps, preset.numDiggers, `wf-${presetId}-seed`);
        expect(again).toEqual(p1);
      }

      const ledge = p1.puzzleEntities.find(e => e.id === 'waterfall_ledge');
      const dwarf = p1.puzzleEntities.find(e => e.id === 'cave_dwarf');
      const cavern = p1.puzzleEntities.find(e => e.id === 'hidden_cavern');
      expect(ledge?.requires).toEqual([]);
      expect(ledge?.unlocksZones).toEqual([2]);
      expect(dwarf?.zone).toBe(2);
      expect(dwarf?.requires).toEqual(['axe']);
      expect(dwarf?.reward).toBe('lantern');
      expect(cavern?.zone).toBe(2);
      expect(cavern?.requires).toEqual(['lantern']);

      const caveSolved = solvePuzzle(p1.startItems, p1.puzzleEntities, 'hidden_cavern', waterfallCove);
      const seaSolved = solvePuzzle(p1.startItems, p1.puzzleEntities, 'raft_outlet', waterfallCove);
      expect(caveSolved).toBeTruthy();
      expect(seaSolved).toBeTruthy();
    }

    const wfPolys = getWaterfallObstaclePolygons(1.5);
    const lockedPath = findGlobalPath(
      { x: 27, y: 31 * 1.5 },
      { x: 52, y: 20 * 1.5 },
      getWaterfallObstacleSegments([], [1], [], 1.5),
      { width: 100, height: 150 },
      wfPolys,
      2
    );
    expect(lockedPath).toEqual([]);

    const unlockedPath = findGlobalPath(
      { x: 27, y: 31 * 1.5 },
      { x: 52, y: 20 * 1.5 },
      getWaterfallObstacleSegments([], [1, 2], [], 1.5),
      { width: 100, height: 150 },
      wfPolys,
      2
    );
    expect(unlockedPath.length).toBeGreaterThan(0);
    expect(unlockedPath[unlockedPath.length - 1]).toEqual({ x: 52, y: 20 * 1.5 });
  });
});
