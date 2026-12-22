import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { RiverPreviewHarness } from '../src/levels/home_village/RiverPreviewHarness.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('river preview', () => {
  it('shows still water when the browser has no WebGL2', () => {
    vi.spyOn(window.HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<RiverPreviewHarness />);
    expect(screen.getByTestId('river-water-still').querySelectorAll('polygon').length).toBe(3);
    expect(screen.queryByTestId('river-water')).toBeNull();
  });
});
