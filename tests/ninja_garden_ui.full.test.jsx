// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';

describe('Ninja Stone Garden V2 UI Flow', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('uses raycast shadows and clickable Tōrōs without handheld lantern, catches peeking/exposed ninjas, and builds progressive cairn', async () => {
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

    // Handheld lantern toggle and hero-held lantern are completely removed in V2
    expect(screen.getByTestId('ninja-garden-hud')).toBeTruthy();
    expect(screen.queryByTestId('ninja-lantern-toggle')).toBeNull();
    expect(screen.queryByTestId('hero-held-lantern')).toBeNull();

    // Real 2D raycast SVG layer renders across 2.5 vertical screens (100x250)
    const shadowLayer = screen.getByTestId('ninja-raycast-shadow-layer');
    const raycastSvg = shadowLayer.querySelector('svg');
    expect(raycastSvg?.getAttribute('viewBox')).toBe('0 0 100 250');
    expect(shadowLayer.querySelector('mask#ng-shadow-mask')).toBeTruthy();

    // Progressive Zen Cairn starts empty (0/3 stones)
    const cairnStart = screen.getByTestId('zen-cairn-progressive');
    expect(cairnStart.getAttribute('data-cairn-stones')).toBe('0');
    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('0/3');

    // Click fixed Tōrō lantern to toggle it OFF -> adapts eyes & clears nearby cover light
    const pavToro = screen.getByTestId('garden-brazier-toro_pavilion');
    expect(pavToro.getAttribute('data-lit')).toBe('true');
    await act(async () => {
      fireEvent.click(pavToro);
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByTestId('garden-brazier-toro_pavilion').getAttribute('data-lit')).toBe('false');

    // Turn off remaining default lit Tōrōs and step dark-adapted so every unfound ninja can peek
    for (const tid of ['toro_gallery_mid', 'toro_summit_west']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') === 'true') {
        await act(async () => {
          fireEvent.click(btn);
          vi.advanceTimersByTime(50);
        });
      }
    }

    // Catch all 3 ninjas as they enter their peek window or light-exposed state
    const capturedIds = [];
    for (const id of ['ninja_1', 'ninja_2', 'ninja_3']) {
      let caught = false;
      // Wait past any 1.8s scatter cooldown + probe intervals until this ninja peeks
      for (let step = 0; step < 30 && !caught; step++) {
        await act(async () => {
          vi.advanceTimersByTime(250);
        });
        const btn = screen.queryByTestId(`hidden-ninja-${id}`);
        if (!btn) {
          caught = Boolean(screen.queryByTestId(`revealed-ninja-${id}`));
          break;
        }
        const peekState = btn.getAttribute('data-peek-state');
        if (peekState === 'peeking' || peekState === 'exposed_light') {
          await act(async () => {
            fireEvent.click(btn);
            // Mid-surrender (1450ms surrender duration)
            vi.advanceTimersByTime(500);
          });
          expect(screen.getByTestId(`hidden-ninja-visual-${id}`).getAttribute('data-ninja-state')).toBe('revealing');

          await act(async () => {
            vi.advanceTimersByTime(1100);
          });
          if (screen.queryByTestId(`revealed-ninja-${id}`)) {
            caught = true;
            capturedIds.push(id);
            if (capturedIds.length < 3) {
              // Sleight-of-hand banner appears without destination trajectory arcs
              expect(screen.getByTestId('ninja-scatter-banner')).toBeTruthy();
              expect(container.querySelector('[data-testid^="scatter-arc-"]')).toBeNull();
            }
          }
        }
      }
      expect(caught).toBe(true);
    }

    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('3/3');
    expect(screen.getByTestId('inventory-backpack-dock').textContent).toContain('🪨');

    // Place Balancing Stones onto Zen Balance Cairn one by one -> progresses 0 -> 1 -> 2 -> complete
    const cairnEl = container.querySelector('[data-entity-id="zen_cairn"]');
    expect(cairnEl).toBeTruthy();

    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(650);
    });
    expect(screen.getByTestId('zen-cairn-progressive').getAttribute('data-cairn-stones')).toBe('1');

    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(650);
    });
    expect(screen.getByTestId('zen-cairn-progressive').getAttribute('data-cairn-stones')).toBe('2');

    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByTestId('zen-cairn-complete')).toBeTruthy();

    // Legacy dashed path tracing line must NOT render
    expect(container.querySelector('line[stroke="#4a2211"]')).toBeNull();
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
