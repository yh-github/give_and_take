// UI/engine parity: whatever a test does through the UI must be explained by the actions the View sent to the engine.
// `useEngineParity()` records them and, after each test, plays them back on the engine alone and compares the state
// after every single one. A rule that lives in a component (or a state the View changed on its own) shows up as a
// difference, or as a victory the engine knows nothing about.
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, expect } from 'vitest';
import { setEngineRecorder } from '../../src/components/engineRecorder.ts';
import { getLevelDefinition, getLevelRules, step, tick } from '../../src/engine/index.ts';
import STRINGS from '../../src/strings.ts';

/** Plays the log back on the engine alone. Fails at the first entry that ends in another state. */
export function expectParity(log) {
  let state = null;
  let undoStack = [];
  log.forEach((entry, i) => {
    if (entry.kind === 'load') {
      state = entry.state;
      undoStack = [];
      return;
    }
    if (entry.kind === 'checkpoint') {
      undoStack.push(state);
      return;
    }
    const level = getLevelDefinition(entry.after.levelId);
    if (entry.kind === 'tick') {
      state = tick(state, entry.dtMs, level).state;
    } else if (entry.kind === 'step') {
      const { x, y, zone } = entry.hero;
      state = step({ ...state, hero: { ...state.hero, x, y, zone } }, entry.action, level).state;
    } else {
      // The stack may have come with a loaded save; then only the engine's own state can tell where it leads.
      const restored = undoStack.pop();
      const resume = getLevelRules(level.id).resumeUndone;
      state = !restored ? entry.after : resume ? resume(restored, state) : restored;
    }
    if (JSON.stringify(state) === JSON.stringify(entry.after)) return;
    const what = entry.kind === 'step' ? JSON.stringify(entry.action) : entry.kind;
    expect(entry.after, `entry ${i} (${what}): the UI's state differs from the engine's`).toEqual(state);
  });
  return state;
}

/** Records every test of the file (or `describe`) and checks its parity at the end. Returns the live log. */
export function useEngineParity() {
  const log = [];
  beforeEach(() => {
    log.length = 0;
    setEngineRecorder(entry => log.push(entry));
  });
  // Hooks added later run first: the file's own `cleanup()` must not take the screen away before the check.
  afterEach(() => {
    setEngineRecorder(null);
    const state = expectParity(log);
    if (victoryMessage()) {
      expect(state?.status, 'the UI celebrates a victory the engine does not know about').toBe('won');
    }
  });
  return log;
}

const VICTORY_TITLES = ['questComplete', 'waterfallCaveVictoryTitle', 'waterfallSeaVictoryTitle', 'sailAwayTitle'];

/** The victory message on screen, whichever ending it is. */
export function victoryMessage() {
  for (const key of VICTORY_TITLES) {
    const el = STRINGS.en[key] && screen.queryByText(STRINGS.en[key]);
    if (el) return el;
  }
  return null;
}

/** The engine's state now, according to the log. */
export function stateOf(log) {
  const last = log.findLast(entry => entry.kind !== 'checkpoint');
  return last?.after ?? last?.state ?? null;
}
