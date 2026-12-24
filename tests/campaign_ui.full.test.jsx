// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import App from '../index.tsx';
import STRINGS from '../src/strings.ts';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { AUTOSAVE_STORAGE_KEY, createSavePayload, exportStateToString } from '../src/logic/saveState.ts';
import { CAMPAIGN_STORAGE_KEY } from '../src/logic/campaign.ts';
import { chooseLevel, shownLevels } from './helpers/levelMenu.js';

describe('Campaign & Main Menu UI Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('boots to Main Menu with Campaign and Single Level modes, language toggle, and Continue Saved Run card', async () => {
    const puzzle = generateLevelPuzzle(LEVEL_REGISTRY.underground, 5, 0, 'resume-menu-seed');
    const save = createSavePayload({
      levelId: 'underground',
      targetSteps: 5,
      numDiggers: 0,
      puzzle,
      inventory: ['relic'],
      pathHistory: [{ x: 50, y: 2, zone: 1 }],
      gameMode: 'single'
    });
    localStorage.setItem(AUTOSAVE_STORAGE_KEY, exportStateToString(save));

    render(<App startAtMainMenu autoResumePrompt />);

    expect(screen.getByTestId('main-menu-screen')).toBeDefined();
    expect(screen.getByTestId('main-menu-campaign-btn')).toBeDefined();
    expect(screen.getByTestId('main-menu-single-btn')).toBeDefined();
    expect(screen.getByTestId('main-menu-resume-card')).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByText('🇺🇸'));
    });
    expect(screen.getByTestId('main-menu-campaign-btn').textContent).toContain(STRINGS.en.campaignMode);
    expect(screen.getByTestId('main-menu-single-btn').textContent).toContain(STRINGS.en.singleMode);

    await act(async () => {
      fireEvent.click(screen.getByTestId('main-menu-discard-btn'));
    });
    expect(screen.queryByTestId('main-menu-resume-card')).toBeNull();
    expect(localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();
  });

  it('plays River Crossing in Campaign mode, builds the raft on victory, unlocks Cave/Sea/Mist routes, and steps difficulty up', async () => {
    render(<App startAtMainMenu autoResumePrompt={false} />);

    await act(async () => {
      fireEvent.click(screen.getByText('🇺🇸'));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('main-menu-campaign-btn'));
    });

    expect(screen.getByTestId('campaign-map-screen')).toBeDefined();
    expect(screen.getByTestId('campaign-archipelago-map')).toBeDefined();
    expect(screen.getByTestId('campaign-node-home_village').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('campaign-node-waterfall_cove').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('campaign-node-underground').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('campaign-node-underwater').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('campaign-node-ninja_garden').getAttribute('data-unlocked')).toBe('false');
    expect(screen.queryByTestId('campaign-raft-ready-badge')).toBeNull();

    // Select Easy on River Crossing so the puzzle is short (forage -> Troll -> North trader -> Timber Pine -> Raft)
    await act(async () => {
      fireEvent.click(screen.getByTestId('campaign-diff-easy'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('campaign-play-node-btn'));
    });

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    // Select all currently carried items in inventory so any trader can accept its required item
    const selectAllInventoryItems = async () => {
      const slotButtons = Array.from(document.querySelectorAll('button[class*="rounded-[2.5cqw]"]'));
      for (const btn of slotButtons) {
        if (!btn.disabled && !btn.className.includes('bg-amber-400')) {
          await act(async () => {
            fireEvent.click(btn);
          });
        }
      }
    };

    const clickEntity = async (testId) => {
      await selectAllInventoryItems();
      const entEl = document.querySelector(`[data-testid="${testId}"]`);
      if (entEl) {
        await act(async () => {
          fireEvent.click(entEl);
          vi.advanceTimersByTime(3200);
        });
      }
    };

    // Pass 1: South Bank forage + Troll gatekeeper
    const entityIds = Array.from(document.querySelectorAll('[data-testid^="entity-"]'))
      .map((el) => el.getAttribute('data-testid'))
      .filter((id) => id && id !== 'entity-raft_dock' && !id.startsWith('entity-timber_tree') && id !== 'entity-troll');

    for (const testId of entityIds.filter(id => id.startsWith('entity-forage_'))) {
      await clickEntity(testId);
    }
    // Orchard Apple Tree stays repeatable on every click (gives a second apple cleanly)
    expect(document.querySelector('[data-testid="orchard-apple-tree"]')?.getAttribute('data-picked')).toBe('false');
    await clickEntity('entity-forage_apple');
    expect(document.querySelector('[data-testid="orchard-apple-tree"]')?.getAttribute('data-picked')).toBe('false');
    expect(document.querySelector('[data-testid="entity-forage_apple"]')).toBeTruthy();
    expect(document.querySelector('[data-testid^="entity-weaver"]')).toBeNull();
    expect(document.querySelector('[data-testid^="entity-merchant"]')).toBeNull();
    const riverFishEl = document.querySelector('.animate-fish-swim');
    if (riverFishEl) {
      await act(async () => {
        fireEvent.click(riverFishEl);
        vi.advanceTimersByTime(1500);
      });
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const testId of entityIds.filter(id => !id.startsWith('entity-forage_'))) {
        await clickEntity(testId);
      }
    }
    expect(document.querySelector('[data-testid="troll-toll-barrier"]')).toBeTruthy();
    await clickEntity('entity-troll');
    expect(document.querySelector('[data-testid="troll-toll-barrier"]')).toBeNull();

    expect(document.querySelector('[data-testid="orchard-apple-tree"]')).toBeTruthy();

    // Pass 2: North Bank forage (mushrooms) + traders + 4 Timber Pines from forest (reusable Axe!) -> Raft Dock
    for (const testId of entityIds.filter(id => id.startsWith('entity-forage_'))) {
      await clickEntity(testId);
    }
    // Orchard Apple Tree stays repeatable on every click (gives a second apple cleanly)
    expect(document.querySelector('[data-testid="orchard-apple-tree"]')?.getAttribute('data-picked')).toBe('false');
    await clickEntity('entity-forage_apple');
    expect(document.querySelector('[data-testid="orchard-apple-tree"]')?.getAttribute('data-picked')).toBe('false');
    expect(document.querySelector('[data-testid="entity-forage_apple"]')).toBeTruthy();
    expect(document.querySelector('[data-testid^="entity-weaver"]')).toBeNull();
    expect(document.querySelector('[data-testid^="entity-merchant"]')).toBeNull();
    for (let pass = 0; pass < 2; pass++) {
      for (const testId of entityIds.filter(id => !id.startsWith('entity-forage_'))) {
        await clickEntity(testId);
      }
    }
    const treeIds = Array.from(document.querySelectorAll('[data-testid^="entity-timber_tree"]'))
      .map((el) => el.getAttribute('data-testid'))
      .filter(Boolean);
    expect(treeIds.length).toBeGreaterThanOrEqual(8);

    for (const treeId of treeIds.slice(0, 4)) {
      await clickEntity(treeId);
    }
    expect(document.querySelectorAll('[data-testid="chopped-timber-log"]')).toHaveLength(4);
    expect(document.body.textContent).toContain('🪓');
    expect(document.querySelector('[data-sprite-id="rope"]')).toBeTruthy();

    // Complete Raft Dock -> triggers raft build animation -> hero boards & sails away -> Victory (no stars in Campaign mode)
    await selectAllInventoryItems();
    const raftEl = document.querySelector('[data-testid="entity-raft_dock"]');
    expect(raftEl).toBeTruthy();
    await act(async () => {
      fireEvent.click(raftEl);
      vi.advanceTimersByTime(800);
    });
    expect(document.querySelector('[data-testid="river-raft-dock"]')?.getAttribute('data-raft-stage')).toBe('building');
    expect(document.querySelector('[data-testid="sailing-raft-vessel"]')).toBeNull();

    // Hero boards stationary built raft before sailing begins
    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    expect(document.querySelector('[data-testid="river-raft-dock"]')?.getAttribute('data-raft-stage')).toBe('boarding');
    expect(document.querySelector('[data-testid="sailing-raft-vessel"]')).toBeNull();

    // Once sailing starts, Hero and SailingRaft share the exact same coordinates
    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    const sailingWrapper = document.querySelector('[data-testid="sailing-raft-wrapper"]');
    const heroSprite = document.querySelector('[data-testid="hero-sprite"]');
    expect(sailingWrapper).toBeTruthy();
    expect(heroSprite).toBeTruthy();
    expect(sailingWrapper.style.left).toBe(heroSprite.style.left);
    expect(sailingWrapper.style.top).toBe(heroSprite.style.top);

    await act(async () => {
      vi.advanceTimersByTime(2200);
    });

    // Victory celebration should show Sail Away title (no spinning stars), Raft Built, World Map button, and Replay on Normal
    expect(screen.getByText(STRINGS.en.sailAwayTitle)).toBeDefined();
    expect(document.querySelectorAll('.animate-star-burst-infinite')).toHaveLength(0);
    expect(screen.getByText(STRINGS.en.campaignRaftJustBuilt)).toBeDefined();
    expect(screen.getByTestId('victory-primary-btn')).toBeDefined();
    expect(screen.getByTestId('victory-replay-btn').textContent).toContain(STRINGS.en.presets.normal);

    // Return to Archipelago Map -> Raft Ready & Waterfall Rapids unlocked
    await act(async () => {
      fireEvent.click(screen.getByTestId('victory-primary-btn'));
    });

    expect(screen.getByTestId('campaign-map-screen')).toBeDefined();
    expect(screen.getByTestId('campaign-raft-ready-badge')).toBeDefined();
    expect(screen.getByTestId('campaign-node-waterfall_cove').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('campaign-node-underground').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('campaign-node-underwater').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('campaign-node-ninja_garden').getAttribute('data-unlocked')).toBe('false');

    // River Crossing should now recommend Normal after clearing Easy
    await act(async () => {
      fireEvent.click(screen.getByTestId('campaign-node-home_village'));
    });
    expect(screen.getByTestId('campaign-diff-normal').getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem(CAMPAIGN_STORAGE_KEY)).toBeTruthy();
  }, 20000);

  it('lowers campaign difficulty by one tier when restarting from the in-game menu', async () => {
    render(<App startAtMainMenu autoResumePrompt={false} />);

    await act(async () => {
      fireEvent.click(screen.getByText('🇺🇸'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('main-menu-campaign-btn'));
    });
    // Start Home Island at default Normal difficulty
    await act(async () => {
      fireEvent.click(screen.getByTestId('campaign-play-node-btn'));
    });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    const gearBtn = screen.getByText('⚙️');
    await act(async () => {
      fireEvent.click(gearBtn);
    });

    // Restart button shows -> Easy hint badge in Campaign mode
    expect(screen.getByTestId('restart-lower-difficulty-badge').textContent).toContain(
      STRINGS.en.presets.easy
    );
    expect(screen.getByTestId('menu-return-to-map-btn')).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.en.restart));
      vi.advanceTimersByTime(500);
    });

    // Banner confirms difficulty lowered to Easy
    expect(screen.getByTestId('campaign-difficulty-banner').textContent).toContain(
      STRINGS.en.presets.easy
    );
  });

  it('supports Single Level launcher for playtesting and returning to Main Menu', async () => {
    render(<App startAtMainMenu autoResumePrompt={false} />);

    await act(async () => {
      fireEvent.click(screen.getByText('🇺🇸'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('main-menu-single-btn'));
    });

    expect(screen.getByTestId('single-level-menu')).toBeDefined();
    await chooseLevel('home_village');
    await act(async () => {
      fireEvent.click(screen.getByTestId('single-level-play-btn'));
      vi.advanceTimersByTime(500);
    });

    const gearBtn = screen.getByText('⚙️');
    await act(async () => {
      fireEvent.click(gearBtn);
    });

    // Single Level mode keeps Generate New Map and adds Main Menu button
    expect(screen.getByText(STRINGS.en.generateMap)).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByTestId('menu-return-to-title-btn'));
    });

    expect(screen.getByTestId('main-menu-screen')).toBeDefined();
  });

  it('has one level menu: over a running game it offers exactly what the title screen does', async () => {
    const press = async (el) => { await act(async () => { fireEvent.click(el); vi.advanceTimersByTime(500); }); };
    const offered = async () => {
      const current = shownLevels();
      await press(screen.getByTestId('single-level-legacy-toggle'));
      const legacy = shownLevels();
      await press(screen.getByTestId('single-level-legacy-toggle'));
      return { current, legacy };
    };
    render(<App startAtMainMenu autoResumePrompt={false} />);
    await press(screen.getByTestId('main-menu-single-btn'));
    const atTitle = await offered();
    const isLegacy = (id) => Boolean(LEVEL_REGISTRY[id].isLegacy);
    expect(atTitle.current).toEqual(Object.keys(LEVEL_REGISTRY).filter((id) => !isLegacy(id)));
    expect(atTitle.legacy).toEqual(Object.keys(LEVEL_REGISTRY).filter(isLegacy));
    expect(atTitle.current).toContain('home_island');

    await chooseLevel('underground');
    await press(screen.getByTestId('single-level-play-btn'));
    await press(screen.getByText('⚙️'));
    await press(screen.getByText(STRINGS.he.generateMap));
    expect(await offered()).toEqual(atTitle);
  });

  it('launches a fresh Ship Wreck v2 game from Single Level without hook-order errors', async () => {
    render(<App startAtMainMenu autoResumePrompt={false} />);

    await act(async () => {
      fireEvent.click(screen.getByText('🇺🇸'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('main-menu-single-btn'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('single-level-card-shipwreck_v2'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('single-level-play-btn'));
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByText('⚙️')).toBeDefined();
  });
});
