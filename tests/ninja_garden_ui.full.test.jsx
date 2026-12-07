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

  it('plays V3 end-to-end: light sweep sparkles shiny pickups, catches ninjas into meditating traders, restores sanctuaries, and builds cairn', async () => {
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

    // Rain, noise filter, buffalo herd, and debug-only flashlight hidden in normal mode
    const hud = screen.getByTestId('ninja-garden-hud');
    expect(hud).toBeTruthy();
    expect(hud.textContent).not.toContain('Lantern');
    expect(hud.textContent).not.toContain('Gong');
    expect(screen.queryByTestId('ninja-sweep-button')).toBeNull();
    expect(screen.getByTestId('ninja-garden-painted-backdrop')).toBeTruthy();
    expect(screen.getByTestId('ninja-rain-layer')).toBeTruthy();
    expect(container.querySelector('#ng-nocturnal-noise')).toBeTruthy();
    expect(screen.getByTestId('ninja-phosphene-layer')).toBeTruthy();
    expect(screen.getByTestId('garden-buffalo-buffalo_1')).toBeTruthy();

    // Clicking a critter commits & moves the hero up to it (just like approaching a ninja!)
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

    // Lit Tōrō casts an infinite-range subtle warm amber reflection onto shiny Gold Koban regardless of distance,
    // and turning on Zone 1 Tōrōs lifts Zone 1 matte relics cleanly into full brightness (`data-direct-lit="true"`).
    const shinyPickup = screen.getByTestId('entity-pickup_1_gold_koban').querySelector('[data-testid="garden-floor-pickup"]');
    expect(shinyPickup?.getAttribute('data-shiny')).toBe('true');
    expect(shinyPickup?.getAttribute('data-shiny-sparkle')).toBe('true');
    expect(shinyPickup?.getAttribute('data-reflection-tint')).toBe('amber');

    const eastGateToro = screen.getByTestId('garden-brazier-toro_gate_east');
    if (eastGateToro.getAttribute('data-lit') !== 'true') {
      await act(async () => {
        fireEvent.click(eastGateToro);
        vi.advanceTimersByTime(50);
      });
    }
    const matteWrap = screen.getByTestId('entity-pickup_2_smoke_pouch');
    expect(matteWrap.querySelector('[data-testid="garden-floor-pickup"]')?.getAttribute('data-direct-lit')).toBe('true');
    expect(Number(matteWrap.style.zIndex)).toBeGreaterThan(185);

    // Hero cannot walk onto top stone rim wall / outside outer bamboo borders (`y < 4.5%`)
    const worldSurface = heroToken.parentElement;
    if (worldSurface) {
      worldSurface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 2140, right: 1000, bottom: 2140, x: 0, y: 0, toJSON: () => {} });
      const topBefore = heroToken.style.top;
      await act(async () => {
        fireEvent.click(worldSurface, { clientX: 500, clientY: 20 }); // y = 0.9% (border wall)
        vi.advanceTimersByTime(100);
      });
      expect(heroToken.style.top).toBe(topBefore);
    }

    // Extinguish all Zone 1/2/3 Tōrōs: turning off a Tōrō in your face leaves eyes dazzled (`0` adaptation, blinded by darkness)
    const shadowLayer = screen.getByTestId('ninja-raycast-shadow-layer');
    for (const tid of ['toro_pavilion', 'toro_gate_east', 'toro_gallery_mid', 'toro_summit_west']) {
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

    // Helper: pick up a floor pickup by itemId & wait for walk
    const pickUpFloorItem = async (pickupTestId) => {
      const el = screen.getByTestId(pickupTestId);
      await act(async () => {
        fireEvent.click(el);
        vi.advanceTimersByTime(900);
      });
    };

    // Moving 2 steps in unlit darkness adjusts eyes cleanly into grayscale scotopic vision (`data-night-vision="scotopic"`)
    await pickUpFloorItem('entity-pickup_1_gold_koban');
    await pickUpFloorItem('entity-pickup_2_smoke_pouch');
    expect(Number(shadowLayer.getAttribute('data-adapt-level'))).toBe(1);
    expect(shadowLayer.getAttribute('data-night-vision')).toBe('scotopic');
    expect(screen.getByTestId('ninja-scotopic-desaturate')).toBeTruthy();

    // Helper: catch a hidden ninja when peeking or light-exposed, verify walk-off doesn't duplicate destination ninja prematurely
    const catchNinjaInStealth = async (ninjaId) => {
      let caught = false;
      for (let step = 0; step < 30 && !caught; step++) {
        await act(async () => {
          vi.advanceTimersByTime(250);
        });
        const btn = screen.queryByTestId(`hidden-ninja-${ninjaId}`);
        if (!btn) break;
        const st = btn.getAttribute('data-peek-state');
        if (st === 'peeking' || st === 'exposed_light') {
          await act(async () => {
            fireEvent.click(btn);
            vi.advanceTimersByTime(520);
          });
          await act(async () => {
            fireEvent.click(screen.getByTestId(`ninja-offer-accept-${ninjaId}`));
            vi.advanceTimersByTime(100);
          });
          // Mid-walk: walking sprite exists AND destination trader entity is NOT mounted prematurely!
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

    // Helper: select required items in inventory dock then interact with trader/sanctuary
    const EMOJI_TO_SPRITE_ID = {
      '🧱': 'stone_seal',
      '🪙': 'gold_koban',
      '💎': 'moon_shard',
      '📜': 'shinobi_scroll',
      '🪞': 'brass_mirror',
      '💨': 'smoke_pouch',
      '🪨': 'stone_token'
    };
    const tradeWithEntity = async (entityTestId, reqEmojis) => {
      const dock = screen.getByTestId('inventory-backpack-dock');
      for (const em of reqEmojis) {
        const sid = EMOJI_TO_SPRITE_ID[em];
        const itemBtn = Array.from(dock.querySelectorAll('button')).find(
          b => b.textContent?.includes(em) || (sid && b.querySelector(`[data-sprite-id="${sid}"]`))
        );
        expect(itemBtn).toBeTruthy();
        await act(async () => {
          fireEvent.click(itemBtn);
          vi.advanceTimersByTime(30);
        });
      }
      await act(async () => {
        fireEvent.click(screen.getByTestId(entityTestId));
        vi.advanceTimersByTime(1000);
      });
    };

    // 1. Open Garden: pick up remaining Terrace 2 Shinobi Scroll (Gold Koban & Smoke Pouch already collected above)
    await pickUpFloorItem('entity-pickup_3_shinobi_scroll');
    expect(screen.queryByText(/blocked/i)).toBeNull();

    // Multi-hop Chain 1: Catch Ninja 1 -> trade Koban -> Carved Stone Seal -> restore Koi Basin -> Balancing Stone #1
    await catchNinjaInStealth('ninja_1');
    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('1/3');
    await tradeWithEntity('entity-ninja_1', ['🪙']);
    await tradeWithEntity('entity-shrine_koi_basin', ['🧱', '💨']);
    expect(screen.getByTestId('sanctuary-shrine_koi_basin').getAttribute('data-restored')).toBe('true');

    // Multi-hop Chain 2: Catch Ninja 2 -> trade Scroll -> Moonstone -> restore Komainu -> Brass Mirror -> Ninja 3 -> Balancing Stone #2
    await catchNinjaInStealth('ninja_2');
    await tradeWithEntity('entity-ninja_2', ['📜']);
    await tradeWithEntity('entity-shrine_komainu', ['💎']);
    expect(screen.getByTestId('sanctuary-shrine_komainu').getAttribute('data-restored')).toBe('true');
    expect(screen.queryByTestId('ninja-rain-layer')).toBeNull();

    await catchNinjaInStealth('ninja_3');
    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('3/3');
    await tradeWithEntity('entity-ninja_3', ['🪞']);

    // Place both earned Balancing Stones at Summit Zen Balance Cairn -> Level Complete!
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
    expect(screen.getByTestId('zen-cairn-complete')).toBeTruthy();
  });
});
