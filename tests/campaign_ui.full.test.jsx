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

  it('plays Home Island in Campaign mode, builds the raft on victory, unlocks the 3 sea routes, and steps difficulty up', async () => {
    render(<App startAtMainMenu autoResumePrompt={false} />);

    await act(async () => {
      fireEvent.click(screen.getByText('🇺🇸'));
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('main-menu-campaign-btn'));
    });

    expect(screen.getByTestId('campaign-map-screen')).toBeDefined();
    expect(screen.getByTestId('campaign-archipelago-map')).toBeDefined();
    expect(screen.getByTestId('campaign-node-home_island').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('campaign-node-river_crossing').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('campaign-node-underwater').getAttribute('data-unlocked')).toBe('false');
    expect(screen.getByTestId('campaign-node-ninja_garden').getAttribute('data-unlocked')).toBe('false');
    expect(screen.queryByTestId('campaign-raft-ready-badge')).toBeNull();

    // Select Easy on Home Island so the puzzle requires just 1 villager trade + raft dock
    await act(async () => {
      fireEvent.click(screen.getByTestId('campaign-diff-easy'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('campaign-play-node-btn'));
    });

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    // Select all currently carried items in inventory so the trader can accept its required item
    const selectAllInventoryItems = async () => {
      const slotButtons = Array.from(document.querySelectorAll('button[class*="rounded-[2.5cqw]"]'));
      for (const btn of slotButtons) {
        if (btn.textContent.trim() !== '' && !btn.className.includes('bg-amber-400')) {
          await act(async () => {
            fireEvent.click(btn);
          });
        }
      }
    };

    // Click every non-goal entity with inventory selected until we trade for driftwood, then click raft_dock
    const nonGoalIds = Array.from(document.querySelectorAll('[data-testid^="entity-"]'))
      .map((el) => el.getAttribute('data-testid'))
      .filter((id) => id && id !== 'entity-raft_dock');
    expect(nonGoalIds.length).toBeGreaterThan(0);

    for (const testId of nonGoalIds) {
      await selectAllInventoryItems();
      const entEl = document.querySelector(`[data-testid="${testId}"]`);
      if (entEl) {
        await act(async () => {
          fireEvent.click(entEl);
          vi.advanceTimersByTime(1200);
        });
      }
    }

    await selectAllInventoryItems();
    const raftDockEl = screen.getByTestId('entity-raft_dock');
    await act(async () => {
      fireEvent.click(raftDockEl);
      vi.advanceTimersByTime(1200);
    });

    // Victory celebration should announce Raft Built, World Map button, and Replay on Normal
    expect(screen.getByText(STRINGS.en.questComplete)).toBeDefined();
    expect(screen.getByText(STRINGS.en.campaignRaftJustBuilt)).toBeDefined();
    expect(screen.getByTestId('victory-primary-btn')).toBeDefined();
    expect(screen.getByTestId('victory-replay-btn').textContent).toContain(STRINGS.en.presets.normal);

    // Return to Archipelago Map -> Raft Ready & 3 sea routes unlocked
    await act(async () => {
      fireEvent.click(screen.getByTestId('victory-primary-btn'));
    });

    expect(screen.getByTestId('campaign-map-screen')).toBeDefined();
    expect(screen.getByTestId('campaign-raft-ready-badge')).toBeDefined();
    expect(screen.getByTestId('campaign-node-river_crossing').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('campaign-node-underwater').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('campaign-node-ninja_garden').getAttribute('data-unlocked')).toBe('true');

    // Home Island should now recommend Normal after clearing Easy
    await act(async () => {
      fireEvent.click(screen.getByTestId('campaign-node-home_island'));
    });
    expect(screen.getByTestId('campaign-diff-normal').getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem(CAMPAIGN_STORAGE_KEY)).toBeTruthy();
  });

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
    await act(async () => {
      fireEvent.click(screen.getByTestId('single-level-card-river_crossing'));
    });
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
