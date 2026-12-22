// Slow because generating an Underground puzzle takes about a second (the solver), and variety needs several seeds.
// So all checks of ordinary Underground puzzles share one pool: add yours here instead of generating more puzzles.
import { describe, expect, it } from 'vitest';
import { UNDERGROUND_SURFACE_ITEMS } from '../src/levels/cave_shared/data.ts';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
import { generateUndergroundPuzzle } from '../src/levels/underground/generator.ts';
import { expectWalkthroughWins } from './helpers/walkthrough.js';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';
import { checkRowsAgainstBaseline } from './levelCheck/ratchet.ts';
import { sweepPreset } from './levelCheck/sweep.ts';

const SEEDS = 5;
const average = values => values.reduce((sum, v) => sum + v, 0) / values.length;
const isSurfaceFood = item => UNDERGROUND_SURFACE_ITEMS.includes(item);
const zone1PickaxeCrates = p =>
  p.puzzleEntities.filter(e => e.zone === 1 && e.containerType === 'crate' && e.reward === 'pickaxe');

describe.skipIf(process.env.LEVEL_CHECK === '1')('Underground puzzle pool', { timeout: 120000 }, () => {
  let rows = null;
  /** Swept inside the first test that asks, not in `beforeAll`: Vitest starts slow files first, and hooks do not count. */
  const getRows = () => (rows ??= LEVEL_PRESET_CALLS.underground.map(call => sweepPreset('underground', call, SEEDS)));
  const getPool = () => Object.fromEntries(getRows().map(row => [row.call.presetId, row.puzzles]));

  /** Runs a check on every puzzle of the pool, or of some presets. */
  const eachPuzzle = (check, presetIds = ['easy', 'normal', 'hard', 'expert']) => {
    const pool = getPool();
    for (const presetId of presetIds) {
      expect(pool[presetId], presetId).toHaveLength(SEEDS);
      pool[presetId].forEach((p, k) => check(p, `${presetId}, seed ${k}`, presetId));
    }
  };

  it('is no worse than the Level Checker baseline', () => {
    checkRowsAgainstBaseline('underground', SEEDS, getRows());
  });

  it('"Show Solution" wins every puzzle', () => {
    eachPuzzle((p, label) => expectWalkthroughWins('underground', p, label));
  });

  it('is a pure pickaxe mine: no chasms, trolls or braziers, and moles only on Hard and Expert', () => {
    eachPuzzle((p, label, presetId) => {
      expect(p.goalEntityId, label).toBe('vault_rock');
      expect(p.geometry.braziers, label).toEqual([]);
      expect(p.puzzleEntities.filter(e => e.gateType === 'chasm' || e.gateType === 'guardian'), label).toEqual([]);
      expect(p.puzzleEntities.filter(e => String(e.id).startsWith('troll')), label).toEqual([]);
      if (presetId === 'easy' || presetId === 'normal') {
        expect(p.puzzleEntities.filter(e => e.type === 'mole' || String(e.id).startsWith('mole_')), label).toEqual([]);
      }
    });
  });

  it('has four-part rock gates that need two adjacent breaks, and one vault row on Easy, two on the others', () => {
    eachPuzzle((p, label, presetId) => {
      const vaultRows = presetId === 'easy' ? 1 : 2;
      expect(p.diagnostics, label).toMatchObject({ peekableRocks: 0, peekVerified: true, vaultRows });
      const gates = p.puzzleEntities.filter(e => e.isGatekeeper);
      expect(gates, label).toHaveLength(vaultRows === 2 ? 11 : 9);
      for (const gate of gates) {
        expect(Boolean(gate.peekable), `${label}: ${gate.id}`).toBe(false);
        expect(gate.rockSegments, `${label}: ${gate.id}`).toHaveLength(4);
        expect(gate.requiredAdjacent, `${label}: ${gate.id}`).toBe(2);
      }
      const vault = p.puzzleEntities.find(e => e.id === 'vault_rock');
      expect(vault, label).toMatchObject({ gateType: 'rock', requires: ['pickaxe'] });
      expect(p.puzzleEntities.some(e => e.id === 'vault_rock_outer'), label).toBe(vaultRows === 2);
    });
  });

  it('starts with surface food, which is traded only in Zones 1-3, and has no crystal ball', () => {
    eachPuzzle((p, label) => {
      expect(p.startItems, label).toHaveLength(3);
      expect(p.startItems.every(isSurfaceFood), label).toBe(true);
      const deepFoodTraders = p.puzzleEntities.filter(
        e => !e.isPreset && (e.zone || 1) > 3 && e.requires?.some(isSurfaceFood)
      );
      expect(deepFoodTraders, label).toEqual([]);

      expect(p.startItems, label).not.toContain('crystal');
      const crystals = p.puzzleEntities.filter(
        e => e.reward === 'crystal' || e.requires?.includes('crystal') || e.rockSegments?.some(s => s.reward === 'crystal')
      );
      expect(crystals, label).toEqual([]);
    });
  });

  it('keeps free items in crates and mounds, most crates empty, and three pickaxes in Zone 1', () => {
    eachPuzzle((p, label) => {
      const bare = p.puzzleEntities.filter(e => e.isPreset && !e.isExit && e.reward !== 'mushroom' && !e.containerType);
      expect(bare, label).toEqual([]);
      const crates = p.puzzleEntities.filter(e => e.containerType === 'crate');
      const filled = crates.filter(e => e.reward);
      expect(crates.length, label).toBeGreaterThanOrEqual(6);
      expect(crates.length - filled.length, label).toBeGreaterThan(filled.length);
      expect(zone1PickaxeCrates(p).reduce((sum, c) => sum + (c.rewardCount || 1), 0), label).toBe(3);
    });
  });

  it('gives mushrooms only as pickups, never from a trader, and nobody asks for the item they give', () => {
    eachPuzzle((p, label) => {
      expect(p.puzzleEntities.filter(e => e.reward && e.requires?.includes(e.reward)), label).toEqual([]);
      const sellers = p.puzzleEntities.filter(e => !e.isPreset && !e.isGatekeeper && e.reward === 'mushroom');
      expect(sellers, label).toEqual([]);
    });
  });

  it('ends at the Deep Cave exit, with nothing in the way before the vault', () => {
    eachPuzzle((p, label) => {
      expect(p.puzzleEntities.find(e => e.id === 'deep_cave_exit'), label).toMatchObject({ isExit: true, zone: 9 });
      expect(p.puzzleEntities.filter(e => e.isTreasure && e.zone === 9), label).toEqual([]);
      expect(p.puzzleEntities.filter(e => e.zone === 8 && !e.isGatekeeper), label).toEqual([]);
    });
  });

  it('has five rocks to dig at the bottom, which the solution ignores', () => {
    eachPuzzle((p, label) => {
      const rocks = p.puzzleEntities.filter(e => e.id.startsWith('bottom_rock_'));
      expect(rocks, label).toHaveLength(5);
      expect(rocks.every(r => r.isExtraRock && !r.isGatekeeper && !r.reward), label).toBe(true);
      expect(p.solution.filter(s => String(s.entityId).startsWith('bottom_rock_')), label).toEqual([]);
    });
  });

  it('from Normal up: both wings, items inside rocks, a double-pickaxe miner and stacked mushrooms', () => {
    eachPuzzle((p, label) => {
      expect(p.diagnostics.visitsBothWings, label).toBe(true);
      expect(p.puzzleEntities.some(e => e.rockSegments?.some(s => s.reward)), label).toBe(true);
      expect(p.puzzleEntities.some(e => e.reward === 'pickaxe' && (e.rewardCount || 1) >= 2), label).toBe(true);
      expect(p.difficulty.multiReqGateCount, label).toBeGreaterThanOrEqual(1);
      expect(p.puzzleEntities.filter(e => e.isPreset === 'mushroom').length, label).toBeGreaterThanOrEqual(3);
      expect(
        p.puzzleEntities.some(e => (e.requires || []).filter(r => r === 'mushroom').length >= 2),
        label
      ).toBe(true);
    }, ['normal', 'hard', 'expert']);
  });

  it('gets harder: Hard scores above Easy, and Expert is longer than Normal', () => {
    const pool = getPool();
    const scores = presetId => average(pool[presetId].map(p => p.difficulty.score));
    expect(scores('hard')).toBeGreaterThan(scores('easy'));
    const steps = presetId => pool[presetId].map(p => p.steps);
    expect(Math.min(...steps('expert'))).toBeGreaterThan(Math.max(...steps('normal')));
  });

  it('varies between seeds: routes, landmarks, pickaxe crates, starting food and food crates', () => {
    const pool = getPool();
    const routes = new Set(pool.hard.map(p => p.diagnostics.routeMode));
    expect(routes).toContain('loop_wins');
    expect(routes).toContain('shortcut_wins');

    expect(new Set(pool.normal.map(p => JSON.stringify(p.geometry.landmarks))).size).toBeGreaterThanOrEqual(2);

    const all = Object.values(pool).flat();
    const crateLayouts = all.map(p =>
      zone1PickaxeCrates(p).map(c => `${c.x},${c.y}:${c.rewardCount || 1}`).sort().join('|'));
    expect(new Set(crateLayouts).size).toBeGreaterThanOrEqual(2);

    const kindsOfFood = pool.normal.map(p => new Set(p.startItems).size);
    expect(Math.max(...kindsOfFood)).toBe(3);
    expect(Math.min(...kindsOfFood)).toBeLessThan(3);
    expect(pool.normal.some(p =>
      p.puzzleEntities.some(e => e.containerType === 'crate' && (e.zone || 1) <= 3 && isSurfaceFood(e.reward))
    )).toBe(true);
  });
});

it('Underground honours the longest steps setting', () => {
  const puzzle = generateUndergroundPuzzle(LEVEL_REGISTRY.underground, 12, 3, 'ug-max-12');
  expect(puzzle).not.toBeNull();
  expect(puzzle.steps).toBeGreaterThanOrEqual(12);
}, 30000);
