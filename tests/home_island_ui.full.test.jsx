// @vitest-environment happy-dom
// Home Island walks on its own map (`IslandStage`): clicks on the way, undo, and trees that run out.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameInstance from '../src/components/GameInstance.tsx';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import { stateOf, useEngineParity } from './helpers/engineParity.js';

const pass = async ms => { await act(async () => { vi.advanceTimersByTime(ms); }); };
const click = async id => { await act(async () => { fireEvent.click(screen.getByTestId(id)); }); };
const until = async (isDone, what) => {
  for (let i = 0; i < 80; i++) {
    if (isDone()) return;
    await pass(250);
  }
  throw new Error(`waited in vain for: ${what}`);
};
const heroAt = () => {
  const { left, top } = screen.getByTestId('hero-sprite').style;
  return [parseFloat(left), parseFloat(top)];
};

describe('Home Island on its map', () => {
  const log = useEngineParity();
  const bag = () => stateOf(log)?.inventory ?? [];

  beforeEach(async () => {
    vi.useFakeTimers();
    const level = LEVEL_REGISTRY.home_island;
    const puzzle = generateLevelPuzzle(level, 5, 0, 'stage', null);
    const savedState = createSavePayload({
      levelId: level.id, targetSteps: 5, numDiggers: 0, puzzle, inventory: [], pathHistory: [{ ...puzzle.geometry.campPos, zone: 1 }]
    });
    render(
      <GameInstance level={level} targetSteps={5} numDiggers={0} onGenerateNew={() => {}} onLoadState={() => {}} savedState={savedState} lang="en" setLang={() => {}} />
    );
    await pass(300);
  });
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('a click on the way changes where the hero goes', async () => {
    const start = heroAt();
    await click('entity-farmer');
    await pass(1000);
    const onTheWay = heroAt();
    expect(Math.hypot(onTheWay[0] - start[0], onTheWay[1] - start[1])).toBeGreaterThan(0);
    await click('entity-forage_apple_0');
    await until(() => bag().length > 0, 'the apple');
    expect(bag()).toEqual(['apple']);
    await pass(3000);
    // The farmer was never reached, so she shows no wish
    expect(within(screen.getByTestId('entity-farmer')).queryByTitle('Wildflower')).toBeNull();
  });

  it('a picked apple is gone from the tree, and undo hangs it back', async () => {
    const apples = () => within(screen.getByTestId('entity-forage_apple_0')).queryAllByTestId('forage-item').length;
    const start = heroAt();
    expect(apples()).toBe(4);
    await click('entity-forage_apple_0');
    await until(() => bag().length > 0, 'the apple');
    await pass(1500);
    expect(apples()).toBe(3);
    expect(heroAt()).not.toEqual(start);
    await act(async () => { fireEvent.click(screen.getByText('↩️')); });
    await pass(500);
    expect(bag()).toEqual([]);
    expect(apples()).toBe(4);
    heroAt().forEach((v, i) => expect(Math.abs(v - start[i])).toBeLessThan(1));
  });
});
