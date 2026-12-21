import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { BucketShuffleGame } from '../src/levels/sweet_alien_planet/BucketShuffleGame.tsx';
import {
  findTargetFinalSlot,
  generateShuffleRound
} from '../src/levels/sweet_alien_planet/bucketShuffleLogic.ts';

describe('BucketShuffleGame — UI flow', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('runs peek → mix → pick → reveal and scores a correct pick', () => {
    vi.useFakeTimers();
    const round = generateShuffleRound('easy', 0, 'ui-bucket-1');
    const winningSlot = findTargetFinalSlot(round);

    render(
      <BucketShuffleGame
        initialDifficulty="easy"
        initialSeed="ui-bucket-1"
        swapDurationOverrideMs={50}
      />
    );

    expect(screen.getByTestId('bucket-score').textContent).toContain('0/2');
    fireEvent.click(screen.getByTestId('bucket-mix-btn'));

    act(() => {
      vi.runAllTimers();
    });

    // Find the bucket now sitting in winningSlot
    const buckets = round.buckets.map((b) => screen.getByTestId(`bucket-${b.id}`));
    const winner = buckets.find((el) => Number(el.getAttribute('data-slot')) === winningSlot);
    expect(winner).toBeTruthy();

    fireEvent.click(winner);
    expect(screen.getByTestId('bucket-score').textContent).toContain('1/2');
    expect(screen.getByTestId('bucket-next-btn')).toBeTruthy();
  });

  it('switches difficulty presets cleanly', () => {
    render(<BucketShuffleGame initialDifficulty="easy" initialSeed="diff-check" />);
    fireEvent.click(screen.getByTestId('bucket-diff-expert'));
    expect(screen.getByTestId('bucket-score').textContent).toContain('0/4');
  });
});
