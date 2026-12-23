// What every level owes the game (AGENTS.md, "Architecture"). A new directory under `src/levels/` with a
// `definition.ts` is picked up by itself and fails here until it is registered everywhere and playable headless.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createGameState,
  legalActions,
  planWalkthrough,
  restoreGameState,
  serializeGameState,
  step,
  tick
} from '../src/engine/index.ts';
import LEVEL_LOGIC_REGISTRY from '../src/levels/logicRegistry.ts';
import { LEVEL_RULES } from '../src/levels/rulesRegistry.ts';
import { getLevelSettingsSpec } from '../src/levels/settingsRegistry.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';

const SRC = path.resolve(import.meta.dirname, '..', 'src');
const LEVELS_DIR = path.join(SRC, 'levels');
const LEVEL_IDS = fs
  .readdirSync(LEVELS_DIR)
  .filter(name => fs.existsSync(path.join(LEVELS_DIR, name, 'definition.ts')))
  .sort();

/** Levels edited with the generic menu settings, on purpose. */
const WITHOUT_SETTINGS = [];

/** Engine actions no component sends, each with its reason. */
const NOT_SENT_BY_THE_UI = {
  attemptCatchNinja: 'a whole catch in one step, for scenarios and the solver',
  triggerSweep: 'the sweep starts from `arrive` at the lantern; this one is for tests',
  outOfAirDrop: 'the drop without a choice, for replays'
};

const sameJson = (a, b) => expect(JSON.stringify(a)).toBe(JSON.stringify(b));

/**
 * The frozen puzzle of each level and the actions that win it. These tests are about the rules; that freshly generated
 * puzzles can be won too is checked in constructive_generation.test.js and walkthrough.full.test.js.
 */
const games = new Map();
function gameOf(levelId) {
  if (!games.has(levelId)) {
    const level = LEVEL_LOGIC_REGISTRY[levelId];
    const puzzle = loadFrozenPuzzle(levelId);
    const plan = planWalkthrough(level, puzzle, levelId === 'shipwreck_v2' ? { lanternfishAt: { x: 60, y: 332 } } : {});
    games.set(levelId, { level, puzzle, plan });
  }
  return games.get(levelId);
}

/** Plays `actions` with some time passing before each, and returns every state on the way. */
function play(start, actions, level) {
  const states = [start];
  for (const action of actions) {
    const waited = tick(states.at(-1), 700, level).state;
    states.push(step(waited, action, level).state);
  }
  return states;
}

it('knows all levels', () => {
  expect(LEVEL_IDS.length).toBeGreaterThanOrEqual(9);
  expect(Object.keys(LEVEL_LOGIC_REGISTRY).sort()).toEqual(LEVEL_IDS);
});

describe.each(LEVEL_IDS)('%s', levelId => {
  it('has rules, settings, components, presets and a Level Checker baseline of its own', () => {
    // Without an entry the engine would quietly play generic rules, and the menu show generic settings.
    expect(LEVEL_RULES[levelId]?.id, 'src/levels/rulesRegistry.ts').toBe(levelId);
    const hasOwnSettings = getLevelSettingsSpec(levelId) !== getLevelSettingsSpec('no such level');
    expect(hasOwnSettings, 'src/levels/settingsRegistry.ts').toBe(!WITHOUT_SETTINGS.includes(levelId));
    expect(fs.readFileSync(path.join(LEVELS_DIR, 'index.ts'), 'utf8'), 'src/levels/index.ts').toContain(`'./${levelId}/index.ts'`);
    expect(LEVEL_PRESET_CALLS[levelId]?.length, 'tests/levelCheck/presets.ts').toBeGreaterThan(0);
    expect(fs.existsSync(path.join(import.meta.dirname, 'levelCheck', 'baseline', `${levelId}.json`)), 'run npm run level-check').toBe(true);
  });

  it('can be won without the UI, from plain JSON state', () => {
    const { level, puzzle, plan } = gameOf(levelId);
    expect(plan).not.toBeNull();
    let state = createGameState(level, puzzle);
    expect(legalActions(state, level).length).toBeGreaterThan(0);
    for (const action of plan) {
      const result = step(state, action, level);
      expect(result.rejected, JSON.stringify(action)).toBeUndefined();
      state = result.state;
      // Anything JSON cannot carry (a Map, a function, undefined in an array) would be lost in a save. The puzzle
      // is saved apart (its entity list also carries generation notes for the solver).
      const { puzzle: _puzzle, ...game } = state;
      expect(JSON.parse(JSON.stringify(game))).toEqual(game);
    }
    expect(state.status).toBe('won');
  });

  it('plays the same game twice for the same seed and actions', () => {
    const { level, puzzle, plan } = gameOf(levelId);
    const run = () => play(createGameState(level, structuredClone(puzzle)), plan, level).at(-1);
    sameJson(run(), run());
  });

  it('a step or a tick never changes the state it was given', () => {
    const { level, puzzle, plan } = gameOf(levelId);
    const states = [createGameState(level, puzzle)];
    const before = [JSON.stringify(states[0])];
    for (const action of plan) {
      const ticked = tick(states.at(-1), 700, level).state;
      const stepped = step(ticked, action, level).state;
      states.push(ticked, stepped);
      before.push(JSON.stringify(ticked), JSON.stringify(stepped));
    }
    states.forEach((state, i) => expect(JSON.stringify(state) === before[i], `state ${i}`).toBe(true));
  });

  it('goes on from a save as if nothing had happened', () => {
    const { level, puzzle, plan } = gameOf(levelId);
    const half = Math.ceil(plan.length / 2);
    const saved = play(createGameState(level, puzzle), plan.slice(0, half), level).at(-1);
    const loaded = restoreGameState(level, puzzle, JSON.parse(JSON.stringify(serializeGameState(saved))), {
      seed: saved.seed,
      settings: saved.settings
    });
    expect(loaded).toEqual(saved);
    const rest = plan.slice(half);
    expect(play(loaded, rest, level).at(-1)).toEqual(play(saved, rest, level).at(-1));
  });
});

it('the UI can do everything the rules offer', () => {
  const view = [];
  const collect = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) collect(full);
      else if (dir.startsWith(path.join(SRC, 'components')) || entry.name.endsWith('.tsx')) view.push(fs.readFileSync(full, 'utf8'));
    }
  };
  collect(path.join(SRC, 'components'));
  collect(LEVELS_DIR);
  const text = view.join('\n');
  const core = ['interact', 'goToCamp', 'chestStore', 'chestTake', 'pickUpItem', 'dropItem', 'heroAt'];
  const offered = new Set([...core, ...Object.values(LEVEL_RULES).flatMap(rules => Object.keys(rules.actions ?? {}))]);
  const unsent = [...offered].filter(type => !new RegExp(`type: '${type}'`).test(text)).sort();
  expect(unsent, 'wire the action up, or list it with its reason').toEqual(Object.keys(NOT_SENT_BY_THE_UI).sort());
});
