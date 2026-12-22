// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import GameInstance from '../src/components/GameInstance.tsx';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import { BOAT_SPAWN_INTERVAL_MS } from '../src/constants.ts';
import { makeFrozenSavePayload } from './fixtures/puzzleFixtures.ts';
import { useEngineParity } from './helpers/engineParity.js';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});
useEngineParity();

describe('Under the Sea roaming boats', () => {
  it('spawn on their own schedule, however often the game re-renders', () => {
    vi.useFakeTimers();
    const { container } = render(
      <GameInstance
        level={LEVEL_REGISTRY.underwater}
        targetSteps={5}
        numDiggers={0}
        savedState={makeFrozenSavePayload('underwater')}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        lang="en"
        setLang={() => {}}
      />
    );
    const boatNodes = new Set();
    let mostAtOnce = 0;
    const elapsedMs = 20000;
    // Fish spawn (and re-render the game) every 1.6 s, far more often than boats do.
    for (let t = 0; t < elapsedMs; t += 200) {
      act(() => { vi.advanceTimersByTime(200); });
      const boats = container.querySelectorAll('[data-testid^="roaming-boat-"]');
      boats.forEach(b => boatNodes.add(b));
      mostAtOnce = Math.max(mostAtOnce, boats.length);
    }
    // One 400 ms after the start, then one per interval; each stays 20 s.
    const expected = 1 + Math.floor(elapsedMs / BOAT_SPAWN_INTERVAL_MS);
    expect(boatNodes.size).toBe(expected);
    expect(mostAtOnce).toBe(expected);
  });
});
