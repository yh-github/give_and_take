// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import {
  getCampChestConfig,
  getCampChestItems,
  isCampChestItem,
  isHeroAtCamp,
  resolveCampChestTitle,
  storeItemInCampChest,
  takeItemFromCampChest
} from '../src/logic/campChest.ts';
import STRINGS from '../src/strings.ts';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Camp Chest Single Source of Truth', () => {
  describe('Pure campChest logic', () => {
    it('resolves level-appropriate chest config and respects opt-out or overrides', () => {
      expect(getCampChestConfig(LEVEL_REGISTRY.underwater).theme).toBe('raft');
      expect(getCampChestConfig(LEVEL_REGISTRY.shipwreck).theme).toBe('anchor');
      expect(getCampChestConfig(LEVEL_REGISTRY.ninja_garden).theme).toBe('pavilion');
      expect(getCampChestConfig(LEVEL_REGISTRY.river_crossing).theme).toBe('tent');
      expect(getCampChestConfig(LEVEL_REGISTRY.underground).theme).toBe('tent');
      expect(getCampChestConfig(LEVEL_REGISTRY.deep_cave).theme).toBe('tent');

      const disabled = getCampChestConfig({
        id: 'custom',
        mechanics: { hasCampChest: false }
      });
      expect(disabled.enabled).toBe(false);

      const custom = getCampChestConfig({
        id: 'custom',
        mechanics: { campChest: { icon: '🎒', fallbackTitle: 'Stash', theme: 'anchor' } }
      });
      expect(custom.enabled).toBe(true);
      expect(custom.icon).toBe('🎒');
      expect(custom.theme).toBe('anchor');
      expect(resolveCampChestTitle(custom, STRINGS.en)).toBe('Stash');
    });

    it('distinguishes chest items from cave floor drops, sea drops, and legacy underwater saves', () => {
      expect(isCampChestItem('underground', { inChest: true })).toBe(true);
      expect(isCampChestItem('underground', { isFloating: false, isSunken: false })).toBe(false);
      expect(isCampChestItem('deep_cave', { isFloating: false, isSunken: false })).toBe(false);
      expect(isCampChestItem('shipwreck', { isFloating: true, isSunken: false })).toBe(false);
      expect(isCampChestItem('underwater', { isFloating: false, isSunken: false })).toBe(true);
      expect(isCampChestItem('underwater', { isFloating: true, isSunken: false })).toBe(false);
      expect(isCampChestItem('underwater', { isFloating: false, isSunken: true })).toBe(false);
    });

    it('stores, takes, and enforces 4-unique-slot capacity cleanly', () => {
      const campPos = { x: 50, y: 92 };
      const s1 = storeItemInCampChest(['apple', 'apple', 'bread'], [], 'apple', campPos, true, 1000);
      expect(s1.changed).toBe(true);
      expect(s1.nextInventory).toEqual(['bread']);
      expect(s1.nextCampItems).toHaveLength(2);
      expect(s1.nextCampItems.every(ci => ci.inChest === true)).toBe(true);

      const filtered = getCampChestItems(LEVEL_REGISTRY.river_crossing, [
        ...s1.nextCampItems,
        { uid: 'floor-1', id: 'key', x: 20, y: 40 }
      ]);
      expect(filtered).toHaveLength(2);

      // Taking when backpack has 4 distinct items fails without mutation
      const blocked = takeItemFromCampChest(
        ['bread', 'sword', 'shield', 'key'],
        s1.nextCampItems,
        'river_crossing',
        'apple',
        false
      );
      expect(blocked.ok).toBe(false);
      expect(blocked.nextCampItems).toHaveLength(2);

      // Taking when backpack has space succeeds
      const taken = takeItemFromCampChest(['bread'], s1.nextCampItems, 'river_crossing', 'apple', true);
      expect(taken.ok).toBe(true);
      expect(taken.nextInventory).toEqual(['bread', 'apple', 'apple']);
      expect(taken.nextCampItems).toHaveLength(0);
    });

    it('checks hero camp proximity consistently across coordinate modes', () => {
      expect(isHeroAtCamp(LEVEL_REGISTRY.underwater, { x: 80, y: 18 }, { x: 50, y: 14 }, 4.2)).toBe(true);
      expect(isHeroAtCamp(LEVEL_REGISTRY.underwater, { x: 50, y: 35 }, { x: 50, y: 14 }, 4.2)).toBe(false);
      expect(isHeroAtCamp(LEVEL_REGISTRY.underground, { x: 50, y: 2 }, { x: 50, y: 2 }, 2.5)).toBe(true);
      expect(isHeroAtCamp(LEVEL_REGISTRY.underground, { x: 50, y: 12 }, { x: 50, y: 2 }, 2.5)).toBe(false);
      expect(isHeroAtCamp(LEVEL_REGISTRY.shipwreck, { x: 20, y: 80 }, { x: 17, y: 81 }, 1)).toBe(true);
    });
  });

  describe('Cross-level UI integration', () => {
    it('supports tent chest store, take, bag-full check, drag-drop, and floor-drop isolation across levels', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const river = LEVEL_REGISTRY.river_crossing;
      const riverPuzzle = generateLevelPuzzle(river, 4, 0, 'river-chest-seed');
      const savedRiver = createSavePayload({
        levelId: 'river_crossing',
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

    it('renders camp chest button on all 6 registered levels and keeps underground floor drops out of chest', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });

      for (const levelId of ['river_crossing', 'underground', 'underwater', 'deep_cave', 'shipwreck', 'ninja_garden']) {
        const level = LEVEL_REGISTRY[levelId];
        const puzzle = generateLevelPuzzle(level, 3, 0, `chest-smoke-${levelId}`);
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

        await act(async () => {
          fireEvent.click(btn);
        });
        expect(screen.getByTestId('camp-chest-modal')).toBeDefined();

        cleanup();
      }
    });

    it('walks hero back to camp before opening chest when afar and closes modal on Undo back to field', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const river = LEVEL_REGISTRY.river_crossing;
      const puzzle = generateLevelPuzzle(river, 4, 0, 'river-walk-chest');
      const saved = createSavePayload({
        levelId: 'river_crossing',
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
