// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';

describe('Ninja Stone Garden V3 UI Flow', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('plays V3 end-to-end: darkness click-gating, 3-step adaptation, truthful bow preview, bell ripple, sanctuaries, and cairn', async () => {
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

    // HUD & Plane 1 ground shadow viewBox alignment (`0 0 100 214`)
    const hud = screen.getByTestId('ninja-garden-hud');
    expect(hud).toBeTruthy();
    expect(hud.textContent).not.toContain('Lantern');
    expect(hud.textContent).not.toContain('Gong');
    expect(hud.textContent).toContain('🗿');
    expect(screen.queryByTestId('ninja-sweep-button')).toBeNull();
    expect(screen.getByTestId('ninja-garden-painted-backdrop')).toBeTruthy();
    expect(screen.getByTestId('ninja-rain-layer')).toBeTruthy();
    expect(container.querySelector('#ng-nocturnal-noise')).toBeTruthy();
    expect(screen.getByTestId('ninja-phosphene-layer')).toBeTruthy();
    expect(screen.getByTestId('garden-buffalo-buffalo_1')).toBeTruthy();

    const groundShadowSvg = screen.getByTestId('ninja-ground-shadows-layer').querySelector('svg');
    expect(groundShadowSvg?.getAttribute('viewBox')).toBe('0 0 100 214');

    // All garden props & boulders sit strictly below the darkness veil (`zIndex < 185`)
    for (const propEl of Array.from(container.querySelectorAll('[data-testid^="garden-prop-"], [data-testid^="low-cover-"]'))) {
      expect(Number(propEl.style.zIndex)).toBeLessThan(185);
    }

    // Moon-Gate EXIT badge clearly labels Exit and has zero dotted ellipses
    expect(screen.getByTestId('moon-gate-exit-badge').textContent).toContain('Exit');
    expect(screen.getByTestId('zen-cairn-progressive').querySelectorAll('ellipse[stroke-dasharray]').length).toBe(0);

    // Clicking a critter commits & moves the hero up to it
    const heroToken = screen.getByTestId('hero-bob-wrapper').parentElement;
    expect(heroToken).toBeTruthy();
    const heroBeforeLeft = heroToken.style.left;
    const heroBeforeTop = heroToken.style.top;
    const firstCritter = container.querySelector('[data-testid^="garden-critter-"]');
    expect(firstCritter).toBeTruthy();
    await act(async () => {
      fireEvent.click(firstCritter);
      vi.advanceTimersByTime(100);
    });
    expect(
      heroToken.style.left !== heroBeforeLeft || heroToken.style.top !== heroBeforeTop
    ).toBe(true);
    expect(firstCritter.getAttribute('data-critter-moving')).toBe('true');
    const frameAttr = firstCritter.querySelector('[data-critter-frame]')?.getAttribute('data-critter-frame');
    expect(frameAttr).toMatch(/^(owl_flap_|owl_glide|frog_leap|frog_land)/);

    // Lit Tōrō casts an infinite-range reflection onto shiny pickups, and Zone 1 Tōrōs direct-light Zone 1 pickups
    const allPickupEls = Array.from(container.querySelectorAll('[data-testid^="entity-pickup_"]'));
    expect(allPickupEls.length).toBeGreaterThanOrEqual(3);
    const shinyPickupWrap = allPickupEls.find(
      el => el.querySelector('[data-testid="garden-floor-pickup"]')?.getAttribute('data-shiny') === 'true'
    );
    const mattePickupWrap = allPickupEls.find(
      el => el.querySelector('[data-testid="garden-floor-pickup"]')?.getAttribute('data-shiny') === 'false'
    );
    expect(shinyPickupWrap).toBeTruthy();
    expect(mattePickupWrap).toBeTruthy();
    const shinyInner = shinyPickupWrap.querySelector('[data-testid="garden-floor-pickup"]');
    expect(shinyInner?.getAttribute('data-shiny-sparkle')).toBe('true');
    expect(shinyInner?.getAttribute('data-reflection-tint')).toBe('amber');

    const eastGateToro = screen.getByTestId('garden-brazier-toro_gate_east');
    if (eastGateToro.getAttribute('data-lit') !== 'true') {
      await act(async () => {
        fireEvent.click(eastGateToro);
        vi.advanceTimersByTime(50);
      });
    }
    const z1Matte = allPickupEls.find(
      el =>
        el.querySelector('[data-testid="garden-floor-pickup"]')?.getAttribute('data-shiny') === 'false' &&
        parseFloat(el.style.top) > 65
    );
    if (z1Matte) {
      expect(z1Matte.querySelector('[data-testid="garden-floor-pickup"]')?.getAttribute('data-direct-lit')).toBe('true');
      expect(Number(z1Matte.style.zIndex)).toBeGreaterThan(185);
    }

    // Lighting Tōrōs flushes ninjas caught in the beam with a smoke-bomb flee (`light-flee-smoke-*`),
    // and keeps water buffalo eyes completely dark (`0.00`) when directly lit!
    let sawLightFleeSmoke = false;
    for (const tid of ['toro_gallery_mid', 'toro_pond_west', 'toro_gallery_east', 'toro_summit_west', 'toro_summit_east']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') !== 'true') {
        await act(async () => {
          fireEvent.click(btn);
          vi.advanceTimersByTime(80);
        });
        if (container.querySelector('[data-testid^="light-flee-smoke-"]')) {
          sawLightFleeSmoke = true;
        }
      }
    }
    expect(sawLightFleeSmoke).toBe(true);
    expect(screen.getByTestId('garden-buffalo-buffalo_1').getAttribute('data-lit')).toBe('true');
    expect(screen.getByTestId('garden-buffalo-eyes-buffalo_1').getAttribute('data-eye-opacity')).toBe('0.00');
    await act(async () => {
      vi.advanceTimersByTime(1400);
    });

    // Extinguish all lit lights (Tōrōs & Lantern Monks) -> hero eyes dazzled at 0/3
    const stairsMonkBtn = screen.getByTestId('garden-brazier-monk_stairs_top');
    expect(stairsMonkBtn.getAttribute('data-brazier-kind')).toBe('lantern_monk');
    const shadowLayer = screen.getByTestId('ninja-raycast-shadow-layer');
    for (const tid of ['toro_pavilion', 'toro_gate_east', 'toro_pond_west', 'toro_gallery_mid', 'toro_gallery_east', 'monk_stairs_top', 'toro_summit_west', 'toro_summit_east']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') === 'true') {
        await act(async () => {
          fireEvent.click(btn);
          vi.advanceTimersByTime(50);
        });
      }
    }
    expect(Number(shadowLayer.getAttribute('data-adapt-level'))).toBe(0);
    expect(shadowLayer.getAttribute('data-night-vision')).toBe('dazzled');

    // Hero cannot walk onto top stone rim wall (`y < 4.5`),
    // while clicking deep into darkness takes a cautious step to vision edge (`Option A`) and advances adaptation
    const worldSurface = heroToken.parentElement;
    if (worldSurface) {
      worldSurface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 2140, right: 1000, bottom: 2140, x: 0, y: 0, toJSON: () => {} });
      const topBefore = heroToken.style.top;
      await act(async () => {
        fireEvent.click(worldSurface, { clientX: 500, clientY: 20 }); // y = 0.9% (border wall)
        vi.advanceTimersByTime(100);
      });
      expect(heroToken.style.top).toBe(topBefore);

      const curTopPct = parseFloat(topBefore);
      const farClientY = curTopPct > 50 ? 350 : 1900;
      const farTargetPct = (farClientY / 2140) * 100;
      await act(async () => {
        fireEvent.click(worldSurface, { clientX: 500, clientY: farClientY });
        vi.advanceTimersByTime(100);
      });
      expect(screen.getByTestId('ninja-dark-step-cue')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(1100);
      });
      const afterTopPct = parseFloat(heroToken.style.top);
      expect(afterTopPct).not.toBe(curTopPct);
      expect(Math.abs(afterTopPct - farTargetPct)).toBeGreaterThan(15);
      expect(shadowLayer.getAttribute('data-night-vision')).toBe('adapting');
    }

    // 2 more dark steps reach `3/3` (`scotopic`)
    for (let step = 0; step < 2; step++) {
      if (shadowLayer.getAttribute('data-night-vision') === 'scotopic') break;
      const curX = parseFloat(heroToken.style.left);
      const curY = parseFloat(heroToken.style.top);
      if (worldSurface) {
        await act(async () => {
          fireEvent.click(worldSurface, {
            clientX: Math.min(900, Math.max(100, curX * 10 + (step % 2 === 0 ? -40 : 40))),
            clientY: Math.min(2000, Math.max(150, (curY / 100) * 2140 + 30))
          });
          vi.advanceTimersByTime(1200);
        });
      }
    }
    expect(Number(shadowLayer.getAttribute('data-adapt-level'))).toBe(1);
    expect(shadowLayer.getAttribute('data-night-vision')).toBe('scotopic');
    expect(screen.getByTestId('ninja-scotopic-desaturate')).toBeTruthy();

    // Temple Bell triggers visual sound ripple (`ninja-bell-ripple`)
    const bellBtn = screen.getByTestId('ninja-gong-button');
    await act(async () => {
      fireEvent.click(bellBtn);
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByTestId('ninja-bell-ripple')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(2300);
    });

    // Catch all 3 hidden ninjas, verifying truthful trade preview on surrender bow & zero premature duplicate render
    const catchNinjaInStealth = async (ninjaId) => {
      let caught = false;
      for (let step = 0; step < 36 && !caught; step++) {
        await act(async () => {
          vi.advanceTimersByTime(250);
        });
        const btn = screen.queryByTestId(`hidden-ninja-${ninjaId}`);
        if (!btn) break;
        const st = btn.getAttribute('data-peek-state');
        if (st === 'peeking') {
          await act(async () => {
            fireEvent.click(btn);
            vi.advanceTimersByTime(520);
          });
          // Every V3 ninja has a trade requirement, so the bow shows trade preview (NOT a fake stone gift orb)
          expect(screen.getByTestId(`ninja-offer-trade-preview-${ninjaId}`)).toBeTruthy();
          expect(screen.queryByTestId(`ninja-offer-gift-${ninjaId}`)).toBeNull();
          await act(async () => {
            fireEvent.click(screen.getByTestId(`ninja-offer-accept-${ninjaId}`));
            vi.advanceTimersByTime(100);
          });
          expect(screen.getByTestId(`revealed-ninja-${ninjaId}`)).toBeTruthy();
          expect(screen.queryByTestId(`entity-${ninjaId}`)).toBeNull();
          await act(async () => {
            vi.advanceTimersByTime(900);
          });
          expect(screen.queryByTestId(`revealed-ninja-${ninjaId}`)).toBeNull();
          expect(screen.getByTestId(`entity-${ninjaId}`)).toBeTruthy();
          caught = true;
        }
      }
      expect(caught).toBe(true);
    };

    for (const nid of ['ninja_1', 'ninja_2', 'ninja_3']) {
      await catchNinjaInStealth(nid);
    }
    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('3/3');

    // Light nearby Tōrōs so every pickup/sanctuary is brightly reachable, then collect all pickups
    for (const tid of ['toro_pavilion', 'toro_gate_east', 'toro_pond_west', 'toro_gallery_mid', 'toro_gallery_east']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') !== 'true') {
        await act(async () => {
          fireEvent.click(btn);
          vi.advanceTimersByTime(1850);
        });
      }
    }

    for (const el of Array.from(container.querySelectorAll('[data-testid^="entity-pickup_"]'))) {
      await act(async () => {
        fireEvent.click(el);
        vi.advanceTimersByTime(1900);
      });
    }

    // Solve the procedural Give & Take chain by inspecting requirement bubbles & trading matching inventory items
    const dock = screen.getByTestId('inventory-backpack-dock');
    const getOwnedSprites = () =>
      Array.from(dock.querySelectorAll('button [data-sprite-id]')).map(n => n.getAttribute('data-sprite-id'));

    const traderIds = Array.from(
      container.querySelectorAll('[data-testid^="entity-ninja_"], [data-testid^="entity-shrine_"]')
    ).map(el => el.getAttribute('data-testid'));

    const remaining = new Set(traderIds);
    for (let pass = 0; pass < 8 && remaining.size > 0; pass++) {
      let progressed = false;
      for (const tid of Array.from(remaining)) {
        const el = screen.queryByTestId(tid);
        if (!el) {
          remaining.delete(tid);
          continue;
        }
        // Inspect entity requirement bubble by walking up / clicking with empty selection
        await act(async () => {
          fireEvent.click(el);
          vi.advanceTimersByTime(1900);
        });
        const reqIds = Array.from(el.querySelectorAll('[data-sprite-id]'))
          .map(n => n.getAttribute('data-sprite-id'))
          .filter(Boolean);
        // Note: GameEntity renders both the guarded reward sprite AND the requirement bubble sprites;
        // clicking with empty hands opens the requirement bubble when not defeated.
        // Try selecting each owned item that matches any sprite inside the opened entity bubble, excluding self-reward.
        const owned = getOwnedSprites();
        const needed = [];
        const tempOwned = [...owned];
        for (const r of reqIds) {
          const idx = tempOwned.indexOf(r);
          if (idx >= 0) {
            needed.push(r);
            tempOwned.splice(idx, 1);
          }
        }
        if (needed.length > 0) {
          const buttons = Array.from(dock.querySelectorAll('button'));
          const clickedBtns = new Set();
          for (const reqId of needed) {
            const btn = buttons.find(
              b => !clickedBtns.has(b) && b.querySelector(`[data-sprite-id="${reqId}"]`)
            );
            if (btn) {
              clickedBtns.add(btn);
              await act(async () => {
                fireEvent.click(btn);
                vi.advanceTimersByTime(30);
              });
            }
          }
          const beforeRestored = el.querySelector('[data-restored="true"], [data-trade-done="true"]');
          await act(async () => {
            fireEvent.click(el);
            vi.advanceTimersByTime(1900);
          });
          const afterRestored = el.querySelector('[data-restored="true"], [data-trade-done="true"]');
          if (!beforeRestored && afterRestored) {
            remaining.delete(tid);
            progressed = true;
          } else {
            // Clear any leftover selected item
            for (const btn of clickedBtns) {
              if (btn.className.includes('ring') || btn.getAttribute('aria-pressed') === 'true') {
                await act(async () => {
                  fireEvent.click(btn);
                  vi.advanceTimersByTime(20);
                });
              }
            }
          }
        }
      }
      if (!progressed) break;
    }

    // Rain stops once 2 sanctuaries are restored
    expect(screen.queryByTestId('ninja-rain-layer')).toBeNull();

    // Place earned Balancing Stones onto Summit Zen Balance Cairn -> Level Complete!
    const cairnEl = screen.getByTestId('entity-zen_cairn');
    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('zen-cairn-progressive').getAttribute('data-cairn-stones')).toBe('1');
    await act(async () => {
      fireEvent.click(cairnEl);
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('zen-cairn-complete')).toBeTruthy();
  });
});
