// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import { createSavePayload } from '../src/logic/saveState.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

// Extended-tier cross-level sweep: mounts the full GameInstance for every level (~1s, ~550ms of it
// the underground rock-facet SVG). Per-level chest config, camp proximity and floor-drop filtering
// are unit-tested in the fast suite (tests/camp_chest.test.jsx).

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Camp Chest cross-level UI sweep', () => {
  it('renders camp chest button on all 6 registered levels and keeps underground floor drops out of chest', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    for (const levelId of ['home_village', 'underground', 'underwater', 'deep_cave', 'shipwreck', 'ninja_garden']) {
      const level = LEVEL_REGISTRY[levelId];
      const puzzle = loadFrozenPuzzle(levelId);
      const camp = puzzle.geometry?.campPos || level.campPos;
      const floorDrop = levelId === 'underground'
        ? [{ uid: 'floor-gem', id: 'gem', x: camp.x + 8, y: camp.y + 8, zone: 1 }]
        : [];

      const saved = createSavePayload({
        levelId,
        targetSteps: 3,
        numDiggers: 0,
        puzzle,
        campItems: floorDrop,
        pathHistory: [{ ...camp, zone: 1 }]
      });

      render(
        <GameInstance
          level={level}
          targetSteps={3}
          numDiggers={0}
          onGenerateNew={() => {}}
          onLoadState={() => {}}
          savedState={saved}
          lang="en"
          setLang={() => {}}
        />
      );

      await act(async () => {
        vi.advanceTimersByTime(100);
      });

      const btn = screen.getByTestId('camp-chest-btn');
      expect(btn).toBeDefined();

      if (levelId === 'underground') {
        // Floor-dropped gem renders on the cave floor, NOT inside the chest
        expect(screen.getByTestId('ground-item-gem')).toBeDefined();
        expect(screen.queryByTestId('camp-chest-count')).toBeNull();
      }

      // Hero stands at camp, so the chest opens immediately without a walk-back
      await act(async () => {
        fireEvent.click(btn);
      });
      expect(screen.getByTestId('camp-chest-modal'), levelId).toBeDefined();

      cleanup();
    }
  });
});
