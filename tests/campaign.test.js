import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import riverCrossing from '../src/levels/river_crossing/index.ts';
import { generateRiverCrossingPuzzle } from '../src/levels/river_crossing/generator.ts';
import { RIVER_PRESETS } from '../src/levels/river_crossing/presets.ts';
import { getRiverObstaclePolygons, getRiverObstacleSegments } from '../src/levels/river_crossing/data.ts';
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

  it('starts with only river_crossing unlocked, raftBuilt false, and Normal recommended difficulty', () => {
    const progress = createInitialCampaignProgress();
    expect(progress.raftBuilt).toBe(false);
    expect(getUnlockedNodes(progress)).toEqual(['river_crossing']);
    for (const node of CAMPAIGN_NODES) {
      expect(progress.nodes[node.id].recommendedDifficulty).toBe('normal');
      expect(progress.nodes[node.id].completions).toBe(0);
      if (node.id !== 'river_crossing') {
        expect(isNodeUnlocked(node.id, progress)).toBe(false);
      }
    }
  });

  it('completing river_crossing builds the raft, unlocks Cave/Sea/Mist routes, and steps difficulty up', () => {
    const initial = createInitialCampaignProgress();
    const res = recordCampaignVictory(initial, 'river_crossing', 'normal');

    expect(res.raftJustBuilt).toBe(true);
    expect(res.progress.raftBuilt).toBe(true);
    expect(res.newlyUnlocked).toEqual(['underground', 'underwater', 'ninja_garden']);
    expect(res.nextReplayDifficulty).toBe('hard');
    expect(res.progress.nodes.river_crossing.recommendedDifficulty).toBe('hard');
    expect(res.progress.nodes.river_crossing.highestCompleted).toBe('normal');
    expect(res.progress.nodes.river_crossing.completedDifficulties).toEqual(['normal']);
    expect(res.progress.selectedNodeId).toBe('underground');
    expect(isNodeUnlocked('deep_cave', res.progress)).toBe(false);
    expect(isNodeUnlocked('shipwreck_v2', res.progress)).toBe(false);
  });

  it('unlocks underground -> deep_cave and underwater -> shipwreck_v2 chains', () => {
    let p = recordCampaignVictory(createInitialCampaignProgress(), 'river_crossing', 'normal').progress;

    const ugRes = recordCampaignVictory(p, 'underground', 'normal');
    p = ugRes.progress;
    expect(ugRes.newlyUnlocked).toEqual(['deep_cave']);
    expect(p.selectedNodeId).toBe('deep_cave');

    const uwRes = recordCampaignVictory(p, 'underwater', 'hard');
    p = uwRes.progress;
    expect(uwRes.newlyUnlocked).toEqual(['shipwreck_v2']);
    expect(p.nodes.underwater.recommendedDifficulty).toBe('expert');

    const summary = getCampaignSummary(p);
    expect(summary.completedCount).toBe(3);
    expect(summary.totalCount).toBe(6);
    expect(summary.raftBuilt).toBe(true);
  });

  it('clamps stepUpDifficulty at node maxPreset (expert across all 6 campaign nodes)', () => {
    expect(stepUpDifficulty('easy', 'expert')).toBe('normal');
    expect(stepUpDifficulty('normal', 'expert')).toBe('hard');
    expect(stepUpDifficulty('hard', 'expert')).toBe('expert');
    expect(stepUpDifficulty('expert', 'expert')).toBe('expert');

    expect(getAllowedPresetsForNode('ninja_garden')).toEqual(['easy', 'normal', 'hard', 'expert']);
    const p1 = recordCampaignVictory(createInitialCampaignProgress(), 'river_crossing', 'normal').progress;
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
    const r1 = recordCampaignRestartLowerDifficulty(p0, 'river_crossing', 'normal');
    expect(r1.wasLowered).toBe(true);
    expect(r1.nextDifficulty).toBe('easy');
    expect(r1.progress.nodes.river_crossing.recommendedDifficulty).toBe('easy');

    const r2 = recordCampaignRestartLowerDifficulty(r1.progress, 'river_crossing', 'easy');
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
    const afterStart = recordCampaignVictory(initial, 'river_crossing', 'easy').progress;
    expect(saveCampaignProgress(afterStart)).toBe(true);
    expect(window.localStorage.getItem(CAMPAIGN_STORAGE_KEY)).toBeTruthy();

    const loaded = loadCampaignProgress();
    expect(loaded.raftBuilt).toBe(true);
    expect(loaded.nodes.river_crossing.recommendedDifficulty).toBe('normal');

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
      expect(trees).toHaveLength(4);
      for (const tree of trees) {
        expect(tree.requires).toEqual(['axe']);
        expect(tree.keepRequires).toEqual(['axe']);
        expect(tree.reward).toBe('wood');
        expect(tree.rewardCount).toBe(1);
      }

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
      }
    }
  });

  it('enforces river/mountain obstacle collision until the Bridge Troll unlocks Zone 2', () => {
    const polys = getRiverObstaclePolygons(2);
    const lockedSegs = getRiverObstacleSegments([], [1], [], 2);
    const lockedPath = findGlobalPath(
      { x: 36, y: 90 * 2 },
      { x: 50, y: 30 * 2 },
      lockedSegs,
      { width: 100, height: 200 },
      polys
    );
    expect(lockedPath).toEqual([]);

    const unlockedSegs = getRiverObstacleSegments([], [1, 2], ['troll'], 2);
    const unlockedPath = findGlobalPath(
      { x: 36, y: 90 * 2 },
      { x: 81, y: 41 * 2 },
      unlockedSegs,
      { width: 100, height: 200 },
      polys
    );
    expect(unlockedPath.length).toBeGreaterThan(0);
  });
});
