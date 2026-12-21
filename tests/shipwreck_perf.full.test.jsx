import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, render, screen, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { SchoolFishSprite } from '../src/components/WorldViewport.tsx';
import {
  InteractiveKelpSVG,
  SeaWitchSVG,
  ShipwreckWaterOverlay
} from '../src/levels/sea_shared/components.tsx';
import { ShipwreckV2Background, ShipwreckV2WaterOverlay } from '../src/levels/shipwreck_v2/components.tsx';
import { generateShipwreckV2Puzzle } from '../src/levels/shipwreck_v2/generator.ts';
import { getSchoolFishPosition, isSchoolFishFacingRight } from '../src/logic/underwater.ts';

const T0 = 1_700_000_000_000;
const FISH = {
  id: 'f1',
  type: 'blowfish',
  y: 285,
  startX: -8,
  endX: -8,
  turnaroundX: 60,
  startY: 285,
  endY: 285,
  isRight: true,
  speed: 12,
  spawnTime: T0
};

/** Looping animations only run on the compositor when they sit on a CSS box, never on an SVG child. */
const animatedSvgChildren = (root) =>
  [...root.querySelectorAll('svg *')]
    .filter((el) => /(^|\s)animate-/.test(el.getAttribute('class') || ''))
    .map((el) => `${el.localName}.${el.getAttribute('class')}`);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete window.HTMLElement.prototype.animate;
});

describe('Ship Wreck rendering performance', () => {
  it('never animates SVG children in either Ship Wreck backdrop, the witch or the kelp', () => {
    const puzzle = generateShipwreckV2Puzzle(LEVEL_REGISTRY.shipwreck_v2, 4, 0, 'sw2-perf');
    const { container } = render(
      <>
        <ShipwreckV2Background geometry={puzzle.geometry} isTransformed={true} />
        <ShipwreckV2WaterOverlay isTransformed={true} />
        <ShipwreckWaterOverlay isTransformed={true} />
        <SeaWitchSVG variant="shipwreck" isTransformed={false} />
        <InteractiveKelpSVG variant="harvest" />
        <InteractiveKelpSVG variant="habitat" />
      </>
    );
    expect(animatedSvgChildren(container)).toEqual([]);
    for (const cls of ['sail-billow-a', 'sail-billow-b', 'waterline-slosh', 'kelp-sway', 'witch-aura', 'ambient-fish']) {
      expect(container.querySelector(`.animate-${cls}`), cls).toBeTruthy();
    }
  });

  it('keeps the kelp in front of its item badge when shadows are drawn per layer', () => {
    const { container } = render(<InteractiveKelpSVG variant="harvest" carriesEntityShadow />);
    const plant = container.querySelector('.animate-kelp-sway').parentElement;
    expect(plant.className).toContain('z-[1]');
    expect(plant.className).not.toContain('drop-shadow');
    expect(plant.nextElementSibling.className).toContain('drop-shadow-xl');
  });

  it('turns v1 ambient fish around their own centre instead of the map edge', () => {
    render(<ShipwreckWaterOverlay isTransformed={true} />);
    const fish = screen.getAllByTestId('shipwreck-ambient-fish');
    expect(fish.length).toBeGreaterThan(0);
    for (const el of fish) {
      const [x, y] = el.style.transformOrigin.split(' ').map(parseFloat);
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
      // A map-sized box would cost one map-sized GPU layer per fish.
      expect(parseFloat(el.style.width)).toBeLessThan(10);
    }
  });

  const fishElement = (heroPos) => (
    <SchoolFishSprite
      fish={FISH}
      level={LEVEL_REGISTRY.shipwreck_v2}
      heroPos={heroPos}
      isTransformed={true}
      emoji="🐡"
      toCssX={(x) => x}
      toCssY={(y) => y}
      useIsotropic={true}
      onClick={() => {}}
    />
  );

  it('hands the swim to the browser, and keeps facing right after a mid-swim restart', () => {
    vi.useFakeTimers({ now: T0 + 500 });
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ currentTime: 0, cancel }));
    window.HTMLElement.prototype.animate = animate;

    const { rerender, unmount } = render(fishElement({ x: 200, y: 20 }));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][0].length).toBeGreaterThan(50);
    const facing = () =>
      screen.getByTestId('school-fish-body-blowfish').closest('[data-facing-right]').getAttribute('data-facing-right');
    const expected = () => String(isSchoolFishFacingRight(FISH, Date.now()));

    expect(facing()).toBe('true');
    act(() => vi.advanceTimersByTime(8000));
    expect(expected()).toBe('false');
    expect(facing()).toBe('false');

    // Bringing the hero within reach restarts the effect while the fish still swims left.
    const near = getSchoolFishPosition(FISH, T0 + 500);
    rerender(fishElement({ x: near.x, y: near.y }));
    act(() => vi.advanceTimersByTime(60));
    expect(facing()).toBe(expected());

    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByTestId('school-fish-blowfish').style.visibility).toBe('hidden');
    unmount();
    expect(cancel).toHaveBeenCalled();
  });

  it('still steps the fish by frame when the browser has no Web Animations support', () => {
    vi.useFakeTimers({ now: T0 + 500 });
    render(fishElement({ x: 200, y: 20 }));
    const el = screen.getByTestId('school-fish-blowfish');
    const before = el.style.transform;
    act(() => vi.advanceTimersByTime(1000));
    expect(el.style.transform).not.toBe(before);
  });
});
