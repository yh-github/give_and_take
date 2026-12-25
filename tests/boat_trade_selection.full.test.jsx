// @vitest-environment happy-dom
// A playtest of Under the Sea ended in a dead game: no creature showed what it wants any more. A boat had taken the
// fish that was selected in the backpack, the fish stayed "selected", and every tap offered an item nobody had.
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import { createSavePayload } from '../src/logic/saveState.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';
import { useEngineParity } from './helpers/engineParity.js';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  localStorage.clear();
});
useEngineParity();

const step = async ms => {
  for (let t = 0; t < ms; t += 100) await act(async () => { vi.advanceTimersByTime(100); });
};
const click = async el => act(async () => { fireEvent.click(el); });
const slots = () => [...document.querySelectorAll('[data-testid="inventory-backpack-dock"] button')]
  .filter(b => !b.disabled && b.querySelector('[data-sprite-id]'));
const isSelected = slot => slot.className.includes('bg-amber-400');
const spriteOf = el => el.querySelector('[data-sprite-id]').dataset.spriteId;
const bubbleOf = id => screen.getByTestId(`entity-${id}`).querySelector('.bg-white.rounded-2xl');

describe('Trading with a boat while an item is selected', () => {
  it('lets go of the item the boat took, so creatures still show what they want', async () => {
    vi.useFakeTimers();
    const level = LEVEL_REGISTRY.underwater;
    const puzzle = loadFrozenPuzzle('underwater');
    render(
      <GameInstance
        level={level}
        targetSteps={5}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={createSavePayload({
          levelId: 'underwater',
          targetSteps: 5,
          numDiggers: 0,
          puzzle,
          inventory: ['fish', 'gold_fish', 'blowfish'],
          air: 20,
          pathHistory: [{ x: 50, y: 20, zone: 1 }]
        })}
        lang="en"
        setLang={() => {}}
      />
    );
    await step(600);
    const boat = document.querySelector('[data-testid^="roaming-boat-"]');
    const wanted = spriteOf(boat);
    const offered = slots().find(b => spriteOf(b) === wanted);
    await click(offered);
    expect(slots().filter(isSelected).map(spriteOf)).toEqual([wanted]);

    await click(boat);
    await step(3000);
    expect(slots().map(spriteOf)).not.toContain(wanted);
    expect(slots().filter(isSelected)).toEqual([]);

    const creature = puzzle.puzzleEntities.find(e => e.id.startsWith('mermaid') && e.zone === 1);
    await click(screen.getByTestId(`entity-${creature.id}`));
    await step(1500);
    expect(bubbleOf(creature.id)).not.toBeNull();
  });
});
