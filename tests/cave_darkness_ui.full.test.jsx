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

/** A 2D context that records which fills and images were drawn, and inside which clip outline. */
function fakeContext(canvas, log) {
  const saved = [];
  let path = [];
  let clip = null;
  return {
    canvas,
    setTransform() {}, clearRect() {}, closePath() {},
    beginPath() { path = []; },
    moveTo(x, y) { path.push(`${x},${y}`); },
    lineTo(x, y) { path.push(`${x},${y}`); },
    save() { saved.push(clip); },
    restore() { clip = saved.pop(); },
    clip() { clip = path.join(' '); },
    fillRect() { log.push({ rect: this.fillStyle, clip }); },
    fill() { log.push({ fill: path.join(' '), style: this.fillStyle, mode: this.globalCompositeOperation, clip }); },
    drawImage() { log.push({ image: this.globalCompositeOperation, alpha: this.globalAlpha, clip }); },
    createRadialGradient(x, y, r0) {
      log.push({ x, y, r0, clip });
      return { addColorStop() {} };
    }
  };
}

function recordDrawing() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  const log = [];
  const contexts = new WeakMap();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    if (!contexts.has(this)) contexts.set(this, fakeContext(this, log));
    return contexts.get(this);
  });
  return log;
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
    const log = recordDrawing();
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

  describe('in a sunken ship', () => {
    const outline = '30,30 70,30 70,70 30,70';
    const stern = '30,30 40,30 40,40';
    const seen = '50,50 60,50 60,60';
    const spirit = { id: 'spirit', x: 60, y: 60, radius: 10, ambientColor: '#67e8f9', polygon: [{ x: 55, y: 55 }, { x: 65, y: 55 }, { x: 60, y: 65 }] };
    const wreck = {
      ...props,
      darknessMode: 'fog',
      exploredPolygons: [seen],
      extraLightPolygons: [spirit],
      hull: { polygon: outline, outsideDarkness: 0.1, litAreas: [{ points: stern, darkness: 0.0625 }] },
      lighting: { ...props.lighting, darknessOpacity: 0.8, flickerIntensity: 0 }
    };

    it('is dark inside its outline only, with daylight in the stern and dim seen ground', () => {
      const log = recordDrawing();
      render(<CaveDarkness {...wreck} />);
      vi.advanceTimersByTime(50);
      expect(log.filter(e => e.rect).map(e => [e.rect, e.clip])).toEqual([
        ['rgba(8,6,4,0.0800)', null],
        ['rgba(8,6,4,0.8000)', outline]
      ]);
      // Four copies that each take half: 0.0625 of the darkness is left.
      const daylight = log.filter(e => e.fill === stern);
      expect(daylight).toHaveLength(4);
      expect(daylight.every(e => e.style === 'rgba(0,0,0,0.5000)' && e.mode === 'destination-out' && e.clip === outline)).toBe(true);
      expect(log.filter(e => e.fill === seen)).toHaveLength(1);
      expect(log.some(e => e.image === 'source-over' && Math.abs(e.alpha - 0.8 * 0.56) < 1e-9 && e.clip === outline)).toBe(true);
    });

    it('lets no light cut the darkness outside, while the glow the hero carries reaches the open water', () => {
      const log = recordDrawing();
      render(<CaveDarkness {...wreck} />);
      vi.advanceTimersByTime(50);
      const cuts = log.filter(e => e.image === 'destination-out');
      expect(cuts.length).toBeGreaterThan(0);
      expect(cuts.every(e => e.clip === outline)).toBe(true);
      const tints = log.filter(e => e.fill && e.clip !== outline);
      expect(log.some(e => e.fill === '55,55 65,55 60,65' && e.clip === outline)).toBe(true);
      expect(tints.length).toBeGreaterThan(0);
    });

    it('rests while nothing moves, and does not repaint the still parts while the light glides', () => {
      const log = recordDrawing();
      const { rerender } = render(<CaveDarkness {...wreck} />);
      vi.advanceTimersByTime(50);
      log.length = 0;
      vi.advanceTimersByTime(1000);
      expect(log).toEqual([]);

      rerender(<CaveDarkness {...wreck} heroPos={{ x: 60, y: 20 }} />);
      vi.advanceTimersByTime(1000);
      expect(log.filter(e => e.r0 === 0).length).toBeGreaterThan(4);
      expect(log.filter(e => e.rect || e.fill === stern || e.fill === seen)).toEqual([]);
    });
  });

  it('forgets, dims or keeps clear the ground that was seen, depending on the mode', () => {
    const seen = '10,10 30,10 30,30 10,30';
    const dimmed = mode => {
      const log = recordDrawing();
      render(<CaveDarkness {...props} exploredPolygons={[seen]} darknessMode={mode} />);
      vi.advanceTimersByTime(20);
      cleanup();
      vi.restoreAllMocks();
      return [log.some(e => e.fill === seen), log.some(e => e.image && Math.abs(e.alpha - 0.95 * 0.56) < 1e-9)];
    };
    expect(dimmed('darkness')).toEqual([false, false]);
    expect(dimmed('fog')).toEqual([true, true]);
    expect(dimmed('revealed')).toEqual([true, false]);
  });

  it('renders without a canvas context and covers the extra depth below the last screen', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<CaveDarkness {...props} bottomExtensionUnits={20} darknessMode="fog" />);
    const overlay = screen.getByTestId('cave-darkness-overlay');
    expect(overlay.style.height).toBe('120%');
    expect(overlay.getAttribute('data-darkness-mode')).toBe('fog');
  });
});
