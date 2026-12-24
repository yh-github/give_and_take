// @vitest-environment happy-dom
// The UI plays the game the engine describes (AGENTS.md, "Architecture"). Every level is won twice through the real
// UI, once with "Show Solution" and once by clicking, and the recorded actions are played back on the engine alone
// (tests/helpers/engineParity.js). A new level is covered by itself.
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameInstance from '../src/components/GameInstance.tsx';
import { createGameState, getLevelDefinition, planWalkthrough, step } from '../src/engine/index.ts';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import STRINGS from '../src/strings.ts';
import { expectParity, stateOf,useEngineParity, victoryMessage } from './helpers/engineParity.js';
import { LEVEL_PRESET_CALLS } from './levelCheck/presets.ts';

const LEVEL_IDS = Object.keys(LEVEL_REGISTRY);

/** Levels whose clicks need aim and timing; their own UI tests win them by hand, with the same parity check. */
const CLICKED_ELSEWHERE = {
  ninja_garden: 'tests/ninja_garden_ui.full.test.jsx',
  underwater: 'tests/underwater_ui.full.test.jsx (fish and boats; no whole game)'
};

const pass = async ms => {
  await act(async () => { vi.advanceTimersByTime(ms); });
};

/** Lets time pass until `isDone`, or fails. */
async function until(isDone, what, { stepMs = 250, maxSteps = 80 } = {}) {
  for (let i = 0; i < maxSteps; i++) {
    if (isDone()) return;
    await pass(stepMs);
  }
  throw new Error(`waited in vain for: ${what}`);
}

const click = async el => {
  await act(async () => { fireEvent.click(el); });
};

function mountLevel(levelId, { inventory } = {}) {
  const level = LEVEL_REGISTRY[levelId];
  const call = LEVEL_PRESET_CALLS[levelId][0];
  const puzzle = generateLevelPuzzle(level, call.targetSteps, call.numDiggers, 'parity', call.settings);
  const camp = puzzle.geometry?.campPos ?? level.campPos;
  const savedState = createSavePayload({
    levelId,
    targetSteps: call.targetSteps,
    numDiggers: call.numDiggers,
    puzzle,
    inventory: inventory ?? puzzle.startItems ?? [],
    pathHistory: [{ ...camp, zone: 1 }],
    settings: call.settings
  });
  render(
    <GameInstance
      level={level}
      targetSteps={call.targetSteps}
      numDiggers={call.numDiggers}
      onGenerateNew={() => {}}
      onLoadState={() => {}}
      savedState={savedState}
      lang="en"
      setLang={() => {}}
    />
  );
  return { level, puzzle };
}

it('the parity check notices a state the View changed by itself', () => {
  const level = getLevelDefinition('underwater');
  const puzzle = generateLevelPuzzle(level, 3, 0, 'tampered', null);
  const state = createGameState(level, puzzle);
  const action = { type: 'moveTo', x: 30, y: 40 };
  const entry = after => ({ kind: 'step', action, hero: state.hero, after });
  const honest = step(state, action).state;
  const load = { kind: 'load', state };
  expect(() => expectParity([load, entry(honest)])).not.toThrow();
  expect(() => expectParity([load, entry({ ...honest, inventory: ['pearl'] })])).toThrow(/the UI's state differs/);
});

describe('UI/engine parity', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
    localStorage.clear();
  });
  const log = useEngineParity();
  beforeEach(() => { vi.useFakeTimers(); });

  it.each(LEVEL_IDS)('%s: Show Solution wins the engine\'s game', async levelId => {
    mountLevel(levelId);
    await pass(300);
    await click(screen.getByText('⚙️'));
    await click(screen.getByText(STRINGS.en.showSolution));
    await until(() => stateOf(log)?.status === 'won', 'the engine to be won', { maxSteps: 400 });
    await until(victoryMessage,'the victory message', { maxSteps: 120 });
  }, 60000);

  it.each(LEVEL_IDS.filter(id => !(id in CLICKED_ELSEWHERE)))('%s: clicking through the solution wins it', async levelId => {
    // The trench is dark: the hero sets out with a lanternfish in hand instead of hunting one.
    const inTheDark = levelId === 'shipwreck_v2';
    const { level, puzzle } = mountLevel(levelId, inTheDark ? { inventory: ['blowfish'] } : {});
    const plan = planWalkthrough(level, puzzle, inTheDark ? { lanternfishAt: { x: 60, y: 332 } } : {});
    await pass(300);

    /** Accepted player actions of this type so far. */
    const doneCount = type => log.filter(e => e.kind === 'step' && e.action.type === type).length;
    const backpackButton = itemId => {
      const slot = [...new Set(stateOf(log).inventory)].indexOf(itemId);
      expect(slot, `${itemId} in the backpack`).toBeGreaterThanOrEqual(0);
      const dock = screen.getByTestId('inventory-backpack-dock').closest('div');
      return [...dock.querySelectorAll('button')].filter(b => b.className.includes('w-[14cqw]'))[slot];
    };
    const select = async wanted => {
      for (const itemId of new Set(stateOf(log).inventory)) {
        const isSelected = backpackButton(itemId).className.includes('bg-amber-400');
        if (isSelected !== wanted.includes(itemId)) await click(backpackButton(itemId));
      }
    };
    const targetOf = action => {
      if (action.type !== 'interact') return null;
      const segment = action.segment === undefined ? null : screen.queryByTestId(`rock-seg-${action.entityId}-${action.segment}`);
      return segment ?? screen.queryByTestId(`entity-${action.entityId}`);
    };

    for (const action of inTheDark ? plan.slice(1) : plan) {
      const before = doneCount(action.type);
      const label = JSON.stringify(action);
      if (action.type === 'interact') {
        await select(action.offer ?? []);
        await until(() => targetOf(action), `${label} on screen`);
        await click(targetOf(action));
      } else if (action.type === 'catchFish') {
        await click(document.querySelector('.animate-fish-swim'));
      } else if (action.type === 'swimToSurface') {
        await click(screen.getByTestId('air-indicator'));
      } else if (action.type === 'openStrongroom') {
        await click(screen.getByTestId('shipwreck-v2-strongroom-chest'));
      } else if (action.type === 'goToCamp') {
        await select([]);
        await click(screen.getByTestId('camp-chest-btn'));
      } else if (action.type === 'chestStore') {
        await click(backpackButton(action.itemId));
      } else if (action.type === 'chestTake') {
        await click(screen.getByTestId(`chest-chest-item-${action.itemId}`));
      } else if (action.type === 'skipMix') {
        await click(screen.getByTestId('shuffle-skip'));
      } else if (action.type === 'pickScoop') {
        await click(screen.getByTestId(`shuffle-bucket-${action.bucketId}`));
      } else if (action.type === 'skipRide') {
        await click(screen.getByTestId('ride-skip'));
      } else if (action.type === 'leaveShuffle') {
        await click(screen.getByTestId('shuffle-leave'));
      } else {
        throw new Error(`teach this test to click ${label}, or list the level in CLICKED_ELSEWHERE`);
      }
      await until(() => doneCount(action.type) > before, label);
      // Let the animations finish, as a player would (the Sea Witch's spell is the longest).
      await pass(action.entityId === 'sea_witch' ? 8000 : 1500);
    }
    await until(() => stateOf(log).status === 'won', 'the engine to be won');
    await until(victoryMessage,'the victory message', { maxSteps: 120 });
  }, 60000);
});
