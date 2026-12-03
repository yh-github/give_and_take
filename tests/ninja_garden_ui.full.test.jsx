// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import STRINGS from '../src/strings.ts';

describe('Ninja Stone Garden UI Flow', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('renders the courtyard, toggles Lantern to Moonlight, catches a ninja, and lines them up', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const level = LEVEL_REGISTRY.ninja_garden;

    render(
      <GameInstance
        level={level}
        targetSteps={3}
        numDiggers={1}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        lang="en"
        setLang={() => {}}
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(100);
    });

    expect(screen.getByTestId('ninja-garden-hud')).toBeTruthy();
    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('0/3');

    // Toggle Lantern OFF -> Moonlight mode
    fireEvent.click(screen.getByTestId('ninja-lantern-toggle'));
    expect(screen.getByTestId('ninja-lantern-toggle').textContent).toContain('Moonlight');

    // Catch ninja_1 (Easy mode requires 1 adapt move, which clicking in darkness supplies)
    const hiddenNinja = screen.getByTestId('hidden-ninja-ninja_1');
    await act(async () => {
      fireEvent.click(hiddenNinja);
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByTestId('ninja-progress-badge').textContent).toContain('1/3');
    expect(screen.getByTestId('revealed-ninja-ninja_1')).toBeTruthy();
    expect(screen.getByTestId('inventory-backpack-dock').textContent).toContain('🪨');
  });
});
