import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import homeIsland from '../src/levels/home_island/index.ts';
import { generateHomeIslandPuzzle } from '../src/levels/home_island/generator.ts';
import { HOME_ISLAND_PRESETS } from '../src/levels/home_island/presets.ts';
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

describe('Campaign Progression Logic & Home Island Generator', () => {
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

  it('starts with only home_island unlocked, raftBuilt false, and Normal recommended difficulty', () => {
    const progress = createInitialCampaignProgress();
    expect(progress.raftBuilt).toBe(false);
    expect(getUnlockedNodes(progress)).toEqual(['home_island']);
    for (const node of CAMPAIGN_NODES) {
      expect(progress.nodes[node.id].recommendedDifficulty).toBe('normal');
      expect(progress.nodes[node.id].completions).toBe(0);
      if (node.id !== 'home_island') {
        expect(isNodeUnlocked(node.id, progress)).toBe(false);
      }
    }
  });

  it('completing home_island builds the raft, unlocks the 3 sea routes, and steps difficulty up', () => {
    const initial = createInitialCampaignProgress();
    const res = recordCampaignVictory(initial, 'home_island', 'normal');

    expect(res.raftJustBuilt).toBe(true);
    expect(res.progress.raftBuilt).toBe(true);
    expect(res.newlyUnlocked).toEqual(['river_crossing', 'underwater', 'ninja_garden']);
    expect(res.nextReplayDifficulty).toBe('hard');
    expect(res.progress.nodes.home_island.recommendedDifficulty).toBe('hard');
    expect(res.progress.nodes.home_island.highestCompleted).toBe('normal');
    expect(res.progress.nodes.home_island.completedDifficulties).toEqual(['normal']);
    expect(isNodeUnlocked('underground', res.progress)).toBe(false);
    expect(isNodeUnlocked('shipwreck_v2', res.progress)).toBe(false);
  });

  it('unlocks river -> underground -> deep_cave and underwater -> shipwreck_v2 chains', () => {
    let p = recordCampaignVictory(createInitialCampaignProgress(), 'home_island', 'normal').progress;

    const riverRes = recordCampaignVictory(p, 'river_crossing', 'normal');
    p = riverRes.progress;
    expect(riverRes.newlyUnlocked).toEqual(['underground']);
    expect(p.selectedNodeId).toBe('underground');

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

  it('clamps stepUpDifficulty at node maxPreset (expert across all 7 campaign nodes)', () => {
    expect(stepUpDifficulty('easy', 'expert')).toBe('normal');
    expect(stepUpDifficulty('normal', 'expert')).toBe('hard');
    expect(stepUpDifficulty('hard', 'expert')).toBe('expert');
    expect(stepUpDifficulty('expert', 'expert')).toBe('expert');

    expect(getAllowedPresetsForNode('ninja_garden')).toEqual(['easy', 'normal', 'hard', 'expert']);
    const p1 = recordCampaignVictory(createInitialCampaignProgress(), 'home_island', 'normal').progress;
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
    const r1 = recordCampaignRestartLowerDifficulty(p0, 'home_island', 'normal');
    expect(r1.wasLowered).toBe(true);
    expect(r1.nextDifficulty).toBe('easy');
    expect(r1.progress.nodes.home_island.recommendedDifficulty).toBe('easy');

    const r2 = recordCampaignRestartLowerDifficulty(r1.progress, 'home_island', 'easy');
    expect(r2.wasLowered).toBe(false);
    expect(r2.nextDifficulty).toBe('easy');
  });

  it('builds valid ActiveGameSettings for all 7 campaign nodes across allowed presets', () => {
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
    const afterHome = recordCampaignVictory(initial, 'home_island', 'easy').progress;
    expect(saveCampaignProgress(afterHome)).toBe(true);
    expect(window.localStorage.getItem(CAMPAIGN_STORAGE_KEY)).toBeTruthy();

    const loaded = loadCampaignProgress();
    expect(loaded.raftBuilt).toBe(true);
    expect(loaded.nodes.home_island.recommendedDifficulty).toBe('normal');

    const reset = resetCampaignProgress();
    expect(reset.raftBuilt).toBe(false);
    expect(loadCampaignProgress().raftBuilt).toBe(false);
  });

  it('generates deterministic, solvable Home Island puzzles across all presets without self-loops', () => {
    for (const [presetId, preset] of Object.entries(HOME_ISLAND_PRESETS)) {
      const p1 = generateHomeIslandPuzzle(homeIsland, preset.targetSteps, preset.numDiggers, `home-${presetId}-seed`);
      const p2 = generateHomeIslandPuzzle(homeIsland, preset.targetSteps, preset.numDiggers, `home-${presetId}-seed`);
      const pDiff = generateHomeIslandPuzzle(homeIsland, preset.targetSteps, preset.numDiggers, `home-${presetId}-other`);

      expect(p1).toBeTruthy();
      expect(p1.goalEntityId).toBe('raft_dock');
      expect(p1.startItems).toEqual(p2.startItems);
      expect(p1.solution).toEqual(p2.solution);

      const differs =
        JSON.stringify(p1.startItems) !== JSON.stringify(pDiff.startItems) ||
        JSON.stringify(p1.puzzleEntities) !== JSON.stringify(pDiff.puzzleEntities);
      expect(differs).toBe(true);

      const solved = solvePuzzle(p1.startItems, p1.puzzleEntities, 'raft_dock', homeIsland);
      expect(solved).toBeTruthy();
      expect(solved.steps).toBeGreaterThanOrEqual(preset.targetSteps);

      for (const ent of p1.puzzleEntities) {
        if (ent.reward) {
          expect(ent.requires).not.toContain(ent.reward);
        }
      }
    }
  });
});
