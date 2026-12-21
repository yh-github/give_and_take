// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import GameInstance from '../src/components/GameInstance.tsx';
import WaterfallRapidsMiniGame from '../src/levels/waterfall_cove/WaterfallRapidsMiniGame.tsx';
import { SpriteIcon } from '../src/components/sprites/SpriteIcon.tsx';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import STRINGS from '../src/strings.ts';
import { generateLevelPuzzle } from '../src/logic/generator.ts';
import { createSavePayload } from '../src/logic/saveState.js';

describe('Waterfall Rapids & Plunge Cove Suite', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('plays top-to-bottom Act 1 Waterfall Rapids, steers through safe chutes, collects flotsam, and plunges into Cove', async () => {
    const onComplete = vi.fn();
    render(<WaterfallRapidsMiniGame dict={STRINGS.en} onComplete={onComplete} />);

    expect(screen.getByTestId('waterfall-rapids-minigame')).toBeDefined();
    expect(screen.queryByText(/Steer with/i)).toBeNull();
    expect(screen.queryByText(/Clean Run/i)).toBeNull();
    // Always keeps Axe in bag
    expect(screen.getByTestId('rapids-bag-bar').textContent).toContain('🪓');

    const getHeroRaftY = () => {
      const tf = screen.getByTestId('rapids-hero-raft').getAttribute('transform') || '';
      const m = tf.match(/translate\([^,]+,\s*([0-9.]+)\)/);
      return m ? Number(m[1]) : NaN;
    };
    const startY = getHeroRaftY();

    // Grab driftwood in lane 0 at yAtStart=20 (~1700ms)
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-steer-left'));
    });
    await act(async () => {
      vi.advanceTimersByTime(1900);
    });
    const midY = getHeroRaftY();
    expect(midY).toBeGreaterThan(startY);

    // Steer right twice to lane 2 for drop_1 safe chute (yAtStart=38, ~3230ms) and rope (yAtStart=60, ~5100ms)
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-steer-right'));
      fireEvent.click(screen.getByTestId('rapids-steer-right'));
    });
    await act(async () => {
      vi.advanceTimersByTime(3400);
    });
    const lateY = getHeroRaftY();
    expect(lateY).toBeGreaterThan(midY);

    // Steer left twice to lane 0 for drop_2 safe chute (yAtStart=74, ~6290ms)
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-steer-left'));
      fireEvent.click(screen.getByTestId('rapids-steer-left'));
    });
    await act(async () => {
      vi.advanceTimersByTime(4600);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.bumpCount).toBe(0);
    expect(result.caughtBonusItems).toContain('driftwood');
    expect(result.caughtBonusItems).toContain('rope');
  });

  it('crashes on missed waterfall chute, sweeps loose items while keeping Axe, and repairs on bank (3+ stars with Rope)', async () => {
    const onComplete = vi.fn();
    render(
      <WaterfallRapidsMiniGame
        dict={STRINGS.en}
        isHardMode
        initialItems={['bread']}
        onComplete={onComplete}
      />
    );

    // Stay in lane 1 -> hits drop_1 rocks at ~3230ms
    await act(async () => {
      vi.advanceTimersByTime(3500);
    });

    expect(screen.getByTestId('rapids-crash-bank')).toBeDefined();
    expect(screen.getByTestId('rapids-bag-bar').textContent).toContain('🪓');
    // Loose item ('bread') was swept into the current
    expect(screen.getByTestId('swept-item-bread')).toBeDefined();

    // Snatch swept item back before it washes off
    await act(async () => {
      fireEvent.click(screen.getByTestId('swept-item-bread'));
    });

    // Chop bank tree with kept Axe -> gets driftwood, pick berry & trade Beaver -> gets rope, then click raft to repair & resume
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-bank-tree'));
      fireEvent.click(screen.getByTestId('rapids-bank-berry'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-bank-beaver'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-hero-raft'));
    });

    expect(screen.queryByTestId('rapids-crash-bank')).toBeNull();
    // Skip remaining drop to complete
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-skip-btn'));
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].bumpCount).toBe(1);
    expect(onComplete.mock.calls[0][0].caughtBonusItems).toContain('bread');
  });

  it('renders old-fashioned brass Lantern image sprite instead of paper lantern emoji', () => {
    const { container } = render(<SpriteIcon id="lantern" emoji="🏮" />);
    const iconSpan = container.querySelector('[data-sprite-id="lantern"]');
    expect(iconSpan).toBeTruthy();
    const img = iconSpan.querySelector('img');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('./sprites/old_lantern.png');
    expect(iconSpan.textContent).not.toContain('🏮');
  });

  it('clicks waterfall to enter Zone 2 cave alcove, trades Axe to Dwarf for old-fashioned Lantern, and auto-enters cave EXIT', async () => {
    const level = LEVEL_REGISTRY.waterfall_cove;
    const puzzle = generateLevelPuzzle(level, 4, 0, 'wf-cove-ui-test');

    // Scenario A: Cave discovery path (click waterfall -> Zone 2 alcove -> Dwarf Axe->Lantern -> auto-enter hidden_cavern)
    const caveSpy = vi.fn();
    const savedCave = createSavePayload({
      levelId: 'waterfall_cove',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: ['axe'],
      pathHistory: [{ ...level.campPos, zone: 1 }]
    });

    render(
      <GameInstance
        level={level}
        targetSteps={4}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={savedCave}
        onVictory={caveSpy}
        lang="en"
        setLang={() => {}}
      />
    );

    const selectInventory = async () => {
      const slots = Array.from(document.querySelectorAll('button[class*="rounded-[2.5cqw]"]'));
      for (const btn of slots) {
        if (!btn.disabled && !btn.className.includes('bg-amber-400')) {
          await act(async () => {
            fireEvent.click(btn);
          });
        }
      }
    };

    expect(screen.getByTestId('waterfall-curtain-overlay').getAttribute('data-parted')).toBe('false');
    expect(screen.queryByTestId('waterfall-plunge-notice')).toBeNull();
    // Zone 2 Dwarf & Cave Entrance stay hidden behind the waterfall until clicked
    expect(screen.queryByTestId('entity-cave_dwarf')).toBeNull();
    expect(screen.queryByTestId('entity-hidden_cavern')).toBeNull();

    // Click the waterfall curtain directly (no item required) to enter the Small Cave Alcove Zone 2
    await act(async () => {
      fireEvent.click(screen.getByTestId('waterfall-curtain-overlay'));
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByTestId('waterfall-curtain-overlay').getAttribute('data-parted')).toBe('true');
    expect(screen.getByTestId('entity-cave_dwarf')).toBeDefined();
    expect(screen.getByTestId('hidden-cavern-exit-sign')).toBeDefined();
    expect(screen.getByTestId('hidden-cavern-exit-sign').textContent).toContain('EXIT');

    // Give Axe to the Cave Dwarf -> receives old-fashioned Lantern & hero automatically steps into hidden_cavern
    await selectInventory();
    await act(async () => {
      fireEvent.click(screen.getByTestId('entity-cave_dwarf'));
      vi.advanceTimersByTime(1400);
    });

    expect(caveSpy).toHaveBeenCalledWith('cave');

    // Scenario B: Downstream Raft exit via raft_outlet ('sea' outcome) auto-boards & sails out
    cleanup();
    const seaSpy = vi.fn();
    const savedSea = createSavePayload({
      levelId: 'waterfall_cove',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: ['driftwood', 'rope'],
      pathHistory: [{ ...level.campPos, zone: 1 }]
    });

    render(
      <GameInstance
        level={level}
        targetSteps={4}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={savedSea}
        onVictory={seaSpy}
        lang="en"
        setLang={() => {}}
      />
    );

    await selectInventory();
    await act(async () => {
      fireEvent.click(screen.getByTestId('entity-raft_outlet'));
      vi.advanceTimersByTime(1400);
    });

    expect(seaSpy).toHaveBeenCalledWith('sea');
  });
});
