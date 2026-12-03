// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';

describe('Ninja Stone Garden UI Flow', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('shows Lantern ON/OFF contrast, smooth scatter arcs, catches all 3 ninjas, and omits dashed lines', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const level = LEVEL_REGISTRY.ninja_garden;

    const { container } = render(
      <GameInstance
        level={level}
        targetSteps={3}
        numDiggers={1}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        lang="en"
        setLang={() => {}}
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(100);
    });

    expect(screen.getByTestId('ninja-garden-hud')).toBeTruthy();
    expect(screen.getByTestId('hero-held-lantern')).toBeTruthy();
    expect(screen.getByTestId('ninja-moonlight-veil').getAttribute('data-lantern-on')).toBe('true');

    // Toggle Lantern OFF -> Moonlight mode
    fireEvent.click(screen.getByTestId('ninja-lantern-toggle'));
    expect(screen.getByTestId('ninja-lantern-toggle').textContent).toContain('Moonlight');
    expect(screen.queryByTestId('hero-held-lantern')).toBeNull();
    expect(screen.getByTestId('ninja-moonlight-veil').getAttribute('data-lantern-on')).toBe('false');

    // Catch ninja_1 -> verify smooth scatter banner/arc appears, then let scatter finish (2000ms)
    await act(async () => {
      fireEvent.click(screen.getByTestId('hidden-ninja-ninja_1'));
      vi.advanceTimersByTime(550);
    });
    expect(screen.getByTestId('ninja-scatter-banner')).toBeTruthy();
    expect(screen.getByTestId('revealed-ninja-ninja_1')).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(1900);
    });
    expect(screen.queryByTestId('ninja-scatter-banner')).toBeNull();

    // Catch remaining 2 ninjas cleanly
    for (const [idx, id] of ['ninja_2', 'ninja_3'].entries()) {
      const hiddenBtn = screen.getByTestId(`hidden-ninja-${id}`);
      await act(async () => {
        fireEvent.click(hiddenBtn);
        vi.advanceTimersByTime(2400);
      });
      expect(screen.getByTestId('ninja-progress-badge').textContent).toContain(`${idx + 2}/3`);
      expect(screen.getByTestId(`revealed-ninja-${id}`)).toBeTruthy();
    }

    // Legacy dashed path tracing line must NOT render
    expect(container.querySelector('line[stroke="#4a2211"]')).toBeNull();
    expect(screen.getByTestId('inventory-backpack-dock').textContent).toContain('🪨');
  });

  it('omits legacy dashed path tracing line in river_crossing too', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const level = LEVEL_REGISTRY.river_crossing;

    const { container } = render(
      <GameInstance
        level={level}
        targetSteps={3}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        lang="en"
        setLang={() => {}}
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(100);
    });

    const entity = container.querySelector('[data-entity-id]');
    if (entity) {
      await act(async () => {
        fireEvent.click(entity);
        vi.advanceTimersByTime(500);
      });
    }

    expect(container.querySelector('line[stroke="#4a2211"]')).toBeNull();
  });
});
