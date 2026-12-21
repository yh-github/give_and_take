// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import App from '../index.jsx';
import { makeFrozenSavePayload } from './fixtures/puzzleFixtures.ts';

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
