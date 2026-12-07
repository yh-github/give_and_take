// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import { generateShipwreckV2Puzzle } from '../src/levels/shipwreck_v2/generator.ts';
import {
  AIR_POCKET_Y_V2,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  isInsideShipwreckV2Hull
} from '../src/levels/shipwreck_v2/geometry.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import STRINGS from '../src/strings.ts';
import { ACTION_ANIM_MS } from '../src/constants.ts';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Ship Wreck v2 Full UI & Win Flow', () => {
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
    const lanternFishEls = screen.getAllByTestId('school-fish-blowfish');
    expect(lanternFishEls.length).toBe(1);
    const f0WorldX = (parseFloat(lanternFishEls[0].style.left) / 100) * SW2_WORLD_WIDTH;
    const f0WorldY = (parseFloat(lanternFishEls[0].style.top) / 100) * SW2_WORLD_HEIGHT;
    expect(f0WorldX).toBeLessThanOrEqual(-20);
    expect(isInsideShipwreckV2Hull(f0WorldX, f0WorldY)).toBe(false);
    expect(screen.getByTestId('captains-treasure').getAttribute('data-chest-open')).toBe('false');
    expect(AIR_POCKET_Y_V2).toBe(171);

    // CaveVisibility viewBox must match isotropic world dimensions (224 x 450)
    // With 0 lanternfish held, Hero must NOT glow or emit a torch spotlight, and exterior water stays clearer than inside hull
    const darknessSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(darknessSvg.getAttribute('viewBox')).toBe(`0 0 ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT}`);
    expect(screen.queryByTestId('hero-lantern-glow')).toBeNull();
    expect(darknessSvg.querySelector('polygon[fill="url(#torchMaskGrad)"]')).toBeNull();
    expect(darknessSvg.querySelector('mask#caveMask rect[fill="#242424"]')).not.toBeNull();

    // Merman cannot enter Air Pocket -> compact icon-only banner with NO verbose text
    await act(async () => {
      fireEvent.click(screen.getByTestId('captains-treasure'));
    });
    const blockedBanner = screen.getByTestId('air-pocket-blocked-banner');
    expect(blockedBanner).toBeDefined();
    expect(blockedBanner.textContent).not.toContain(STRINGS.en.airPocketBlocked);
    expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();

    for (let step = 0; step < 40; step++) {
      await act(async () => {
        vi.advanceTimersByTime(550);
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
    for (let step = 0; step < 40; step++) {
      await act(async () => {
        vi.advanceTimersByTime(550);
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
    for (let step = 0; step < 40; step++) {
      await act(async () => {
        vi.advanceTimersByTime(550);
      });
    }
    await act(async () => {
      vi.advanceTimersByTime(ACTION_ANIM_MS + 300);
    });
    expect(screen.getByText('🤠')).toBeDefined();
    expect(screen.getByTestId('captains-treasure').getAttribute('data-chest-open')).toBe('true');
    expect(screen.getByText(STRINGS.en.questComplete)).toBeDefined();

    // Verify holding a captured Lanternfish DOES activate the Hero lantern glow & torch cone
    cleanup();
    const glowSave = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: ['blowfish'],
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
        savedState={glowSave}
        lang="en"
        setLang={() => {}}
      />
    );
    expect(screen.getByTestId('hero-lantern-glow')).not.toBeNull();
    const litDarknessSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(litDarknessSvg.querySelector('polygon[fill="url(#torchMaskGrad)"]')).not.toBeNull();

    // Verify clicking the air bar as Human sends Hero to the Bow Air Pocket (not the underwater anchor) & refills air
    cleanup();
    const lowAirHumanSave = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: [...chestEnt.requires],
      isTransformed: false,
      air: 5,
      pathHistory: [{ ...puzzle.geometry.campPos, zone: 1 }]
    });
    render(
      <GameInstance
        level={sw2}
        targetSteps={4}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={lowAirHumanSave}
        lang="en"
        setLang={() => {}}
      />
    );
    const airBtn = screen.getByTestId('air-indicator');
    expect(airBtn.getAttribute('title')).toBe('Swim to Air Pocket');
    expect(screen.getByTestId('air-count-badge').textContent).toBe('5/20');
    await act(async () => {
      fireEvent.click(airBtn);
    });
    for (let step = 0; step < 40; step++) {
      await act(async () => {
        vi.advanceTimersByTime(550);
      });
    }
    expect(screen.getByTestId('air-count-badge').textContent).toBe('20/20');
    expect(screen.getByText('🤠')).toBeDefined();
  });
});
