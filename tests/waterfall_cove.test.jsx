// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import GameInstance from '../src/components/GameInstance.tsx';
import WaterfallRapidsMiniGame from '../src/levels/waterfall_cove/WaterfallRapidsMiniGame.tsx';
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

  it('plays Act 1 Waterfall Rapids, steers to collect driftwood & rope flotsam, and plunges into Cove', async () => {
    const onComplete = vi.fn();
    render(<WaterfallRapidsMiniGame dict={STRINGS.en} onComplete={onComplete} />);

    expect(screen.getByTestId('waterfall-rapids-minigame')).toBeDefined();
    // Wordless UI: no instructional paragraph or "Clean Run" text
    expect(screen.queryByText(/Steer with/i)).toBeNull();
    expect(screen.queryByText(/Clean Run/i)).toBeNull();

    const getHeroRaftY = () => {
      const tf = screen.getByTestId('rapids-hero-raft').getAttribute('transform') || '';
      const m = tf.match(/translate\([^,]+,\s*([0-9.]+)\)/);
      return m ? Number(m[1]) : NaN;
    };
    const startY = getHeroRaftY();

    // Object 2 (driftwood) is lane 0 at yAtStart=38% (~3230ms); steer left early to lane 0
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-steer-left'));
    });
    await act(async () => {
      vi.advanceTimersByTime(3800);
    });
    const midY = getHeroRaftY();
    expect(midY).toBeGreaterThan(startY);

    // Object 5 (rope) is lane 2 at yAtStart=76% (~6460ms); steer right twice from lane 0 -> lane 2
    await act(async () => {
      fireEvent.click(screen.getByTestId('rapids-steer-right'));
      fireEvent.click(screen.getByTestId('rapids-steer-right'));
    });
    await act(async () => {
      vi.advanceTimersByTime(3600);
    });
    const lateY = getHeroRaftY();
    expect(lateY).toBeGreaterThan(midY);

    // Finish rapids -> enter plunge splash -> complete callback fires
    await act(async () => {
      vi.advanceTimersByTime(2600);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.caughtBonusItems).toContain('driftwood');
    expect(result.caughtBonusItems).toContain('rope');
  });

  it('unlocks Zone 2 behind the translucent waterfall curtain and wins via hidden_cavern or raft_outlet', async () => {
    const level = LEVEL_REGISTRY.waterfall_cove;
    const puzzle = generateLevelPuzzle(level, 4, 0, 'wf-cove-ui-test');

    // Scenario A: Cave discovery path (unlocked waterfall_ledge -> hidden_cavern behind curtain)
    const caveSpy = vi.fn();
    const savedCave = createSavePayload({
      levelId: 'waterfall_cove',
      targetSteps: 4,
      numDiggers: 0,
      puzzle,
      inventory: ['lantern'],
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

    await selectInventory();
    await act(async () => {
      fireEvent.click(screen.getByTestId('entity-waterfall_ledge'));
      vi.advanceTimersByTime(600);
    });

    // Curtain parts & Zone 2 opens behind the falls while reusable lantern stays in bag
    expect(screen.getByTestId('waterfall-curtain-overlay').getAttribute('data-parted')).toBe('true');

    await selectInventory();
    await act(async () => {
      fireEvent.click(screen.getByTestId('entity-hidden_cavern'));
      vi.advanceTimersByTime(900);
    });

    expect(caveSpy).toHaveBeenCalledWith('cave');

    // Scenario B: Downstream Raft exit via raft_outlet ('sea' outcome)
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
      vi.advanceTimersByTime(1200);
    });

    expect(seaSpy).toHaveBeenCalledWith('sea');
  });
});
