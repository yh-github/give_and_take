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

  it('uses two-plane raycast shadows, zero-word HUD, zoom-bow-accept cutscene, and progressive cairn', async () => {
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

    // Zero handheld lantern and zero verbose word labels
    const hud = screen.getByTestId('ninja-garden-hud');
    expect(hud).toBeTruthy();
    expect(hud.textContent).not.toContain('Lantern');
    expect(hud.textContent).not.toContain('Night Vision');
    expect(hud.textContent).not.toContain('Adapting');
    expect(hud.textContent).not.toContain('Gong');
    expect(container.textContent).not.toContain('Tea Pavilion');
    expect(screen.queryByTestId('ninja-lantern-toggle')).toBeNull();
    expect(screen.queryByTestId('hero-held-lantern')).toBeNull();

    // Both ground-plane cast shadows (z=12) and atmospheric raycast veil (z=185) render
    const groundShadows = screen.getByTestId('ninja-ground-shadows-layer');
    expect(groundShadows.querySelector('mask#ng-ground-shadow-mask')).toBeTruthy();
    const shadowLayer = screen.getByTestId('ninja-raycast-shadow-layer');
    expect(shadowLayer.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 100 250');
    expect(shadowLayer.querySelector('mask#ng-shadow-mask')).toBeTruthy();

    // Progressive Zen Cairn starts empty (0/3 stones)
    expect(screen.getByTestId('zen-cairn-progressive').getAttribute('data-cairn-stones')).toBe('0');
    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('0/3');

    // Extinguish lit Tōrōs so all cover ninjas peek and eyes visibly adapt (`data-adapt-level` increases)
    expect(shadowLayer.getAttribute('data-adapt-level')).toBe('0.00');
    for (const tid of ['toro_pavilion', 'toro_gallery_mid', 'toro_summit_west']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') === 'true') {
        await act(async () => {
          fireEvent.click(btn);
          vi.advanceTimersByTime(50);
        });
      }
    }
    expect(screen.getByTestId('garden-brazier-toro_pavilion').getAttribute('data-lit')).toBe('false');
    expect(Number(shadowLayer.getAttribute('data-adapt-level'))).toBeGreaterThan(0);

    // Animated wind-swaying plants & reeds render for natural misdirection
    expect(container.querySelectorAll('[data-testid^="wind-foliage-"]').length).toBeGreaterThanOrEqual(8);

    // Clicking a critter starts a startled natural multi-hop / swoop rather than instant teleport
    const critterEl = screen.getByTestId('garden-critter-critter_1');
    await act(async () => {
      fireEvent.click(critterEl);
      vi.advanceTimersByTime(120);
    });
    expect(screen.getByTestId('garden-critter-critter_1').getAttribute('data-critter-moving')).toBe('true');

    // Any ninja currently hidden or ducked is NOT clickable (hiding places are passive background)
    for (const id of ['ninja_1', 'ninja_2', 'ninja_3']) {
      const btn = screen.queryByTestId(`hidden-ninja-${id}`);
      if (btn) {
        const st = btn.getAttribute('data-peek-state');
        if (st === 'hidden' || st === 'ducked') {
          expect(btn.disabled).toBe(true);
          expect(btn.className).toContain('pointer-events-none');
        }
      }
    }

    // Catch all 3 ninjas using the cutscene: click peek -> camera zooms & ninja bows -> click offer to accept -> walk off
    for (const [idx, id] of ['ninja_1', 'ninja_2', 'ninja_3'].entries()) {
      let caught = false;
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
          // First click catches ninja & starts zoomed cutscene
          await act(async () => {
            fireEvent.click(btn);
            vi.advanceTimersByTime(100);
          });
          expect(screen.getByTestId('zoom-transform').getAttribute('data-cinematic-zoom')).toBe('1.65');
          expect(screen.getByTestId(`ninja-surrender-${id}`).getAttribute('data-surrender-stage')).toBe('stepping_out');

          // Advances into bowing_offer waiting for player click
          await act(async () => {
            vi.advanceTimersByTime(450);
          });
          expect(screen.getByTestId(`ninja-surrender-${id}`).getAttribute('data-surrender-stage')).toBe('bowing_offer');

          // Second click accepts the offered Balancing Stone -> zooms back out & ninja walks off
          await act(async () => {
            fireEvent.click(screen.getByTestId(`ninja-offer-accept-${id}`));
            vi.advanceTimersByTime(150);
          });
          expect(screen.getByTestId('zoom-transform').getAttribute('data-cinematic-zoom')).toBeNull();
          expect(screen.getByTestId(`revealed-ninja-${id}`)).toBeTruthy();
          expect(screen.queryByTestId('ninja-scatter-banner')).toBeNull();
          expect(container.querySelector('[data-testid^="scatter-arc-"]')).toBeNull();

          await act(async () => {
            vi.advanceTimersByTime(950);
          });
          expect(screen.getByTestId('ninja-progress-badge').textContent).toContain(`${idx + 1}/3`);
          caught = true;
        }
      }
      expect(caught).toBe(true);
    }

    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('3/3');
    expect(screen.getByTestId('inventory-backpack-dock').textContent).toContain('🪨');

    // Place Balancing Stones onto Zen Balance Cairn one by one -> progresses 0 -> 1 -> 2 -> complete
    const cairnEl = screen.getByTestId('entity-zen_cairn');
    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(1800);
    });
    expect(screen.getByTestId('zen-cairn-progressive').getAttribute('data-cairn-stones')).toBe('1');

    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(1800);
    });
    expect(screen.getByTestId('zen-cairn-progressive').getAttribute('data-cairn-stones')).toBe('2');

    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(1800);
    });
    expect(screen.getByTestId('zen-cairn-complete')).toBeTruthy();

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

    const entity = container.querySelector('[data-testid^="entity-"]');
    if (entity) {
      await act(async () => {
        fireEvent.click(entity);
        vi.advanceTimersByTime(500);
      });
    }

    expect(container.querySelector('line[stroke="#4a2211"]')).toBeNull();
  });
});
