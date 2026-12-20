// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import App from '../index.jsx';
import LEVEL_REGISTRY from '../src/levels/index.js';
import STRINGS from '../src/strings.js';
import { generateLevelPuzzle } from '../src/logic/generator.js';
import { makeFrozenSavePayload } from './fixtures/puzzleFixtures.ts';

describe('Gameplay Integration & Mechanics Tests', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('generates solvable puzzles for all registered levels across step counts', () => {
    const levelIds = Object.keys(LEVEL_REGISTRY);
    expect(levelIds).toContain('home_village');
    expect(levelIds).toContain('underground');
    expect(levelIds).toContain('underwater');

    for (const id of levelIds) {
      const level = LEVEL_REGISTRY[id];
      // Test generating puzzles with 3, 5 steps
      for (const steps of [3, 5]) {
        const puzzle = generateLevelPuzzle(level, steps, 1, `gameplay-${id}-${steps}`);
        expect(puzzle).toBeDefined();
        expect(puzzle.puzzleEntities.length).toBeGreaterThan(0);
        expect(puzzle.goalEntityId).toBeDefined();
        expect(puzzle.solution).toBeDefined();
        expect(puzzle.solution.length).toBeGreaterThan(0);
      }
    }
  });

  describe('Component interactions with timer simulation', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    it('handles item selection in inventory dock and switches between levels', async () => {
      render(<App initialSavedState={makeFrozenSavePayload('underground')} />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      // Find any rendered inventory slot item button that has an emoji
      const slotButtons = document.querySelectorAll('button[class*="rounded-[2.5cqw]"]');
      const activeSlot = Array.from(slotButtons).find(btn => btn.textContent.trim() !== '');
      expect(activeSlot).toBeDefined();

      // Clicking slot toggles selection state on and off
      await act(async () => {
        fireEvent.click(activeSlot);
      });
      expect(activeSlot.className).toContain('bg-amber-400');

      await act(async () => {
        fireEvent.click(activeSlot);
      });
      expect(activeSlot.className).not.toContain('bg-amber-400');

      // Open menu and switch to River Crossing
      const gearBtn = screen.getByText('⚙️');
      await act(async () => {
        fireEvent.click(gearBtn);
      });

      const genMapBtn = screen.getByText(STRINGS.he.generateMap);
      await act(async () => {
        fireEvent.click(genMapBtn);
      });

      const select = screen.getByRole('combobox');
      await act(async () => {
        fireEvent.change(select, { target: { value: 'home_village' } });
      });

      const submitGen = screen.getByText(STRINGS.he.genMap);
      await act(async () => {
        fireEvent.click(submitGen);
        vi.advanceTimersByTime(500);
      });

      // Floating lighting settings eye icon is no longer shown on any level
      expect(screen.queryByTitle('Lighting Settings')).toBeNull();
    });
  });
});
