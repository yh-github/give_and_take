// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import CaveVisibility from '../src/levels/underground/CaveVisibility.tsx';
import Hero from '../src/components/Hero.tsx';
import { CaptainsTreasureSVG } from '../src/levels/shipwreck/components.tsx';
import { ShipwreckV2Background, ShipwreckV2WaterOverlay } from '../src/levels/shipwreck_v2/components.tsx';
import { generateShipwreckV2Puzzle } from '../src/levels/shipwreck_v2/generator.ts';
import {
  AIR_POCKET_POLYGON_V2,
  AIR_POCKET_Y_V2,
  SHIPWRECK_V2_CHEST_POS,
  SHIPWRECK_V2_HULL_POLYGON,
  SHIPWRECK_V2_INTERIOR_CLIP_POLYGON,
  SW2_WORLD_HEIGHT,
  SW2_WORLD_WIDTH,
  isInShipwreckV2AirPocket,
  shipPctToWorld
} from '../src/levels/shipwreck_v2/geometry.ts';
import { isPointInPolygon } from '../src/logic/geometry.ts';

afterEach(() => {
  cleanup();
});

describe('Ship Wreck v2 rendering', () => {
  it('renders vertical hull PNG backdrop, no Hero glow without lanternfish, and clearer ocean exterior', () => {
    const sw2 = LEVEL_REGISTRY.shipwreck_v2;
    const puzzle = generateShipwreckV2Puzzle(sw2, 4, 0, 'sw2-ui-fast');
    const hullPolyStr = SHIPWRECK_V2_HULL_POLYGON.map((p) => `${p.x},${p.y}`).join(' ');
    const airPolyStr = AIR_POCKET_POLYGON_V2.map((p) => `${p.x},${p.y}`).join(' ');

    render(
      <>
        <ShipwreckV2Background geometry={puzzle.geometry} isTransformed={true} />
        <ShipwreckV2WaterOverlay isTransformed={true} />
        <CaveVisibility
          heroPos={puzzle.geometry.campPos}
          polygon={[{ x: 90, y: 350 }, { x: 110, y: 350 }, { x: 110, y: 380 }]}
          worldWidth={SW2_WORLD_WIDTH}
          worldHeight={SW2_WORLD_HEIGHT}
          yScale={1}
          gameTime={0}
          lighting={{ radius: 0, darknessColor: '#020817', darknessOpacity: 0.74, ambientOpacity: 0 }}
          hullDarknessPolygon={hullPolyStr}
          alwaysLitPolygons={[{ points: airPolyStr, fill: 'black' }]}
        />
        <Hero
          playerVisualX={50}
          playerVisualY={80}
          playerRotation={0}
          playerScale=""
          playerFilter=""
          playerZ={160}
          playerTransition=""
          isTransformed={true}
          isSubmerged={true}
          isDrowning={false}
          heroFace="🧜‍♂️"
          level={sw2}
          isAnimatingLoot={false}
          lanternfishLightCount={0}
        />
      </>
    );

    const bg = screen.getByTestId('shipwreck-v2-background');
    expect(bg.querySelector('image[href="./sprites/shipwreck_v2_hull.png"]')).not.toBeNull();
    expect(screen.getByTestId('shipwreck-v2-water-overlay')).toBeDefined();
    expect(screen.getByTestId('air-pocket-meniscus')).toBeDefined();
    expect(screen.getByTestId('strongroom-corner-water')).toBeDefined();
    expect(screen.queryByTestId('strongroom-cabin-lantern')).toBeNull();
    expect(screen.queryByTestId('air-pocket-chest-shelf')).toBeNull();
    expect(screen.queryByTestId('air-pocket-dry-lantern')).toBeNull();
    const brokenBowPlankPt = shipPctToWorld(73.5, 44.5);
    expect(isPointInPolygon(brokenBowPlankPt, SHIPWRECK_V2_INTERIOR_CLIP_POLYGON)).toBe(false);
    expect(isPointInPolygon(SHIPWRECK_V2_CHEST_POS, SHIPWRECK_V2_INTERIOR_CLIP_POLYGON)).toBe(true);
    expect(screen.getByTestId('sw2-exterior-reefs')).toBeDefined();
    expect(screen.getByTestId('sw2-canyon-cliffs')).toBeDefined();
    expect(screen.getByTestId('sw2-seabed-grounding')).toBeDefined();
    expect(screen.getByTestId('sw2-animated-sails')).toBeDefined();
    expect(screen.getByTestId('hull-breach_upper')).toBeDefined();
    expect(screen.getByTestId('hull-breach_lower')).toBeDefined();
    const cornerAnchor = shipPctToWorld(67.2, 60.0);
    expect(isInShipwreckV2AirPocket(SHIPWRECK_V2_CHEST_POS.x, SHIPWRECK_V2_CHEST_POS.y)).toBe(true);
    expect(Math.hypot(SHIPWRECK_V2_CHEST_POS.x - cornerAnchor.x, SHIPWRECK_V2_CHEST_POS.y - cornerAnchor.y)).toBeLessThan(11);
    for (const theme of [
      'captains_chartroom',
      'stern_bilge',
      'gun_deck',
      'cargo_rum_hold',
      'galley_mess',
      'coral_armory',
      'forepeak_brig'
    ]) {
      expect(screen.getByTestId(`room-theme-${theme}`)).toBeDefined();
    }
    expect(AIR_POCKET_Y_V2).toBe(171);

    const darknessSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(darknessSvg.getAttribute('viewBox')).toBe(`0 0 ${SW2_WORLD_WIDTH} ${SW2_WORLD_HEIGHT}`);
    expect(screen.queryByTestId('hero-lantern-glow')).toBeNull();
    expect(darknessSvg.querySelector('polygon[fill="url(#torchMaskGrad)"]')).toBeNull();
    expect(darknessSvg.querySelector('mask#caveMask rect[fill="#242424"]')).not.toBeNull();
    expect(darknessSvg.querySelector('defs filter#visibilityBlur feGaussianBlur')?.getAttribute('stdDeviation')).toBe('0.45');
    expect(darknessSvg.querySelector('defs filter#visibilityBlur')?.getAttribute('color-interpolation-filters')).toBe('sRGB');
    expect(darknessSvg.querySelector('mask#caveMask > polygon[fill="white"]')?.getAttribute('filter')).toBeNull();
    expect(darknessSvg.querySelector('polygon[fill="url(#torchAmbientGrad)"]')).toBeNull();

    cleanup();
    // Inside the lit hull, torchMaskGrad & extraLightPolygons are both blurred & clipped strictly inside hullExploredClip
    render(
      <CaveVisibility
        heroPos={shipPctToWorld(42, 55)}
        polygon={[{ x: 90, y: 240 }, { x: 130, y: 240 }, { x: 130, y: 280 }]}
        extraLightPolygons={[
          {
            id: 'marooned_spirit_glow',
            x: 185,
            y: 147,
            radius: 34,
            ambientColor: '#67e8f9',
            polygon: [{ x: 170, y: 135 }, { x: 200, y: 135 }, { x: 200, y: 165 }]
          }
        ]}
        worldWidth={SW2_WORLD_WIDTH}
        worldHeight={SW2_WORLD_HEIGHT}
        yScale={1}
        gameTime={0}
        lighting={{ radius: 56, blur: 2.5, darknessColor: '#020817', darknessOpacity: 0.86, ambientOpacity: 0.1 }}
        hullDarknessPolygon={hullPolyStr}
        alwaysLitPolygons={[{ points: airPolyStr, fill: 'black' }]}
      />
    );
    const litSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(litSvg.querySelector('defs filter#visibilityBlur feGaussianBlur')?.getAttribute('stdDeviation')).toBe('2.5');
    expect(litSvg.querySelector('defs filter#visibilityBlur')?.getAttribute('color-interpolation-filters')).toBe('sRGB');
    expect(litSvg.querySelector('mask#caveMask > polygon[fill="white"]')?.getAttribute('filter')).toBeNull();
    const clippedMaskGroup = litSvg.querySelector('mask#caveMask g[clip-path="url(#hullExploredClip)"] polygon[fill="url(#torchMaskGrad)"]');
    expect(clippedMaskGroup).not.toBeNull();
    expect(clippedMaskGroup?.getAttribute('filter')).toBe('url(#visibilityBlur)');
    expect(litSvg.querySelector('mask#caveMask > polygon[fill="url(#torchMaskGrad)"]')).toBeNull();
    const extraMaskPoly = litSvg.querySelector('mask#caveMask g[clip-path="url(#hullExploredClip)"] polygon[fill="url(#extraLightGrad_0)"]');
    expect(extraMaskPoly).not.toBeNull();
    expect(extraMaskPoly?.getAttribute('filter')).toBe('url(#visibilityBlur)');
    expect(litSvg.querySelector('mask#caveMask > polygon[fill="url(#extraLightGrad_0)"]')).toBeNull();
    expect(litSvg.querySelector('polygon[fill="url(#torchAmbientGrad)"]')).not.toBeNull();
    expect(litSvg.querySelector('polygon[fill="url(#extraAmbientGrad_0)"]')).not.toBeNull();

    cleanup();
    // Even with ambientOpacity: 0 (0 lanternfish held), explicit colored extra lights (ghost / breaches) still emit diffused ambient wash
    render(
      <CaveVisibility
        heroPos={shipPctToWorld(42, 55)}
        polygon={null}
        extraLightPolygons={[
          {
            id: 'marooned_spirit_glow',
            x: 185,
            y: 147,
            radius: 34,
            ambientColor: '#67e8f9',
            polygon: [{ x: 170, y: 135 }, { x: 200, y: 135 }, { x: 200, y: 165 }]
          }
        ]}
        worldWidth={SW2_WORLD_WIDTH}
        worldHeight={SW2_WORLD_HEIGHT}
        yScale={1}
        gameTime={0}
        lighting={{ radius: 0, blur: 2.5, darknessColor: '#020817', darknessOpacity: 0.86, ambientOpacity: 0 }}
        hullDarknessPolygon={hullPolyStr}
        alwaysLitPolygons={[{ radial: { cx: 184, cy: 147, r: 36, innerOpacity: 0.94, midOpacity: 0.58 } }]}
      />
    );
    const radialSvg = screen.getByTestId('cave-darkness-overlay').closest('svg');
    expect(radialSvg.querySelector('defs radialGradient#alwaysLitRadial_0')).not.toBeNull();
    expect(radialSvg.querySelector('mask#caveMask circle[fill="url(#alwaysLitRadial_0)"]')).not.toBeNull();
    expect(radialSvg.querySelector('polygon[fill="url(#extraAmbientGrad_0)"]')).not.toBeNull();
    expect(radialSvg.querySelector('polygon[fill="url(#torchAmbientGrad)"]')).toBeNull();

    cleanup();
    render(
      <Hero
        playerVisualX={40}
        playerVisualY={75}
        playerRotation={0}
        playerScale=""
        playerFilter=""
        playerZ={160}
        playerTransition=""
        isTransformed={true}
        isSubmerged={true}
        isDrowning={false}
        heroFace="🧜‍♂️"
        level={sw2}
        isAnimatingLoot={false}
        lanternfishLightCount={1}
      />
    );
    const sw2HeroGlow = screen.getByTestId('hero-lantern-glow');
    expect(sw2HeroGlow.className).not.toContain('border');
    expect(sw2HeroGlow.className).not.toContain('rounded-full');
    expect(sw2HeroGlow.style.background).toContain('ellipse');
  });

  it('keeps Captain Chest locked and progresses across 3 clicks until open, then reveals treasure hoard', () => {
    const { rerender } = render(<CaptainsTreasureSVG isDefeated={false} unlockClicks={0} isTransformed={false} />);
    const closedChest = screen.getByTestId('captains-treasure');
    expect(closedChest.getAttribute('data-chest-open')).toBe('false');
    expect(closedChest.getAttribute('data-chest-clicks')).toBe('0');
    expect(closedChest.textContent).not.toContain('👑');
    expect(closedChest.textContent).not.toContain('💎');

    rerender(<CaptainsTreasureSVG isDefeated={false} unlockClicks={2} isTransformed={false} />);
    expect(screen.getByTestId('captains-treasure').getAttribute('data-chest-open')).toBe('false');
    expect(screen.getByTestId('captains-treasure').getAttribute('data-chest-clicks')).toBe('2');

    rerender(<CaptainsTreasureSVG isDefeated={true} unlockClicks={3} isTransformed={false} />);
    const openChest = screen.getByTestId('captains-treasure');
    expect(openChest.getAttribute('data-chest-open')).toBe('true');
    expect(openChest.textContent).toContain('👑');
    expect(openChest.textContent).toContain('💎');
  });
});
