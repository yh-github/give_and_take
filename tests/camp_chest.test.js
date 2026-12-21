// Camp chest rules. The chest's UI is covered by camp_chest.full.test.jsx and camp_chest_levels.full.test.jsx.
import { describe, it, expect } from 'vitest';
import LEVEL_REGISTRY from '../src/levels/logicRegistry.ts';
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

describe('Camp Chest Single Source of Truth', () => {
  describe('Pure campChest logic', () => {
    it('resolves level-appropriate chest config and respects opt-out or overrides', () => {
      expect(getCampChestConfig(LEVEL_REGISTRY.underwater).theme).toBe('raft');
      expect(getCampChestConfig(LEVEL_REGISTRY.shipwreck).theme).toBe('anchor');
      expect(getCampChestConfig(LEVEL_REGISTRY.ninja_garden).theme).toBe('pavilion');
      expect(getCampChestConfig(LEVEL_REGISTRY.home_village).theme).toBe('tent');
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

      const filtered = getCampChestItems(LEVEL_REGISTRY.home_village, [
        ...s1.nextCampItems,
        { uid: 'floor-1', id: 'key', x: 20, y: 40 }
      ]);
      expect(filtered).toHaveLength(2);

      // Taking when backpack has 4 distinct items fails without mutation
      const blocked = takeItemFromCampChest(
        ['bread', 'sword', 'shield', 'key'],
        s1.nextCampItems,
        'home_village',
        'apple',
        false
      );
      expect(blocked.ok).toBe(false);
      expect(blocked.nextCampItems).toHaveLength(2);

      // Taking when backpack has space succeeds
      const taken = takeItemFromCampChest(['bread'], s1.nextCampItems, 'home_village', 'apple', true);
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
});
