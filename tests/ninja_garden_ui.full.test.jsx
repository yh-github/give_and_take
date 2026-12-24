// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import STRINGS from '../src/strings.ts';
import { useEngineParity } from './helpers/engineParity.js';

async function holdToggleLantern(btn, options = {}) {
  const { expectDeferWhileWalking = false } = options;
  const wasLit = btn.getAttribute('data-lit');
  await act(async () => {
    fireEvent.pointerDown(btn, { button: 0, pointerType: 'mouse' });
    vi.advanceTimersByTime(460);
    fireEvent.pointerUp(btn, { button: 0, pointerType: 'mouse' });
    vi.advanceTimersByTime(40);
  });
  if (expectDeferWhileWalking) {
    expect(btn.getAttribute('data-lit')).toBe(wasLit);
  }
  for (let i = 0; i < 10 && btn.getAttribute('data-lit') === wasLit; i++) {
    await act(async () => {
      vi.advanceTimersByTime(220);
    });
  }
}

describe('Ninja Stone Garden V4 UI Flow', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
    localStorage.clear();
  });
  useEngineParity();

  it('plays end-to-end: hold-to-toggle lanterns, zero dashed circle, close halo, physical gong, animated walk, manual sectioned portal, and victory cutscene', async () => {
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

    // Ninja Garden HUD removed; Plane 1 ground shadow viewBox alignment (`0 0 100 214`)
    expect(screen.queryByTestId('ninja-garden-hud')).toBeNull();
    expect(screen.queryByTestId('ninja-gong-button')).toBeNull();
    expect(screen.queryByTestId('ninja-sweep-button')).toBeNull();
    expect(screen.getByTestId('ninja-garden-painted-backdrop')).toBeTruthy();
    expect(screen.getByTestId('ninja-rain-layer')).toBeTruthy();
    expect(container.querySelector('#ng-nocturnal-noise')).toBeTruthy();
    const scotopicSvg = screen.getByTestId('ninja-scotopic-desaturate');
    expect(scotopicSvg).toBeTruthy();
    expect(scotopicSvg.querySelectorAll('mask clipPath').length).toBe(0);
    expect(screen.getByTestId('ninja-phosphene-layer')).toBeTruthy();
    expect(screen.getByTestId('ninja-buffalo-wallow')).toBeTruthy();
    expect(screen.getByTestId('garden-buffalo-buffalo_1')).toBeTruthy();
    expect(screen.getByTestId('garden-temple-gong')).toBeTruthy();
    expect(screen.getByTestId('ninja-close-proximity-halo')).toBeTruthy();

    // Zero dashed circle around hero even when dark-adapted, and zero flat world SVGs
    const shadowLayer = screen.getByTestId('ninja-raycast-shadow-layer');
    expect(shadowLayer.querySelectorAll('circle[stroke-dasharray]').length).toBe(0);

    const groundShadowSvg = screen.getByTestId('ninja-ground-shadows-layer').querySelector('svg');
    expect(groundShadowSvg?.getAttribute('viewBox')).toBe('0 0 100 214');

    // All garden props & boulders sit strictly below the darkness veil (`zIndex < 185`)
    for (const propEl of Array.from(container.querySelectorAll('[data-testid^="garden-prop-"], [data-testid^="low-cover-"]'))) {
      expect(Number(propEl.style.zIndex)).toBeLessThan(185);
    }

    // Moon-Gate EXIT badge clearly labels Exit and has 2 sockets on Easy
    expect(screen.getByTestId('moon-gate-exit-badge').textContent).toContain('Exit');
    expect(screen.getByTestId('zen-cairn-progressive').querySelectorAll('[data-testid^="portal-section-"]').length).toBe(2);

    // Quick click on a Tōrō lantern moves the Hero there WITHOUT switching it, while holding >= 420ms DOES toggle on arrival
    const heroTokenBeforeBrazier = screen.getByTestId('hero-bob-wrapper').parentElement;
    const brazierMoveStartLeft = heroTokenBeforeBrazier.style.left;
    const brazierMoveStartTop = heroTokenBeforeBrazier.style.top;
    const eastGateToro = screen.getByTestId('garden-brazier-toro_gate_east');
    expect(eastGateToro.getAttribute('data-lit')).toBe('false');
    await act(async () => {
      fireEvent.pointerDown(eastGateToro, { button: 0, pointerType: 'mouse' });
      vi.advanceTimersByTime(100);
      fireEvent.pointerUp(eastGateToro, { button: 0, pointerType: 'mouse' });
      vi.advanceTimersByTime(1600);
    });
    expect(eastGateToro.getAttribute('data-lit')).toBe('false');
    expect(
      heroTokenBeforeBrazier.style.left !== brazierMoveStartLeft ||
      heroTokenBeforeBrazier.style.top !== brazierMoveStartTop
    ).toBe(true);
    await holdToggleLantern(eastGateToro, { expectDeferWhileWalking: false });
    expect(eastGateToro.getAttribute('data-lit')).toBe('true');

    // Also verify hold-while-far defers toggle until walk arrival on another lantern
    const westPondToro = screen.getByTestId('garden-brazier-toro_pond_west');
    expect(westPondToro.getAttribute('data-lit')).toBe('false');
    await holdToggleLantern(westPondToro, { expectDeferWhileWalking: true });
    expect(westPondToro.getAttribute('data-lit')).toBe('true');

    // Clicking a critter commits & moves the hero up to it, startling only on arrival
    const heroToken = screen.getByTestId('hero-bob-wrapper').parentElement;
    expect(heroToken).toBeTruthy();
    const heroBeforeLeft = heroToken.style.left;
    const heroBeforeTop = heroToken.style.top;
    const firstCritter = container.querySelector('[data-testid^="garden-critter-"]');
    expect(firstCritter).toBeTruthy();
    await act(async () => {
      fireEvent.click(firstCritter);
      vi.advanceTimersByTime(1600);
    });
    expect(
      heroToken.style.left !== heroBeforeLeft || heroToken.style.top !== heroBeforeTop
    ).toBe(true);
    expect(firstCritter.getAttribute('data-critter-moving')).toBe('true');

    // Lit Tōrō reflects onto shiny pickups, and Zone 1 Tōrōs direct-light Zone 1 pickups
    const allPickupEls = Array.from(container.querySelectorAll('[data-testid^="entity-pickup_"]'));
    expect(allPickupEls.length).toBeGreaterThanOrEqual(3);
    const shinyPickupWrap = allPickupEls.find(
      el => el.querySelector('[data-testid="garden-floor-pickup"]')?.getAttribute('data-shiny') === 'true'
    );
    expect(shinyPickupWrap).toBeTruthy();
    const shinyInner = shinyPickupWrap.querySelector('[data-testid="garden-floor-pickup"]');
    expect(shinyInner?.getAttribute('data-shiny-sparkle')).toBe('true');
    expect(shinyInner?.getAttribute('data-reflection-tint')).toBe('amber');

    // Lighting Tōrōs flushes ninjas caught in the beam with smoke clouds (`light-flee-smoke-*`, zero ninja silhouette left behind!)
    let sawLightFleeSmoke = false;
    for (const tid of ['toro_gallery_mid', 'toro_pond_west', 'toro_gallery_east', 'toro_stairs_top', 'toro_summit_west', 'toro_summit_east']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') !== 'true') {
        await holdToggleLantern(btn);
        const smokeEl = container.querySelector('[data-testid^="light-flee-smoke-"]');
        if (smokeEl) {
          sawLightFleeSmoke = true;
          expect(smokeEl.querySelector('img[src*="smoke_cloud"]')).toBeTruthy();
          expect(smokeEl.querySelector('img[src*="ninja_revealed"]')).toBeNull();
        }
      }
    }
    expect(sawLightFleeSmoke).toBe(true);
    expect(screen.getByTestId('garden-buffalo-buffalo_1').getAttribute('data-lit')).toBe('true');
    expect(screen.getByTestId('garden-buffalo-eyes-buffalo_1').getAttribute('data-eye-opacity')).toBe('0.00');

    // Live eye-style toggle inside Advanced Settings switches immediately between 'glint' and 'googly' without restarting the level
    const heroPosBeforeToggle = `${heroToken.style.left},${heroToken.style.top}`;
    await act(async () => {
      fireEvent.click(screen.getByText('⚙️'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.en.generateMap));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('toggle-ninja-advanced-settings'));
    });
    const eyeToggleBtn = screen.getByTestId('ninja-eye-style-toggle');
    expect(eyeToggleBtn.getAttribute('data-eye-style')).toBe('glint');
    expect(eyeToggleBtn.getAttribute('aria-pressed')).toBe('false');
    await act(async () => {
      fireEvent.click(eyeToggleBtn);
    });
    expect(eyeToggleBtn.getAttribute('data-eye-style')).toBe('googly');
    expect(eyeToggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('give_and_take_ninja_eye_style')).toBe('googly');
    const buffaloEyeSvg = screen
      .getByTestId('garden-buffalo-eyes-buffalo_1')
      .querySelector('[data-testid="sprite-eye-overlay"]');
    expect(buffaloEyeSvg?.getAttribute('data-eye-style')).toBe('googly');
    expect(`${heroToken.style.left},${heroToken.style.top}`).toBe(heroPosBeforeToggle);

    await act(async () => {
      fireEvent.click(eyeToggleBtn);
    });
    expect(eyeToggleBtn.getAttribute('data-eye-style')).toBe('glint');
    expect(localStorage.getItem('give_and_take_ninja_eye_style')).toBe('glint');
    expect(`${heroToken.style.left},${heroToken.style.top}`).toBe(heroPosBeforeToggle);
    await act(async () => {
      fireEvent.click(screen.getByTestId('single-back-to-menu'));
    });
    // Phosphenes live debug panel is exposed right from the in-game menu footer
    await act(async () => {
      fireEvent.click(screen.getByTestId('open-visual-debug-btn'));
    });
    expect(screen.getByTestId('phosphene-settings-panel')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByTestId('phosphene-preset-pronounced'));
    });
    expect(screen.getByTestId('ninja-phosphene-layer').style.mixBlendMode).toBe('screen');
    await act(async () => {
      fireEvent.click(screen.getByTestId('phosphene-reset'));
    });
    expect(screen.getByTestId('ninja-phosphene-layer').style.mixBlendMode).toBe('');
    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.en.resume));
    });

    await act(async () => {
      vi.advanceTimersByTime(1400);
    });

    // Extinguish all lit lanterns -> Option 7A: zero buffalo eye glints with zero lanterns lit!
    for (const tid of ['toro_pavilion', 'toro_gate_east', 'toro_pond_west', 'toro_gallery_mid', 'toro_gallery_east', 'toro_stairs_top', 'toro_summit_west', 'toro_summit_east']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') === 'true') {
        await holdToggleLantern(btn);
      }
    }
    expect(Number(shadowLayer.getAttribute('data-adapt-level'))).toBe(0);
    expect(shadowLayer.getAttribute('data-night-vision')).toBe('dazzled');
    expect(screen.getByTestId('garden-buffalo-eyes-buffalo_1').getAttribute('data-eye-opacity')).toBe('0.00');

    // Hero cannot walk onto top stone rim wall (`y < 4.5`), while far dark clicks clamp safely
    const worldSurface = heroToken.parentElement;
    if (worldSurface) {
      worldSurface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 2140, right: 1000, bottom: 2140, x: 0, y: 0, toJSON: () => {} });
      const topBefore = heroToken.style.top;
      await act(async () => {
        fireEvent.click(worldSurface, { clientX: 500, clientY: 20 });
        vi.advanceTimersByTime(100);
      });
      expect(heroToken.style.top).toBe(topBefore);

      // Clicking inside Koi Pond water or on Lower Retaining Wall also rejects direct placement
      const leftBefore = heroToken.style.left;
      await act(async () => {
        fireEvent.click(worldSurface, { clientX: 285, clientY: Math.round(0.405 * 2140) });
        vi.advanceTimersByTime(100);
      });
      expect(heroToken.style.left).toBe(leftBefore);
      expect(heroToken.style.top).toBe(topBefore);
      await act(async () => {
        fireEvent.click(worldSurface, { clientX: 50, clientY: Math.round(0.60 * 2140) });
        vi.advanceTimersByTime(100);
      });
      expect(heroToken.style.left).toBe(leftBefore);
      expect(heroToken.style.top).toBe(topBefore);

      const curTopPct = parseFloat(topBefore);
      const farClientY = curTopPct > 50 ? 350 : 1900;
      await act(async () => {
        fireEvent.click(worldSurface, { clientX: 500, clientY: farClientY });
        vi.advanceTimersByTime(100);
      });
      expect(screen.getByTestId('ninja-dark-step-cue')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(1100);
      });
      expect(shadowLayer.getAttribute('data-night-vision')).toBe('adapting');
    }

    // Remaining dark steps reach `4/4` (`scotopic`)
    for (let step = 0; step < 4; step++) {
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
    // Still zero dashed circle around hero when dark-adapted!
    expect(shadowLayer.querySelectorAll('circle[stroke-dasharray]').length).toBe(0);
    // Option 7A: even when scotopic, buffalo eyes stay dark when zero lanterns are lit!
    expect(screen.getByTestId('garden-buffalo-eyes-buffalo_1').getAttribute('data-eye-opacity')).toBe('0.00');

    // Hero renders above Tōrō reflection glints (`194 > 186`) so glints never draw on top of Hero
    const heroZ = Number(screen.getByTestId('hero-bob-wrapper').parentElement?.style.zIndex || '0');
    expect(heroZ).toBe(194);

    // Quick-clicking the Temple Gong walks to the gong WITHOUT ringing it; holding >= 420ms rings on arrival
    const gongBtn = screen.getByTestId('garden-temple-gong');
    await act(async () => {
      fireEvent.pointerDown(gongBtn, { button: 0, pointerType: 'mouse' });
      vi.advanceTimersByTime(100);
      fireEvent.pointerUp(gongBtn, { button: 0, pointerType: 'mouse' });
    });
    expect(screen.queryByTestId('gong-hold-hint')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });
    expect(screen.queryByTestId('ninja-bell-ripple')).toBeNull();

    await act(async () => {
      fireEvent.pointerDown(gongBtn, { button: 0, pointerType: 'mouse' });
      vi.advanceTimersByTime(90);
    });
    expect(screen.getByTestId('gong-hold-ring')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(420);
      fireEvent.pointerUp(gongBtn, { button: 0, pointerType: 'mouse' });
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByTestId('ninja-bell-ripple')).toBeTruthy();
    expect(container.querySelector('[data-testid^="vanish-ghost-"]')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(2300);
    });

    // Catch all 3 hidden ninjas:
    // - No auto-scatter when a ninja is caught
    // - Slow animated 2-frame walking sprite (`data-walk-frame`) on walk-off
    const catchNinjaInStealth = async (ninjaId, expectNoScatterForId = null) => {
      let caught = false;
      for (let step = 0; step < 40 && !caught; step++) {
        await act(async () => {
          vi.advanceTimersByTime(250);
        });
        const btn = screen.queryByTestId(`hidden-ninja-${ninjaId}`);
        if (!btn) break;
        if (btn.getAttribute('data-peek-state') === 'peeking') {
          await act(async () => {
            fireEvent.click(btn);
            vi.advanceTimersByTime(2000);
          });
          expect(screen.getByTestId(`ninja-offer-trade-preview-${ninjaId}`)).toBeTruthy();
          await act(async () => {
            fireEvent.click(screen.getByTestId(`ninja-offer-accept-${ninjaId}`));
            vi.advanceTimersByTime(120);
          });
          const walkingEl = screen.getByTestId(`revealed-ninja-${ninjaId}`);
          expect(walkingEl).toBeTruthy();
          expect(walkingEl.getAttribute('data-walk-frame')).toMatch(/^[12]$/);
          // Catching one ninja does NOT scatter remaining ninjas!
          if (expectNoScatterForId) {
            expect(screen.queryByTestId(`vanish-ghost-${expectNoScatterForId}`)).toBeNull();
          }
          await act(async () => {
            vi.advanceTimersByTime(3700);
          });
          expect(screen.queryByTestId(`revealed-ninja-${ninjaId}`)).toBeNull();
          expect(screen.getByTestId(`entity-${ninjaId}`)).toBeTruthy();
          caught = true;
        }
      }
      expect(caught).toBe(true);
    };

    await catchNinjaInStealth('ninja_1', 'ninja_2');
    await catchNinjaInStealth('ninja_2', 'ninja_3');
    await catchNinjaInStealth('ninja_3', null);

    // Light lanterns to collect all pickups and complete the trade chain
    for (const tid of ['toro_pavilion', 'toro_gate_east', 'toro_pond_west', 'toro_gallery_mid', 'toro_gallery_east']) {
      const btn = screen.getByTestId(`garden-brazier-${tid}`);
      if (btn.getAttribute('data-lit') !== 'true') {
        await holdToggleLantern(btn);
      }
    }

    for (const el of Array.from(container.querySelectorAll('[data-testid^="entity-pickup_"]'))) {
      await act(async () => {
        fireEvent.click(el);
        vi.advanceTimersByTime(2400);
      });
    }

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
        await act(async () => {
          fireEvent.click(el);
          vi.advanceTimersByTime(2400);
        });
        const reqIds = Array.from(el.querySelectorAll('[data-sprite-id]'))
          .map(n => n.getAttribute('data-sprite-id'))
          .filter(Boolean);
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
            vi.advanceTimersByTime(2400);
          });
          const afterRestored = el.querySelector('[data-restored="true"], [data-trade-done="true"]');
          if (!beforeRestored && afterRestored) {
            remaining.delete(tid);
            progressed = true;
          } else {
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

    // Sectioned Moon-Gate Portal (`zen_cairn`):
    // 1. Clicking empty socket 0 without selecting a stone opens silhouette-only inspection bubble (NO auto-trade!)
    const sec0 = screen.getByTestId('portal-section-0');
    const sec1 = screen.getByTestId('portal-section-1');
    const req0 = sec0.getAttribute('data-required-item');
    const req1 = sec1.getAttribute('data-required-item');
    expect(req0).toBeTruthy();
    expect(req1).toBeTruthy();
    expect(req0).not.toBe(req1);

    await act(async () => {
      fireEvent.click(sec0);
      vi.advanceTimersByTime(100);
    });
    const inspectOverlay = screen.getByTestId('zen-cairn-inspect-overlay');
    expect(Number(inspectOverlay.style.zIndex)).toBeGreaterThanOrEqual(245);
    expect(inspectOverlay.contains(screen.getByTestId('portal-section-inspect-0'))).toBe(true);
    expect(screen.getByTestId('portal-section-inspect-0')).toBeTruthy();
    expect(sec0.getAttribute('data-section-state')).toBe('empty');
    expect(sec0.getAttribute('data-socket-lit')).toBe('false');
    expect(screen.getByTestId('portal-section-inspect-0').getAttribute('data-socket-lit')).toBe('false');

    // Lighting the West Summit Tōrō lantern illuminates the left portal socket's raking relief
    const westSummitToro = screen.getByTestId('garden-brazier-toro_summit_west');
    await holdToggleLantern(westSummitToro);
    expect(westSummitToro.getAttribute('data-lit')).toBe('true');
    expect(screen.getByTestId('portal-section-0').getAttribute('data-socket-lit')).toBe('true');
    expect(screen.getByTestId('portal-section-inspect-0').getAttribute('data-socket-lit')).toBe('true');

    // 2. Placing the WRONG stone (`req1` into `sec0`) stays unseated (`wrong`) and opens rotate/remove popover (no flip on Easy)
    const selectItemFromDock = async (itemId) => {
      const btn = Array.from(dock.querySelectorAll('button')).find(
        b => b.querySelector(`[data-sprite-id="${itemId}"]`)
      );
      expect(btn).toBeTruthy();
      await act(async () => {
        fireEvent.click(btn);
        vi.advanceTimersByTime(30);
      });
    };

    const rotateUntilMatched = async (sectionTestId) => {
      for (let r = 0; r < 4; r++) {
        if (screen.queryByTestId('zen-cairn-complete')) return;
        const secEl = screen.queryByTestId(sectionTestId);
        if (secEl?.getAttribute('data-section-state') === 'matched') return;
        const rotBtn = screen.getByTestId('portal-rotate-btn');
        await act(async () => {
          fireEvent.click(rotBtn);
          vi.advanceTimersByTime(50);
        });
      }
    };

    await selectItemFromDock(req1);
    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-section-0'));
      vi.advanceTimersByTime(1900);
    });
    expect(screen.getByTestId('portal-section-0').getAttribute('data-section-state')).toBe('wrong');
    expect(screen.getByTestId('portal-rotate-btn')).toBeTruthy();
    expect(screen.queryByTestId('portal-flip-btn')).toBeNull();

    // Clicking the preview image closes the popup without rotating the stone, and clicking the socket re-opens it
    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-close-btn'));
      vi.advanceTimersByTime(50);
    });
    expect(screen.queryByTestId('portal-section-inspect-0')).toBeNull();
    expect(screen.getByTestId('portal-section-0').getAttribute('data-rotation')).toBe('0');

    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-section-0'));
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByTestId('portal-section-inspect-0')).toBeTruthy();

    // Clicking `portal-remove-btn` pops `req1` back into inventory
    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-remove-btn'));
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByTestId('portal-section-0').getAttribute('data-section-state')).toBe('empty');
    expect(getOwnedSprites()).toContain(req1);

    // 3. Placing the right stone (`req0`) requires rotating to match the carved recess, and can still be retrieved before portal completes
    await selectItemFromDock(req0);
    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-section-0'));
      vi.advanceTimersByTime(1900);
    });
    expect(screen.getByTestId('portal-section-0').getAttribute('data-rotation')).toBe('0');
    expect(screen.getByTestId('portal-section-0').getAttribute('data-section-state')).toBe('wrong');

    await rotateUntilMatched('portal-section-0');
    expect(screen.getByTestId('portal-section-0').getAttribute('data-section-state')).toBe('matched');

    // Retrieving a matched stone via `portal-remove-btn` returns `req0` cleanly into inventory
    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-remove-btn'));
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByTestId('portal-section-0').getAttribute('data-section-state')).toBe('empty');
    expect(getOwnedSprites()).toContain(req0);

    // Re-place `req0` & align, then place `req1` & align -> slowed mystical awakening cutscene -> Victory!
    await selectItemFromDock(req0);
    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-section-0'));
      vi.advanceTimersByTime(100);
    });
    await rotateUntilMatched('portal-section-0');
    expect(screen.getByTestId('portal-section-0').getAttribute('data-section-state')).toBe('matched');

    await selectItemFromDock(req1);
    await act(async () => {
      fireEvent.click(screen.getByTestId('portal-section-1'));
      vi.advanceTimersByTime(100);
    });
    await rotateUntilMatched('portal-section-1');
    expect(screen.getByTestId('zen-cairn-complete')).toBeTruthy();
    expect(screen.getByTestId('moon-gate-swirl-vortex')).toBeTruthy();

    // At ~1.15s: garden awakens in mystical light & all Tōrō lanterns ignite
    await act(async () => {
      vi.advanceTimersByTime(1050);
    });
    expect(screen.getByTestId('ninja-mystical-awakening')).toBeTruthy();
    expect(screen.getByTestId('ninja-mystical-wave-ring')).toBeTruthy();
    for (const brazierBtn of container.querySelectorAll('[data-testid^="garden-brazier-"]')) {
      expect(brazierBtn.getAttribute('data-lit')).toBe('true');
    }

    // At ~4.75s: slow portal suction gives way to soft flash
    await act(async () => {
      vi.advanceTimersByTime(3600);
    });
    expect(screen.getByTestId('ninja-portal-flash')).toBeTruthy();

    // At ~5.75s: cutscene ends and Victory triggers
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText(/Quest Complete|Victory/i)).toBeTruthy();
  });
});
