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
import {
  SHIPWRECK_V2_INTERIOR_CLIP_POLYGON,
  canLightReachShipwreckV2Hull
} from '../src/levels/shipwreck_v2/geometry.ts';
import {
  getSchoolFishPosition,
  isSchoolFishFacingRight,
  sampleSchoolFishPath
} from '../src/logic/underwater.ts';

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

  it('samples swim paths that match the game position at every moment', () => {
    for (const fish of [FISH, { ...FISH, isSpooked: true, spookedAt: T0, speed: 2, dodgeFromY: 270 }]) {
      const from = T0 + 300;
      const { durationMs, points } = sampleSchoolFishPath(fish, from);
      expect(durationMs).toBe(fish.speed * 1000 - 300);
      expect(points[0].offset).toBe(0);
      expect(points.at(-1).offset).toBe(1);
      let worst = 0;
      for (let i = 0; i <= 2000; i++) {
        const f = (i / 2000) * (points.length - 1);
        const a = points[Math.floor(f)];
        const b = points[Math.min(points.length - 1, Math.floor(f) + 1)];
        const k = f - Math.floor(f);
        const real = getSchoolFishPosition(fish, from + (durationMs * i) / 2000);
        worst = Math.max(worst, Math.hypot(a.x + (b.x - a.x) * k - real.x, a.y + (b.y - a.y) * k - real.y));
      }
      expect(worst).toBeLessThan(0.5);
    }
    expect(sampleSchoolFishPath(FISH, T0 + 60_000).points).toEqual([]);
    expect(sampleSchoolFishPath({ ...FISH, spawnTime: undefined }, T0).points).toEqual([]);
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

  it('only drops lights that cannot touch the hull interior', () => {
    const xs = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON.map((p) => p.x);
    const ys = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON.map((p) => p.y);
    const left = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON[xs.indexOf(Math.min(...xs))];
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    expect(canLightReachShipwreckV2Hull({ ...mid, radius: 1 })).toBe(true);
    expect(canLightReachShipwreckV2Hull({ x: left.x - 30, y: left.y, radius: 32 })).toBe(true);
    expect(canLightReachShipwreckV2Hull({ x: left.x - 40, y: left.y, radius: 32 })).toBe(false);
    expect(canLightReachShipwreckV2Hull({ x: left.x - 40, y: left.y, radius: 32 }, 10)).toBe(true);
  });
});
