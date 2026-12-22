// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import CaveDarkness from '../src/levels/cave_shared/CaveDarkness.tsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A 2D context that records which fills and images were drawn. */
function fakeContext(canvas, log) {
  return {
    canvas,
    setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fillRect() {},
    fill() { log.push('fill'); },
    drawImage() { log.push('image'); },
    createRadialGradient(x, y, r0) {
      log.push({ x, y, r0 });
      return { addColorStop() {} };
    }
  };
}

const wall = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
const props = {
  heroPos: { x: 20, y: 20 },
  heroGlideMs: 400,
  heroGlideEase: { startSlope: 1, endSlope: 1 },
  segments: [wall(0, 0, 100, 0), wall(100, 0, 100, 100), wall(100, 100, 0, 100), wall(0, 100, 0, 0)],
  worldWidth: 100,
  worldHeight: 100,
  yScale: 1,
  lighting: {
    radius: 40, blur: 0.45, darknessColor: '#080604', darknessOpacity: 0.95,
    ambientColor: '#ffaa3c', ambientOpacity: 0.06, flickerIntensity: 1
  }
};

describe('CaveDarkness', () => {
  it('glides the torch with the hero instead of jumping, and stops drawing when unmounted', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const log = [];
    const contexts = new WeakMap();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
      if (!contexts.has(this)) contexts.set(this, fakeContext(this, log));
      return contexts.get(this);
    });
    const torchX = () => log.filter(e => e.r0 === 0).at(-1).x;

    const { rerender, unmount } = render(<CaveDarkness {...props} />);
    vi.advanceTimersByTime(50);
    expect(torchX()).toBe(20);

    rerender(<CaveDarkness {...props} heroPos={{ x: 60, y: 20 }} />);
    vi.advanceTimersByTime(200);
    expect(torchX()).toBeGreaterThan(30);
    expect(torchX()).toBeLessThan(50);
    vi.advanceTimersByTime(300);
    expect(torchX()).toBe(60);

    // At rest the flame still flickers, at a slower beat.
    log.length = 0;
    vi.advanceTimersByTime(500);
    expect(log.length).toBeGreaterThan(0);

    unmount();
    log.length = 0;
    vi.advanceTimersByTime(500);
    expect(log).toEqual([]);
  });

  it('renders without a canvas context and covers the extra depth below the last screen', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<CaveDarkness {...props} bottomExtensionUnits={20} darknessMode="fog" />);
    const overlay = screen.getByTestId('cave-darkness-overlay');
    expect(overlay.style.height).toBe('120%');
    expect(overlay.getAttribute('data-darkness-mode')).toBe('fog');
  });
});
