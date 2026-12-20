// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import App from '../index.jsx';
import { makeFrozenSavePayload } from './fixtures/puzzleFixtures.ts';
import {
  MIN_ZOOM,
  MAX_ZOOM,
  DEFAULT_ZOOM_STATE,
  clampPan,
  computePinchZoom,
  computeZoomAtPoint,
} from '../src/logic/zoom.ts';

describe('Zoom math helpers', () => {
  it('clamps pan to keep the zoomed map within viewport bounds', () => {
    expect(clampPan({ x: 50, y: 50 }, 1, 400, 800)).toEqual({ x: 0, y: 0 });
    expect(clampPan({ x: 20, y: -100 }, 2, 400, 800)).toEqual({ x: 0, y: -100 });
    expect(clampPan({ x: -500, y: -900 }, 2, 400, 800)).toEqual({ x: -400, y: -800 });
  });

  it('zooms in toward cursor and clamps at MAX_ZOOM and MIN_ZOOM', () => {
    const first = computeZoomAtPoint({
      zoom: 1,
      pan: { x: 0, y: 0 },
      deltaY: -100,
      cursorX: 200,
      cursorY: 400,
      width: 400,
      height: 800,
    });
    expect(first.zoom).toBeGreaterThan(1);
    expect(first.zoom).toBeLessThanOrEqual(MAX_ZOOM);
    // Anchored at center (200, 400): pan should be negative half of extra size
    expect(first.pan.x).toBeCloseTo(200 - 200 * first.zoom, 5);
    expect(first.pan.y).toBeCloseTo(400 - 400 * first.zoom, 5);

    // Zooming out from near 1x snaps cleanly back to DEFAULT_ZOOM_STATE
    const backOut = computeZoomAtPoint({
      zoom: 1.01,
      pan: { x: -2, y: -4 },
      deltaY: 100,
      cursorX: 200,
      cursorY: 400,
      width: 400,
      height: 800,
    });
    expect(backOut).toEqual(DEFAULT_ZOOM_STATE);

    // Zooming way in clamps to MAX_ZOOM
    let state = DEFAULT_ZOOM_STATE;
    for (let i = 0; i < 20; i++) {
      state = computeZoomAtPoint({
        ...state,
        deltaY: -200,
        cursorX: 100,
        cursorY: 200,
        width: 400,
        height: 800,
      });
    }
    expect(state.zoom).toBe(MAX_ZOOM);
    expect(MIN_ZOOM).toBe(1);
  });

  it('computes two-finger pinch zoom and pan anchored at the pinch midpoint', () => {
    const zoomed = computePinchZoom({
      zoom: 1,
      pan: { x: 0, y: 0 },
      prevDist: 100,
      nextDist: 200,
      prevMidX: 200,
      prevMidY: 400,
      nextMidX: 200,
      nextMidY: 400,
      width: 400,
      height: 800,
    });
    expect(zoomed.zoom).toBe(2);
    expect(zoomed.pan).toEqual({ x: -200, y: -400 });

    // Pinching back in near 1x snaps cleanly to DEFAULT_ZOOM_STATE
    const reset = computePinchZoom({
      zoom: 1.1,
      pan: { x: -10, y: -20 },
      prevDist: 110,
      nextDist: 101,
      prevMidX: 200,
      prevMidY: 400,
      nextMidX: 200,
      nextMidY: 400,
      width: 400,
      height: 800,
    });
    expect(reset).toEqual(DEFAULT_ZOOM_STATE);
  });
});

describe('GameInstance mouse wheel zoom', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('zooms in on mouse wheel up, shows reset button, and resets on click or wheel down', async () => {
    render(<App initialSavedState={makeFrozenSavePayload('underground')} />);
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    const zoomViewport = screen.getByTestId('zoom-viewport');
    const zoomTransform = screen.getByTestId('zoom-transform');
    vi.spyOn(zoomViewport, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 400,
      bottom: 800,
      width: 400,
      height: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    expect(zoomTransform.style.transform).toBe('');
    expect(screen.queryByTestId('zoom-reset-button')).toBeNull();

    // Wheel up (negative deltaY) zooms in
    await act(async () => {
      zoomViewport.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -120,
          clientX: 200,
          clientY: 400,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    expect(zoomTransform.style.transform).toContain('scale(');
    const resetBtn = screen.getByTestId('zoom-reset-button');
    expect(resetBtn).toBeDefined();

    // Clicking reset button returns zoom to 1x
    await act(async () => {
      fireEvent.click(resetBtn);
    });

    expect(zoomTransform.style.transform).toBe('');
    expect(screen.queryByTestId('zoom-reset-button')).toBeNull();

    // Zoom in again, then wheel down to zoom out back to 1x
    await act(async () => {
      zoomViewport.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -100,
          clientX: 100,
          clientY: 200,
          bubbles: true,
          cancelable: true,
        })
      );
    });
    expect(screen.getByTestId('zoom-reset-button')).toBeDefined();

    await act(async () => {
      zoomViewport.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: 120,
          clientX: 100,
          clientY: 200,
          bubbles: true,
          cancelable: true,
        })
      );
    });
    expect(zoomTransform.style.transform).toBe('');
    expect(screen.queryByTestId('zoom-reset-button')).toBeNull();
  });
});
