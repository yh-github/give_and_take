// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import GameInstance from '../src/components/GameInstance.tsx';
import { UNDERGROUND_PRESETS } from '../src/levels/cave_shared/presets.ts';
import { generateUndergroundPuzzle } from '../src/levels/underground/generator.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import { MAX_AIR } from '../src/constants.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';
import { useEngineParity } from './helpers/engineParity.js';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});
useEngineParity();

const step = async (ms, chunk = 100) => {
  for (let t = 0; t < ms; t += chunk) {
    await act(async () => {
      vi.advanceTimersByTime(Math.min(chunk, ms - t));
    });
  }
};

const undo = async () => {
  const button = screen.getByTitle('Undo');
  expect(button.disabled).toBe(false);
  await act(async () => {
    fireEvent.click(button);
  });
};

describe('Undo does not strand short-lived effects', () => {
  it('lets the air bubbles of an undone swim finish and leave the page', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const level = LEVEL_REGISTRY.underwater;
    render(
      <GameInstance
        level={level}
        targetSteps={5}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={createSavePayload({
          levelId: 'underwater',
          targetSteps: 5,
          numDiggers: 0,
          puzzle: loadFrozenPuzzle('underwater'),
          inventory: [],
          air: MAX_AIR,
          pathHistory: [{ x: 50, y: 26, zone: 1 }]
        })}
        lang="en"
        setLang={() => {}}
      />
    );
    const heroContainer = screen.getByText('🤿').closest('[class*="transform"]');
    const innerMap = heroContainer.parentElement;
    vi.spyOn(innerMap, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: 400, height: 1000, right: 400, bottom: 1000, x: 0, y: 0, toJSON: () => {}
    });

    await act(async () => {
      fireEvent.click(innerMap, { clientX: 200, clientY: 380 });
    });
    expect(screen.getAllByTestId('hero-bubble-burst').length).toBeGreaterThan(0);

    // Undo as soon as the swim ends, while the bubbles are still rising.
    await step(1200);
    await undo();
    await step(2000);
    expect(screen.queryAllByTestId('hero-bubble-burst')).toEqual([]);
  });

  it('does not leave a restored rock segment drawn as breaking', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const level = LEVEL_REGISTRY.underground;
    const puzzle = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.normal, null, 'ug-preset-1');
    const rock = puzzle.puzzleEntities.find((e) => e.isGatekeeper && e.rockSegments?.some((s) => !s.reward));
    const plainSeg = rock.rockSegments.find((s) => !s.reward);
    const { container } = render(
      <GameInstance
        level={level}
        targetSteps={puzzle.settings.targetSteps}
        numDiggers={puzzle.settings.numDiggers}
        deepCaveSettings={puzzle.settings}
        savedState={{
          levelId: 'underground',
          targetSteps: puzzle.settings.targetSteps,
          numDiggers: puzzle.settings.numDiggers,
          settings: puzzle.settings,
          puzzle,
          inventory: ['pickaxe'],
          unlockedZones: [1, 2, 3, 4, 5, 6],
          defeated: [],
          pathHistory: [{ x: rock.x, y: rock.y - 4, zone: rock.zone }]
        }}
        lang="en"
      />
    );
    await step(500);

    const segment = () => screen.getByTestId(`rock-seg-${rock.id}-${plainSeg.index}`);
    const pickaxe = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.includes('⛏️'));
    await act(async () => {
      fireEvent.click(pickaxe);
    });
    await act(async () => {
      fireEvent.click(segment());
    });
    // The hero strikes on arrival.
    for (let i = 0; i < 20 && !segment().getAttribute('class').includes('animate-hit-spark'); i++) await step(50);
    expect(segment().getAttribute('class')).toContain('animate-hit-spark');

    // The swing ends (and undo unlocks) before the spark does.
    await step(600);
    await undo();
    await step(1500);
    expect(segment().getAttribute('data-segment-broken')).toBe('false');
    expect(segment().getAttribute('class')).not.toContain('animate-hit-spark');
  });
});

describe('Alerts', () => {
  it('keeps the hero drowning until the modal when a failed trade spends the last air', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { container } = render(
      <GameInstance
        level={LEVEL_REGISTRY.underwater}
        targetSteps={5}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={createSavePayload({
          levelId: 'underwater',
          targetSteps: 5,
          numDiggers: 0,
          puzzle: loadFrozenPuzzle('underwater'),
          inventory: ['boot'],
          air: 1,
          pathHistory: [{ x: 50, y: 26, zone: 1 }]
        })}
        lang="en"
        setLang={() => {}}
      />
    );
    const boot = container.querySelector('[data-sprite-id="boot"]').closest('button');
    await act(async () => {
      fireEvent.click(boot);
    });
    // The first mermaid wants a locket: the trade fails, the hero gets angry looks and runs out of air.
    await act(async () => {
      fireEvent.click(screen.getByTestId('entity-mermaid_1'));
    });
    expect(container.querySelector('.animate-drown-limp')).toBeTruthy();
    // The mermaid's alert ends at 600 ms; the out-of-air modal opens at 750 ms.
    await step(700, 50);
    expect(container.querySelector('.animate-drown-limp')).toBeTruthy();
    await step(200, 50);
    expect(screen.getByTestId('out-of-air-modal')).toBeDefined();
  });
});

