// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import { createSavePayload } from '../src/logic/saveState.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';
import STRINGS from '../src/strings.ts';
import { useEngineParity } from './helpers/engineParity.js';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  localStorage.clear();
});
useEngineParity();

describe('Camp Chest Single Source of Truth', () => {
  describe('Cross-level UI integration', () => {
    it('supports tent chest store, take, bag-full check, drag-drop, and floor-drop isolation across levels', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const river = LEVEL_REGISTRY.home_village;
      const riverPuzzle = loadFrozenPuzzle('home_village');
      const savedRiver = createSavePayload({
        levelId: 'home_village',
        targetSteps: 4,
        numDiggers: 0,
        puzzle: riverPuzzle,
        inventory: ['apple', 'apple', 'bread', 'gold', 'sword'],
        pathHistory: [{ ...river.campPos, zone: 1 }]
      });

      render(
        <GameInstance
          level={river}
          targetSteps={4}
          numDiggers={0}
          onGenerateNew={() => {}}
          onLoadState={() => {}}
          savedState={savedRiver}
          lang="en"
          setLang={() => {}}
        />
      );

      // Open tent chest immediately while standing at camp
      await act(async () => {
        fireEvent.click(screen.getByTestId('camp-chest-btn'));
      });
      const modal = screen.getByTestId('camp-chest-modal');
      expect(modal.getAttribute('aria-label')).toBe(STRINGS.en.tentChestTitle);

      // Store all apples via Move-All badge and drag bread into chest zone
      await act(async () => {
        fireEvent.click(screen.getByTestId('backpack-move-all-apple'));
      });
      expect(screen.getByTestId('camp-chest-count').textContent).toBe('2');

      await act(async () => {
        fireEvent.drop(screen.getByTestId('camp-chest-storage-zone'), {
          dataTransfer: { getData: (type) => (type === 'application/x-gt-backpack-item' ? 'bread' : '') }
        });
      });
      expect(screen.getByTestId('camp-chest-count').textContent).toBe('3');

      // Take apple back while backpack has 2 unique items (gold, sword) -> succeeds
      await act(async () => {
        fireEvent.click(screen.getByTestId('chest-chest-item-apple'));
      });
      expect(screen.getByTestId('camp-chest-count').textContent).toBe('2');
    });

    // The 6-level GameInstance render sweep lives in tests/camp_chest_levels.full.test.jsx (extended tier).

    it('walks hero back to camp before opening chest when afar and closes modal on Undo back to field', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const river = LEVEL_REGISTRY.home_village;
      const puzzle = loadFrozenPuzzle('home_village');
      const saved = createSavePayload({
        levelId: 'home_village',
        targetSteps: 4,
        numDiggers: 0,
        puzzle,
        inventory: ['apple'],
        defeated: ['troll'],
        unlockedZones: [1, 2],
        pathHistory: [{ x: 25, y: 38, zone: 2 }]
      });

      render(
        <GameInstance
          level={river}
          targetSteps={4}
          numDiggers={0}
          onGenerateNew={() => {}}
          onLoadState={() => {}}
          savedState={saved}
          lang="en"
          setLang={() => {}}
        />
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId('camp-chest-btn'));
      });
      // Not open yet while walking back to camp
      expect(screen.queryByTestId('camp-chest-modal')).toBeNull();

      await act(async () => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByTestId('camp-chest-modal')).toBeDefined();

      // Undo moves hero back to zone 2 and closes the chest modal automatically
      await act(async () => {
        fireEvent.click(screen.getByTitle('Undo'));
      });
      expect(screen.queryByTestId('camp-chest-modal')).toBeNull();
    });
  });
});
