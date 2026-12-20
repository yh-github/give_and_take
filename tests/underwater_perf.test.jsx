// @vitest-environment happy-dom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, render, screen, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import STRINGS from '../src/strings.ts';
import GameEntity from '../src/components/GameEntity.tsx';
import { SchoolFishSprite } from '../src/components/WorldViewport.tsx';
import {
  BoatSVG,
  BoatWakeEffect,
  GiantOctopusBreachSVG,
  RaftCampSVG,
  UnderwaterBackground
} from '../src/levels/underwater/components.tsx';
import { IGNORED_ROOT_EVENTS, createRootIgnoringAnimationEvents } from '../src/logic/reactRoot.ts';
import { getSchoolFishPosition, getWildLitEntityKey, isEntityMurkyFar } from '../src/logic/underwater.ts';
import { LANTERNFISH_WILD_LIGHT_RADIUS } from '../src/constants.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const LEVEL = LEVEL_REGISTRY.underwater;

/** Looping animations only run on the compositor when they sit on a CSS box, never on an SVG child. */
const animatedSvgChildren = (root) =>
  [...root.querySelectorAll('svg *')]
    .filter((el) => /(^|\s)animate-/.test(el.getAttribute('class') || ''))
    .map((el) => `${el.localName}.${el.getAttribute('class')}`);

/** A CSS `filter` on an ancestor forces a descendant's animation onto the main thread on every frame. */
const animatedUnderFilter = (root) => {
  const found = [];
  for (const el of root.querySelectorAll('[class*="animate-"]')) {
    for (let up = el.parentElement; up && up !== root.parentElement; up = up.parentElement) {
      const cls = up.getAttribute('class') || '';
      if (/(^|\s)(drop-shadow|grayscale|blur)/.test(cls) || up.style?.filter) {
        found.push(`${el.getAttribute('class')} under ${cls || up.style.filter}`);
        break;
      }
    }
  }
  return found;
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete window.HTMLElement.prototype.animate;
  delete window.HTMLElement.prototype.offsetParent;
});

describe('Under the Sea rendering performance', () => {
  it('never animates SVG children in the backdrop, the raft or the boats', () => {
    const { container } = render(
      <>
        <UnderwaterBackground />
        <RaftCampSVG />
        <BoatSVG />
        <BoatWakeEffect isRight lane="far" />
        <GiantOctopusBreachSVG />
      </>
    );
    expect(animatedSvgChildren(container)).toEqual([]);
    expect(animatedUnderFilter(container)).toEqual([]);
    expect(container.querySelectorAll('.animate-kelp-sway').length).toBe(6);
    expect(container.querySelectorAll('.animate-boat-wake').length).toBe(2);
    // The raft and its halo-only twin bob in step.
    expect(container.querySelectorAll('[data-testid="player-raft-camp"] .animate-bob').length).toBe(2);
  });

  it('keeps every idle creature animation off filtered ancestors', () => {
    const puzzle = loadFrozenPuzzle('underwater');
    const mermaid = puzzle.puzzleEntities.find((e) => e.id.startsWith('mermaid'));
    const entities = [
      ...puzzle.puzzleEntities,
      { id: 'preset_kelp_t', x: 40, y: 40, zone: 1, isPreset: 'kelp', reward: 'sea_kelp' },
      { id: 'preset_shell_t', x: 40, y: 50, zone: 1, isPreset: 'shell', reward: 'shell' }
    ];
    const renderAll = (defeated) =>
      render(
        <>
          {entities.map((ent) => (
            <GameEntity
              key={ent.id}
              ent={ent}
              puzzle={puzzle}
              level={LEVEL}
              defeated={defeated}
              alertEntityId={null}
              alertReason={null}
              selectedEntityId={null}
              animatingEntities={[]}
              buriedEntities={[]}
              inkFogEntities={new Set()}
              unlockedZones={[1, 2, 3]}
              visibleEntitiesSet={null}
              wallSegments={[]}
              displayPlayerPos={{ x: 50, y: 14 }}
              breakingRockIds={{}}
              isTransformed={false}
              hasDeepTreasure={false}
              handleInteract={() => {}}
              dict={STRINGS.en}
            />
          ))}
        </>
      );
    const { container, unmount } = renderAll([]);
    for (const cls of ['mermaid-swim', 'mermaid-orbit-x', 'witch-bob', 'witch-sparkle', 'kelp-sway', 'bob']) {
      expect(container.querySelector(`.animate-${cls}`), cls).toBeTruthy();
    }
    expect(animatedUnderFilter(container)).toEqual([]);
    unmount();

    // A traded mermaid keeps swimming, faded, without a filter around the swim.
    const { container: after } = renderAll([mermaid.id]);
    const swim = after.querySelector(`[data-testid="entity-${mermaid.id}"] .animate-mermaid-swim`);
    expect(swim).toBeTruthy();
    expect(swim.innerHTML).toContain('grayscale');
    expect(animatedUnderFilter(after)).toEqual([]);
  });

  it('hands the swim of a fish to the browser on maps measured in % of their height', () => {
    vi.useFakeTimers({ now: 1_700_000_000_500 });
    const animations = [];
    window.HTMLElement.prototype.animate = vi.fn(function (keyframes) {
      const anim = { currentTime: 0, cancel: vi.fn(), effect: { setKeyframes: vi.fn() }, keyframes };
      animations.push(anim);
      return anim;
    });
    let mapHeight = 3000;
    // happy-dom has no layout: the sprite's map is its parent, of the given height.
    Object.defineProperty(window.HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get() {
        return this.parentElement;
      }
    });
    vi.spyOn(window.HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => mapHeight);
    const observers = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(cb) { this.cb = cb; observers.push(this); }
      observe() {}
      disconnect() { this.disconnected = true; }
    });

    const fish = {
      id: 'f1', type: 'fish', y: 30, startX: -10, endX: 110, startY: 30, endY: 60, isRight: true,
      speed: 10, spawnTime: 1_700_000_000_000
    };
    const { unmount } = render(
      <div>
        <SchoolFishSprite
          fish={fish}
          level={LEVEL}
          heroPos={{ x: 0, y: 0 }}
          isTransformed={false}
          emoji="🐟"
          toCssX={(x) => x}
          toCssY={(y) => y}
          useIsotropic={false}
          onClick={() => {}}
        />
      </div>
    );
    expect(animations).toHaveLength(1);
    const sprite = screen.getByTestId('school-fish-fish');
    const startTop = parseFloat(sprite.style.top);
    const last = animations[0].keyframes.at(-1);
    const end = getSchoolFishPosition(fish, fish.spawnTime + 10_000);
    expect(last.transform).toBe(
      `translate3d(${end.x.toFixed(2)}cqw, calc(-50% + ${(((end.y - startTop) / 100) * 3000).toFixed(2)}px), 0)`
    );

    // The map grows (rotation, resized window): the path is re-expressed in the new pixels.
    mapHeight = 2000;
    observers[0].cb();
    const resized = animations[0].effect.setKeyframes.mock.calls[0][0].at(-1);
    expect(resized.transform).toContain(`${(((end.y - startTop) / 100) * 2000).toFixed(2)}px`);

    // No frame loop: the fish only ticks on a slow timer for facing, glow and expiry.
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    act(() => vi.advanceTimersByTime(500));
    expect(raf).not.toHaveBeenCalled();
    unmount();
    expect(animations[0].cancel).toHaveBeenCalled();
    expect(observers[0].disconnected).toBe(true);
    vi.unstubAllGlobals();
  });

  it('re-renders for moving lanternfish only when the entities they light change', () => {
    const entities = [
      { id: 'a', x: 20, y: 40 },
      { id: 'b', x: 80, y: 40 }
    ];
    const near = (ent, dx) => [{ x: ent.x + dx, y: ent.y }];
    expect(getWildLitEntityKey(LEVEL, entities, [])).toBe('');
    expect(getWildLitEntityKey(LEVEL, entities, near(entities[0], 1))).toBe('a');
    expect(getWildLitEntityKey(LEVEL, entities, near(entities[0], 2))).toBe('a');
    expect(getWildLitEntityKey(LEVEL, entities, near(entities[0], LANTERNFISH_WILD_LIGHT_RADIUS + 1))).toBe('');
    expect(getWildLitEntityKey(LEVEL, entities, [...near(entities[0], 0), ...near(entities[1], 0)])).toBe('a|b');

    // The key decides exactly what murky water shows for every entity it can hide.
    const hero = { x: 50, y: 95 };
    for (const dx of [0, 3, LANTERNFISH_WILD_LIGHT_RADIUS - 0.5, LANTERNFISH_WILD_LIGHT_RADIUS + 0.5]) {
      const lights = near(entities[0], dx);
      const hidden = isEntityMurkyFar(LEVEL, entities[0], entities[0], hero, { wildLightSources: lights });
      expect(hidden).toBe(!getWildLitEntityKey(LEVEL, entities, lights).includes('a'));
    }
  });
});

describe('React root', () => {
  it('does not subscribe to CSS animation events, which wake the main thread at every loop', () => {
    const container = document.createElement('div');
    const added = vi.spyOn(Object.getPrototypeOf(container), 'addEventListener');
    const result = createRootIgnoringAnimationEvents(container, (el) => {
      for (const type of ['click', 'animationstart', 'animationiteration', 'animationend', 'transitionend']) {
        el.addEventListener(type, () => {});
      }
      return 'root';
    });
    expect(result).toBe('root');
    expect(added.mock.calls.map(([type]) => type)).toEqual(['click', 'transitionend']);
    expect(Object.prototype.hasOwnProperty.call(container, 'addEventListener')).toBe(false);
    expect([...IGNORED_ROOT_EVENTS].every((type) => type.startsWith('animation'))).toBe(true);
  });

  it('has no component that handles animation events, which the root no longer receives', () => {
    const HANDLER = /onAnimation(Start|Iteration|End)\s*[=:]/;
    const offenders = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx|jsx|ts)$/.test(entry.name) && HANDLER.test(fs.readFileSync(full, 'utf8'))) {
          offenders.push(full);
        }
      }
    };
    walk(path.resolve(__dirname, '../src'));
    for (const file of ['../index.tsx', '../main.tsx']) {
      if (HANDLER.test(fs.readFileSync(path.resolve(__dirname, file), 'utf8'))) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
