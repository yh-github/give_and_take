// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import GameInstance from '../src/components/GameInstance.tsx';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import STRINGS from '../src/strings.ts';

vi.mock('../src/logic/generator.ts', async importOriginal => ({
  ...(await importOriginal()),
  generateLevelPuzzle: () => {
    throw new Error('failed engine replay certification');
  }
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a puzzle that fails its replay certification', () => {
  it('shows the generation-failed screen instead of crashing the game', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      <GameInstance
        level={LEVEL_REGISTRY.home_village}
        targetSteps={5}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        lang="en"
        setLang={() => {}}
      />
    );
    expect(container.textContent).toContain(STRINGS.en.genFailedTitle);
    expect(logged).toHaveBeenCalled();
  });
});
