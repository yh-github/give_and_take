// @vitest-environment happy-dom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { ChasmSVG } from '../src/levels/cave_shared/components.tsx';

afterEach(cleanup);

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

describe('Cave chasm rendering performance', () => {
  for (const orientation of ['horizontal', 'vertical']) {
    it(`runs the idle ${orientation} chasm glow and mist off the main thread`, () => {
      const { container } = render(<ChasmSVG orientation={orientation} seed="perf" />);
      expect(animatedSvgChildren(container)).toEqual([]);
      expect(animatedUnderFilter(container)).toEqual([]);
      expect(container.querySelectorAll('.animate-chasm-fissure')).toHaveLength(1);
      expect(container.querySelectorAll('[data-testid="chasm-mist"].animate-chasm-mist')).toHaveLength(4);
      // The drop shadow is still drawn, from a static shadow-only copy.
      const shadowCopy = container.querySelector('[aria-hidden="true"][style*="filter"]');
      expect(shadowCopy).toBeTruthy();
      expect(shadowCopy.querySelector('[class*="animate-"]')).toBeNull();
      const filterId = shadowCopy.style.filter.match(/url\(["']?#([^"')]+)/)[1];
      expect(container.querySelector(`filter[id="${filterId}"] feGaussianBlur`)).toBeTruthy();
    });
  }

  it('keeps the brief alert and bridging effects the only SVG-child animations', () => {
    const { container } = render(<ChasmSVG orientation="horizontal" isAlerting isDefeated isBridging />);
    const allowed = /animate-(pebble-fall|bridge-rope|bridge-plank)/;
    expect(animatedSvgChildren(container).filter((c) => !allowed.test(c))).toEqual([]);
    // These last under a second, and their shadows move with them as before.
    expect(animatedUnderFilter(container).filter((c) => !allowed.test(c))).toEqual([]);
  });

  it('pauses the chasm loops while the chasm is hidden in the dark, and hints them to the GPU', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../src/animations.css'), 'utf8');
    expect(css).toMatch(/\.invisible \.animate-chasm-mist,\s*\.invisible \.animate-chasm-fissure\s*\{\s*animation-play-state: paused;/);
    expect(css).toMatch(/\.animate-chasm-mist \{[^}]*will-change: transform, opacity;/);
    expect(css).toMatch(/\.animate-chasm-fissure \{[^}]*will-change: opacity;/);
    // The mist keyframes move a 2-unit box by its own height, so they must not use px.
    const mist = css.match(/@keyframes chasmMistRise \{[\s\S]*?\n\}/)[0];
    expect(mist).not.toMatch(/translateY\(-?\d+px\)/);
  });
});
