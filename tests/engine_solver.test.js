// Phase 6 (docs/HEADLESS_ENGINE_PLAN.md): solver runs on legalActions + step (no duplicated rules),
// legalActions only emits accepted actions, and replaySolution certifies every level.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createGameState,
  getLevelDefinition,
  legalActions,
  replaySolution,
  step
} from '../src/engine/index.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const FROZEN_LEVELS = ['home_village', 'underground', 'underwater', 'deep_cave', 'shipwreck', 'ninja_garden'];

describe('Phase 6: solver contains search only', () => {
  it('src/logic/solver.ts has no level.id branches and does not import duplicated rule internals', () => {
    const code = fs
      .readFileSync(path.resolve(import.meta.dirname, '..', 'src', 'logic', 'solver.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code).not.toMatch(/\blevel\??\.id\s*[!=]==/);
    for (const forbidden of [
      'evaluateEntityTrade',
      'consumeRequiredItems',
      'getNextPhaseDefeatToken',
      'computeUnlockedZones',
      'SURFACING_REVERTS_MERMAN',
      'UNDERWATER_FISH_ITEM_IDS'
    ]) {
      expect(code, forbidden).not.toMatch(new RegExp(`\\b${forbidden}\\b`));
    }
  });
});

describe('legalActions invariant', () => {
  it('every action emitted by legalActions is accepted by step (live and abstract)', () => {
    for (const levelId of FROZEN_LEVELS) {
      const level = getLevelDefinition(levelId);
      const puzzle = loadFrozenPuzzle(levelId);
      const state = createGameState(level, puzzle);

      for (const act of legalActions(state, level)) {
        const res = step(state, act, level);
        expect(res.rejected, `${levelId} live ${JSON.stringify(act)}`).toBeUndefined();
      }
      for (const act of legalActions(state, level, { abstract: true })) {
        const res = step(state, act, level, { abstract: true });
        expect(res.rejected, `${levelId} abstract ${JSON.stringify(act)}`).toBeUndefined();
      }
    }
  });

  it('emits confirmOutOfAir choices when a sea diver is drowning', () => {
    const level = getLevelDefinition('underwater');
    const puzzle = loadFrozenPuzzle('underwater');
    const drowning = createGameState(level, puzzle, {
      inventory: ['fish', 'comb'],
      levelState: { air: 0, outOfAir: { items: ['fish', 'comb'], dropPos: { x: 50, y: 50 }, lostAtSea: false } }
    });
    const acts = legalActions(drowning, level);
    expect(acts.every(a => a.type === 'confirmOutOfAir')).toBe(true);
    expect(acts.map(a => a.keep)).toEqual([null, 'fish', 'comb']);
    for (const act of acts) {
      expect(step(drowning, act, level).rejected).toBeUndefined();
    }
  });
});

describe('replaySolution certification', () => {
  it('replays all 6 frozen fixtures to victory under live engine rules', () => {
    for (const levelId of FROZEN_LEVELS) {
      const level = getLevelDefinition(levelId);
      const puzzle = loadFrozenPuzzle(levelId);
      const res = replaySolution(level, puzzle, { allowSurfacing: true });
      expect(res.won, `${levelId}: ${res.failure}`).toBe(true);
    }
  });
});
