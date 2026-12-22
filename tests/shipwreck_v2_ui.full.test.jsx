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
  isInsideShipwreckV2Hull,
  shipPctToWorld
} from '../src/levels/shipwreck_v2/geometry.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import STRINGS from '../src/strings.ts';
import { ACTION_ANIM_MS } from '../src/constants.ts';
import { useEngineParity } from './helpers/engineParity.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});
useEngineParity();

describe('Ship Wreck v2 Full UI & Win Flow', () => {
  it('renders hull PNG + procedural rooms, relaxed Lanternfish, blocks Air Pocket as Merman, then lets Human win', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const puzzle = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-ui-win');
    const witchEnt = puzzle.puzzleEntities.find((e) => e.id === 'sea_witch');
    const spiritEnt = puzzle.puzzleEntities.find((e) => e.id === 'marooned_spirit');

    const savedState = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: [...witchEnt.requires, ...spiritEnt.requires],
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
    // An ancestor CSS filter would force these endless loops onto the main thread every frame.
    const loops = document.querySelectorAll(
      '[data-testid^="entity-"] :is(.animate-bob, .animate-kelp-sway, .animate-witch-bob, .animate-witch-aura, .animate-witch-sparkle)'
    );
    expect(loops.length).toBeGreaterThan(5);
    for (const el of loops) {
      expect(el.parentElement.closest('[class*="drop-shadow"]')).toBeNull();
    }
    // The fish swims in on the clock's first beat.
    await act(async () => {
      vi.advanceTimersByTime(60);
    });
    const lanternFishEls = screen.getAllByTestId('school-fish-blowfish');
    expect(lanternFishEls.length).toBe(1);
    const lanternFishBody = screen.getByTestId('school-fish-body-blowfish');
    expect(lanternFishBody.className).not.toContain('scale-x-[-1]');
    expect(lanternFishBody.getAttribute('data-facing-right')).toBe('true');
    expect(lanternFishBody.style.transform).toBe('scaleX(-1)');
    const f0WorldX = (parseFloat(lanternFishEls[0].style.left) / 100) * SW2_WORLD_WIDTH;
    const f0WorldY = (parseFloat(lanternFishEls[0].style.top) / 100) * SW2_WORLD_HEIGHT;
    expect(f0WorldX).toBeLessThanOrEqual(-20);
    expect(isInsideShipwreckV2Hull(f0WorldX, f0WorldY)).toBe(false);
    expect(screen.getByTestId('marooned-spirit').textContent).toContain('👻');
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
      fireEvent.click(screen.getByTestId('marooned-spirit'));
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

    // Ghost emits a spectral glow inside the strongroom while guarding the chest, then fades/ascends when freed
    const ghostWrapper = screen.getByTestId('entity-marooned_spirit');
    expect(ghostWrapper.innerHTML).not.toContain('text-[15cqw]');
    expect(ghostWrapper.innerHTML).toContain('text-[9.5cqw]');
    expect(screen.getByTestId('marooned-spirit-glow')).toBeDefined();

    // Deliver items to Marooned Spirit inside dry Bow Strongroom -> Ghost leaves chest unguarded, level does NOT end yet!
    for (const itemId of Array.from(new Set(spiritEnt.requires))) {
      await act(async () => {
        fireEvent.click(findInvBtn(itemId));
      });
    }
    await act(async () => {
      fireEvent.click(screen.getByTestId('marooned-spirit'));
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
    expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();
    // Defeated ghost ascends upward with anime-ghost-ascend instead of tilting sideways like gatekeepers
    expect(screen.getByTestId('marooned-spirit').className).toContain('animate-ghost-ascend');
    expect(screen.queryByTestId('marooned-spirit-glow')).toBeNull();
    expect(screen.getByTestId('entity-marooned_spirit').innerHTML).not.toContain('rotate-12');

    const strongroomChest = screen.getByTestId('shipwreck-v2-strongroom-chest');
    expect(strongroomChest.getAttribute('data-chest-guarded')).toBe('false');

    // Click unguarded chest 3 times: 1/3 -> 2/3 -> opens with popping treasures -> ends level
    await act(async () => {
      fireEvent.click(strongroomChest);
    });
    expect(screen.getByTestId('shipwreck-v2-strongroom-chest').getAttribute('data-chest-clicks')).toBe('1');
    expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId('shipwreck-v2-strongroom-chest'));
    });
    expect(screen.getByTestId('shipwreck-v2-strongroom-chest').getAttribute('data-chest-clicks')).toBe('2');
    expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId('shipwreck-v2-strongroom-chest'));
    });
    expect(screen.getByTestId('captains-treasure').getAttribute('data-chest-open')).toBe('true');
    expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(ACTION_ANIM_MS + 700);
    });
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
    // Hero carrying a lanternfish emits an organic, borderless glow alongside wall-raycasted CaveVisibility
    const litHeroGlow = screen.getByTestId('hero-lantern-glow');
    expect(litHeroGlow.className).not.toContain('border');
    expect(litHeroGlow.className).not.toContain('rounded-full');
    const litDarknessSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(litDarknessSvg.querySelector('polygon[fill="url(#torchMaskGrad)"]')).not.toBeNull();

    // Verify clicking the air bar as Human sends Hero to the Bow Air Pocket (not the underwater anchor) & refills air
    cleanup();
    const lowAirHumanSave = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: [...spiritEnt.requires],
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

    // Clicking starting Anchor underwater MUST NOT refill air!
    await act(async () => {
      fireEvent.click(screen.getByTestId('shipwreck-anchor-camp'));
    });
    expect(screen.getByTestId('air-count-badge').textContent).toBe('5/20');

    // Clicking Air Indicator sends Hero to Bow Air Pocket & refills air to 20/20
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

    // Also verify walking directly into Air Pocket manually via map click refills low air
    cleanup();
    const walkPocketSave = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: [],
      isTransformed: false,
      air: 8,
      pathHistory: [{ x: 158, y: 182, zone: 4 }]
    });
    render(
      <GameInstance
        level={sw2}
        targetSteps={4}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={walkPocketSave}
        lang="en"
        setLang={() => {}}
      />
    );
    expect(screen.getByTestId('air-count-badge').textContent).toBe('8/20');
    await act(async () => {
      fireEvent.click(screen.getByTestId('marooned-spirit'));
    });
    for (let step = 0; step < 20; step++) {
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
    }
    expect(screen.getByTestId('air-count-badge').textContent).toBe('20/20');
  }, 20000);

  it('spooks distant lanternfish with tail-oriented poof and picks up a lanternfish during Show Solution', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const puzzle = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-ui-spook-sol');
    const savedState = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: [],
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

    // Advance 3s so the initial lanternfish swims out from left offscreen, remaining out of camp grab reach
    for (let i = 0; i < 6; i++) {
      await act(async () => {
        vi.advanceTimersByTime(500);
      });
    }
    const fishSprite = screen.getByTestId('school-fish-blowfish');
    await act(async () => {
      fireEvent.click(fishSprite);
    });
    expect(screen.getByTestId('school-fish-blowfish').getAttribute('data-spooked')).toBe('true');
    const poof = screen.getByTestId('fish-spook-poof');
    expect(poof).toBeDefined();
    expect(poof.getAttribute('data-facing-right')).toBe('false');
    expect(poof.style.transform).toBe('scaleX(1)');

    // Finish the spook-swim turn so UI is idle again before launching Show Solution
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        vi.advanceTimersByTime(300);
      });
    }

    // Open Menu and click Show Solution -> Hero picks up a lanternfish first so ship solution stays lit
    await act(async () => {
      fireEvent.click(screen.getByText('⚙️'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.en.showSolution));
    });
    for (let i = 0; i < 20; i++) {
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
    }
    const demoHeroGlow = screen.getByTestId('hero-lantern-glow');
    expect(demoHeroGlow.className).not.toContain('border');
    expect(demoHeroGlow.className).not.toContain('rounded-full');
    const demoDarknessSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(demoDarknessSvg.querySelector('polygon[fill="url(#torchMaskGrad)"]')).not.toBeNull();
  });

  it('strictly enforces the 4-slot limit using the Anchor Chest during Hard Show Solution and blocks solid-wood misclicks', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const hardPuzzle = generateShipwreckV2Puzzle(sw2, 7, 2, 'sw2-ui-hard-slots');
    expect(hardPuzzle).toBeDefined();

    // Verify clicking directly on solid wooden hull planks while inside the ship is rejected cleanly
    const insidePt = shipPctToWorld(42.0, 54.0);
    const hullSave = createSavePayload({
      levelId: 'shipwreck_v2',
      targetSteps: 7,
      numDiggers: 2,
      puzzle: hardPuzzle,
      inventory: ['blowfish'],
      isTransformed: true,
      air: 20,
      pathHistory: [{ ...insidePt, zone: 2 }]
    });

    const { container } = render(
      <GameInstance
        level={sw2}
        targetSteps={7}
        numDiggers={2}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={hullSave}
        lang="en"
        setLang={() => {}}
      />
    );

    const viewport = container.querySelector('[style*="276%"]');
    expect(viewport).not.toBeNull();
    viewport.getBoundingClientRect = () => ({ left: 0, top: 0, width: 276, height: 450, right: 276, bottom: 450 });
    const hullWoodPt = shipPctToWorld(56.0, 41.2);
    await act(async () => {
      fireEvent.click(viewport, { clientX: hullWoodPt.x, clientY: hullWoodPt.y });
    });
    // Blocked marker (🚫) should show and hero stays put inside the hull
    expect(container.textContent).toContain('🚫');

    // Now launch Show Solution on Hard and assert inventory badge NEVER exceeds 4/4 at any tick up to victory
    await act(async () => {
      fireEvent.click(screen.getByText('⚙️'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.en.showSolution));
    });

    let maxObservedUnique = 0;
    for (let i = 0; i < 120; i++) {
      await act(async () => {
        vi.advanceTimersByTime(320);
      });
      const dockBadge = screen.queryByText(/^\d+\/4$/);
      if (dockBadge) {
        const count = Number(dockBadge.textContent.split('/')[0]);
        maxObservedUnique = Math.max(maxObservedUnique, count);
        expect(count).toBeLessThanOrEqual(4);
      }
      if (screen.queryByText(STRINGS.en.questComplete)) break;
    }
    expect(maxObservedUnique).toBeLessThanOrEqual(4);
    expect(screen.getByText(STRINGS.en.questComplete)).toBeDefined();
  });
});
