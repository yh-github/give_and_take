// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import { createRNG } from '../src/logic/rng.js';
import { buildTestSlotLayout, rasterizeSlotGrid } from '../src/levels/deep_cave/slotGrid.js';
import { ChasmSVG, DeepCaveBackground } from '../src/levels/deep_cave/components.jsx';

describe('Deep Cave geometry rendering', () => {
  it('renders DeepCaveBackground and ChasmSVG cleanly in intact and bridged states', () => {
    const rng = createRNG('svg-render');
    const slots = buildTestSlotLayout(3, rng);
    const geo = rasterizeSlotGrid(slots, 3, {}, rng);
    geo.campPos = { x: 50, y: 28 };

    const { container: bgContainer } = render(<DeepCaveBackground geometry={geo} />);
    const paths = bgContainer.querySelectorAll('path');
    expect(paths.length).toBeGreaterThanOrEqual(2);

    const { container: chasmIntact } = render(<ChasmSVG isDefeated={false} orientation="horizontal" />);
    expect(chasmIntact.querySelectorAll('rect').length).toBe(0);

    const { container: chasmIntactVert } = render(<ChasmSVG isDefeated={false} orientation="vertical" isAlerting={true} />);
    expect(chasmIntactVert.querySelectorAll('rect').length).toBe(0);
    expect(chasmIntactVert.querySelectorAll('.animate-shake').length).toBe(0);
    expect(chasmIntactVert.querySelectorAll('.animate-pebble-fall').length).toBeGreaterThan(0);

    const { container: chasmBridged } = render(<ChasmSVG isDefeated={true} orientation="vertical" isBridging={true} />);
    expect(chasmBridged.querySelectorAll('rect').length).toBeGreaterThan(0);
    expect(chasmBridged.querySelectorAll('.animate-bridge-plank').length).toBeGreaterThan(0);

    const { container: chasmBridgedHoriz } = render(<ChasmSVG isDefeated={true} orientation="horizontal" />);
    expect(chasmBridgedHoriz.querySelectorAll('rect').length).toBeGreaterThan(0);
  });
});
