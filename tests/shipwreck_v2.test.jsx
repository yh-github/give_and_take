// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import { generateShipwreckV2Puzzle } from '../src/levels/shipwreck_v2/generator.ts';
import {
  AIR_POCKET_Y_V2,
  SHIPWRECK_V2_AIR_BOUNCE_POS,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  getShipwreckV2ObstacleSegments,
  isInShipwreckV2AirPocket,
  isInsideShipwreckV2Hull
} from '../src/levels/shipwreck_v2/geometry.ts';
import { MAGICAL_WITCH_RELIC_IDS } from '../src/levels/shipwreck_v2/data.ts';
import { findGlobalPath } from '../src/logic/pathfinding.ts';
import { isValidEntityTrade, validateEntitySpacing } from '../src/logic/rules.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import STRINGS from '../src/strings.ts';
import { ACTION_ANIM_MS, DEEP_CAVE_HERO_RADIUS } from '../src/constants.ts';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Ship Wreck v2 (Side-by-Side Upright->Tilted Galleon)', () => {
  it('generates varied procedural interior rooms with wall clearance and A* reachability across seeds', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    expect(sw2).toBeDefined();

    const pA = generateShipwreckV2Puzzle(sw2, 6, 1, 'sw2-seed-alpha');
    const pB = generateShipwreckV2Puzzle(sw2, 6, 1, 'sw2-seed-beta');
    expect(pA).toBeDefined();
    expect(pB).toBeDefined();

    // Randomized room connections vary across seeds
    expect(JSON.stringify(pA.geometry.roomConnections)).not.toEqual(
      JSON.stringify(pB.geometry.roomConnections)
    );

    const bounds = { width: SW2_WORLD_WIDTH, height: SW2_WORLD_HEIGHT };
    const navOpts = { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 25000, cornerClearance: 1.5 };

    for (const puzzle of [pA, pB]) {
      const mermanSegs = getShipwreckV2ObstacleSegments([], [1], [], 1, puzzle.geometry, true);
      const humanSegs = getShipwreckV2ObstacleSegments([], [1], [], 1, puzzle.geometry, false);
      const startPt = puzzle.geometry.campPos;

      const pointsToValidate = [
        { id: 'camp', x: startPt.x, y: startPt.y, zone: 1 },
        ...puzzle.puzzleEntities
      ];
      const spacing = validateEntitySpacing(pointsToValidate, {
        minEntityDistance: 12,
        wallPolylines: puzzle.geometry.wallPolylines,
        minWallMargin: 4.5,
        checkAllPairs: true
      });
      expect(spacing.violations).toEqual([]);

      const witch = puzzle.puzzleEntities.find((e) => e.id === 'sea_witch');
      expect(isInsideShipwreckV2Hull(witch.x, witch.y)).toBe(false);
      expect(Math.hypot(witch.x - startPt.x, witch.y - startPt.y)).toBeLessThanOrEqual(28);

      let insideCount = 0;
      const nonGoalFlooded = puzzle.puzzleEntities.filter((e) => !e.requiresHuman && e.id !== 'sea_witch');
      for (const ent of puzzle.puzzleEntities) {
        if (ent.requiresHuman) {
          expect(isInShipwreckV2AirPocket(ent.x, ent.y)).toBe(true);
          expect(findGlobalPath(startPt, ent, mermanSegs, bounds, [], 2.5, navOpts)).toEqual([]);
          expect(findGlobalPath(startPt, ent, humanSegs, bounds, [], 2.5, navOpts).length).toBeGreaterThan(0);
        } else {
          if (isInsideShipwreckV2Hull(ent.x, ent.y)) insideCount++;
          expect(isInShipwreckV2AirPocket(ent.x, ent.y)).toBe(false);
          expect(findGlobalPath(startPt, ent, mermanSegs, bounds, [], 2.5, navOpts).length).toBeGreaterThan(0);
        }
      }
      expect(insideCount / nonGoalFlooded.length).toBeGreaterThanOrEqual(0.75);
    }
  });

  it('requires visibly magical Sea Relics from flooded holds for Sea Witch and keeps Final Chest in Air Pocket', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const easy = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-scale');
    const hard = generateShipwreckV2Puzzle(sw2, 8, 3, 'sw2-scale');

    expect(easy.goalEntityId).toBe('captains_chest');
    expect(hard.goalEntityId).toBe('captains_chest');

    const easyWitch = easy.puzzleEntities.find((e) => e.id === 'sea_witch');
    const hardWitch = hard.puzzleEntities.find((e) => e.id === 'sea_witch');
    expect(easyWitch.requires.length).toBe(2);
    expect(hardWitch.requires.length).toBe(3);

    for (const req of [...easyWitch.requires, ...hardWitch.requires]) {
      expect(MAGICAL_WITCH_RELIC_IDS).toContain(req);
    }

    const witchIdx = hard.solution.findIndex((s) => s.entityId === 'sea_witch');
    const chestIdx = hard.solution.findIndex((s) => s.entityId === 'captains_chest');
    expect(witchIdx).toBeGreaterThan(-1);
    expect(chestIdx).toBeGreaterThan(witchIdx);

    for (const ent of hard.puzzleEntities) {
      expect(isValidEntityTrade(ent)).toBe(true);
    }

    // Sea Witch relics must spawn deep inside the ship, not right by the stern entrance
    const witchRelicProviders = hard.puzzleEntities.filter(
      (e) => !e.isInfinite && MAGICAL_WITCH_RELIC_IDS.includes(e.reward)
    );
    expect(witchRelicProviders.length).toBeGreaterThanOrEqual(2);
    for (const provider of witchRelicProviders) {
      expect(Math.hypot(provider.x - hard.geometry.campPos.x, provider.y - hard.geometry.campPos.y)).toBeGreaterThan(75);
    }
    expect(isInsideShipwreckV2Hull(SHIPWRECK_V2_AIR_BOUNCE_POS.x, SHIPWRECK_V2_AIR_BOUNCE_POS.y)).toBe(true);
    expect(isInShipwreckV2AirPocket(SHIPWRECK_V2_AIR_BOUNCE_POS.x, SHIPWRECK_V2_AIR_BOUNCE_POS.y)).toBe(false);
  });

  it('renders hull PNG + procedural rooms, relaxed Lanternfish, blocks Air Pocket as Merman, then lets Human win', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const puzzle = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-ui-win');
    const witchEnt = puzzle.puzzleEntities.find((e) => e.id === 'sea_witch');
    const chestEnt = puzzle.puzzleEntities.find((e) => e.id === 'captains_chest');

    const savedState = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: [...witchEnt.requires, ...chestEnt.requires],
      isTransformed: true,
      air: 20,
      pathHistory: [{ ...puzzle.geometry.campPos, zone: 1 }]
    });

    render(
      <GameInstance
        level={sw2}
        targetSteps={4}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={savedState}
        lang="en"
        setLang={() => {}}
      />
    );

    const bg = screen.getByTestId('shipwreck-v2-background');
    expect(bg).toBeDefined();
    expect(bg.querySelector('image[href="./sprites/shipwreck_v2_hull.png"]')).not.toBeNull();
    expect(screen.getByTestId('shipwreck-v2-water-overlay')).toBeDefined();
    expect(screen.getByTestId('air-pocket-meniscus')).toBeDefined();
    const lanternFishCount = screen.getAllByTestId('school-fish-blowfish').length;
    expect(lanternFishCount).toBeGreaterThan(0);
    expect(lanternFishCount).toBeLessThanOrEqual(2);
    expect(AIR_POCKET_Y_V2).toBe(171);

    // CaveVisibility viewBox must match isotropic world dimensions (310 x 370) so light holes align on Hero & Lanternfish
    const darknessSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(darknessSvg.getAttribute('viewBox')).toBe(`0 0 ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT}`);

    // Merman cannot enter Air Pocket -> compact icon-only banner with NO verbose text
    await act(async () => {
      fireEvent.click(screen.getByTestId('captains-treasure'));
    });
    const blockedBanner = screen.getByTestId('air-pocket-blocked-banner');
    expect(blockedBanner).toBeDefined();
    expect(blockedBanner.textContent).not.toContain(STRINGS.en.airPocketBlocked);
    expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();
    // Finish step-by-step swim up to the bow hatch inside the hull
    for (let step = 0; step < 30; step++) {
      await act(async () => {
        vi.advanceTimersByTime(450);
      });
    }

    const findInvBtn = (itemId) => {
      const spriteBtn = Array.from(document.querySelectorAll(`[data-sprite-id="${itemId}"]`))
        .map((el) => el.closest('button'))
        .find(Boolean);
      if (spriteBtn) return spriteBtn;
      const emoji = sw2.items.find((i) => i.id === itemId).emoji;
      return screen.queryAllByText(emoji).map((el) => el.closest('button')).find(Boolean);
    };

    // Deliver Magical Sea Relics to Sea Witch -> turns Hero Human
    for (const itemId of Array.from(new Set(witchEnt.requires))) {
      await act(async () => {
        fireEvent.click(findInvBtn(itemId));
      });
    }
    await act(async () => {
      fireEvent.click(screen.getByTestId('sea-witch-grotto'));
    });
    for (let step = 0; step < 30; step++) {
      await act(async () => {
        vi.advanceTimersByTime(450);
      });
    }
    await act(async () => {
      vi.advanceTimersByTime(ACTION_ANIM_MS + 600);
    });

    expect(screen.getByTestId('air-indicator')).toBeDefined();
    expect(screen.getByTestId('air-count-badge').textContent).toBe('20/20');
    expect(screen.getByText('🤿')).toBeDefined();

    // Unlock Captain's Treasure inside dry Bow Air Pocket
    for (const itemId of Array.from(new Set(chestEnt.requires))) {
      await act(async () => {
        fireEvent.click(findInvBtn(itemId));
      });
    }
    await act(async () => {
      fireEvent.click(screen.getByTestId('captains-treasure'));
    });
    for (let step = 0; step < 30; step++) {
      await act(async () => {
        vi.advanceTimersByTime(450);
      });
    }
    await act(async () => {
      vi.advanceTimersByTime(ACTION_ANIM_MS + 300);
    });
    expect(screen.getByText('🤠')).toBeDefined();
    expect(screen.getByText(STRINGS.en.questComplete)).toBeDefined();
  });
});
