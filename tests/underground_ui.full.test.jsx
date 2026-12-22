// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.js';
import STRINGS from '../src/strings.js';
import { UNDERGROUND_PRESETS } from '../src/levels/cave_shared/presets.js';
import { generateUndergroundPuzzle } from '../src/levels/underground/generator.js';
import { CAVE_WALL_VERTICES } from '../src/levels/underground/components.jsx';
import { getSegmentedRockSegmentCenter } from '../src/logic/visibility.js';
import { GameInstance } from '../src/components/GameInstance.jsx';

const step = async (ms, chunk = 50) => {
  for (let t = 0; t < ms; t += chunk) {
    await act(async () => {
      vi.advanceTimersByTime(Math.min(chunk, ms - t));
    });
  }
};

/** Lets the hero walk until `seen()`: what a click does shows when the hero arrives. */
const walkUntil = async (seen, maxMs = 2000) => {
  for (let t = 0; t < maxMs && !seen(); t += 50) await step(50);
};

describe('Underground Cave Extended UI & Stress Suite', () => {
  let cachedNormalPuzzle = null;
  const getSharedNormalPuzzle = () => {
    if (!cachedNormalPuzzle) {
      cachedNormalPuzzle = generateUndergroundPuzzle(
        LEVEL_REGISTRY.underground,
        UNDERGROUND_PRESETS.normal,
        null,
        'ug-preset-1'
      );
    }
    return structuredClone(cachedNormalPuzzle);
  };

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('generates reliable max-knob targetSteps = 12 underground puzzle', () => {
    const level = LEVEL_REGISTRY.underground;
    const max12 = generateUndergroundPuzzle(level, 12, 3, 'ug-max-12');
    expect(max12).not.toBeNull();
    expect(max12.steps).toBeGreaterThanOrEqual(12);
  });

  it('renders 0 braziers, endless bottom rocks, simple DOWN exit without glow or deep_cave jump, and breaks 2-row Vault exit', async () => {
    const level = LEVEL_REGISTRY.underground;
    const puzzle = getSharedNormalPuzzle();
    const onGenerateNew = vi.fn();

    // Start in Zone 8 with 4 pickaxes in front of 2 consecutive Vault rock rows
    const savedState = {
      levelId: 'underground',
      targetSteps: puzzle.settings.targetSteps,
      numDiggers: puzzle.settings.numDiggers,
      settings: puzzle.settings,
      puzzle,
      inventory: ['pickaxe', 'pickaxe', 'pickaxe', 'pickaxe'],
      unlockedZones: [1, 2, 4, 6, 7, 8],
      defeated: ['rock_left_1', 'rock_left_2', 'rock_left_3', 'rock_final_1', 'rock_final_2'],
      pathHistory: [{ x: 68, y: 90.5, zone: 8 }]
    };

    const { container } = render(
      <GameInstance
        level={level}
        targetSteps={puzzle.settings.targetSteps}
        numDiggers={puzzle.settings.numDiggers}
        deepCaveSettings={puzzle.settings}
        onGenerateNew={onGenerateNew}
        savedState={savedState}
        lang="en"
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    // Upper mine renders zero braziers, unstretched muted HTML archeological urns/debris (outside <svg>), endless decorative bottom rocks, and clean non-glowing DOWN exit
    expect(container.querySelectorAll('[data-testid^="brazier-"]')).toHaveLength(0);
    const urnImg = container.querySelector('img[src="./sprites/broken_urn.png"]');
    const debrisImg = container.querySelector('img[src="./sprites/ruin_debris.png"]');
    expect(urnImg).not.toBeNull();
    expect(debrisImg).not.toBeNull();
    expect(urnImg.closest('svg')).toBeNull();
    expect(debrisImg.closest('svg')).toBeNull();

    const endlessRocks = screen.getByTestId('underground-endless-rocks');
    expect(endlessRocks.querySelectorAll('[data-endless-row]').length).toBeGreaterThanOrEqual(1);
    const diggableBottomRocks = puzzle.puzzleEntities.filter(e => e.id.startsWith('bottom_rock_'));
    expect(diggableBottomRocks.length).toBeGreaterThanOrEqual(5);
    expect(diggableBottomRocks.every(e => e.isExtraRock === true && !e.isGatekeeper && !e.reward)).toBe(true);

    const exitGraphic = screen.getByTestId('abyssal-exit');
    expect(exitGraphic.querySelector('.animate-pulse')).toBeNull();
    expect(exitGraphic.textContent).toContain('DOWN');

    // Break 2 adjacent segments on outer Vault row then 2 adjacent segments on inner Vault row
    for (const rowId of ['vault_rock_outer', 'vault_rock']) {
      for (const segIdx of [1, 2]) {
        const pickBtn = Array.from(container.querySelectorAll('button')).find(b => b.textContent.includes('⛏️'));
        expect(pickBtn).toBeDefined();
        await act(async () => {
          fireEvent.click(pickBtn);
        });
        const segEl = screen.getByTestId(`rock-seg-${rowId}-${segIdx}`);
        await act(async () => {
          fireEvent.click(segEl);
        });
        await step(1800);
        expect(screen.getByTestId(`rock-seg-${rowId}-${segIdx}`).getAttribute('data-segment-broken')).toBe('true');
        expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();
      }
    }

    // Click deep_cave_exit to win without auto-generating deep_cave (reserved for Campaign Mode)
    const exitEntity = screen.getByTestId('entity-deep_cave_exit');
    await act(async () => {
      fireEvent.click(exitEntity);
    });
    await step(2500);

    expect(screen.getByText(STRINGS.en.questComplete)).toBeDefined();
    expect(screen.queryByTestId('next-level-btn')).toBeNull();
    expect(onGenerateNew).not.toHaveBeenCalled();
    // About 3 s alone, but around 10 s when the whole suite runs in parallel.
  }, 20000);

  it('renders embedded gems inside rock segments and collects them when that segment is broken', async () => {
    const level = LEVEL_REGISTRY.underground;
    const basePuzzle = getSharedNormalPuzzle();
    const rockWithGem = basePuzzle.puzzleEntities.find(
      e => e.isGatekeeper && e.rockSegments?.some(s => Boolean(s.reward))
    );
    expect(rockWithGem).toBeDefined();
    const gemSeg = rockWithGem.rockSegments.find(s => Boolean(s.reward));
    const itemEmoji = level.items.find(i => i.id === gemSeg.reward)?.emoji || '💎';

    const { container } = render(
      <GameInstance
        level={level}
        targetSteps={basePuzzle.settings.targetSteps}
        numDiggers={basePuzzle.settings.numDiggers}
        deepCaveSettings={basePuzzle.settings}
        savedState={{
          levelId: 'underground',
          targetSteps: basePuzzle.settings.targetSteps,
          numDiggers: basePuzzle.settings.numDiggers,
          settings: basePuzzle.settings,
          puzzle: basePuzzle,
          inventory: ['pickaxe'],
          unlockedZones: [1, 2, 3, 4, 5, 6],
          defeated: [],
          pathHistory: [{ x: rockWithGem.x, y: rockWithGem.y - 4, zone: rockWithGem.zone }]
        }}
        lang="en"
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    // Embedded gem is visibly rendered inside that rock segment; rocks use clipped grain texture, no seam connectors, and overlap cleanly
    const gemMarker = screen.getByTestId(`rock-seg-gem-${rockWithGem.id}-${gemSeg.index}`);
    expect(gemMarker).toBeDefined();
    const rockEntityElPre = screen.getByTestId(`entity-${rockWithGem.id}`);
    expect(rockEntityElPre.querySelector('pattern[id^="stoneGrain-"]')).not.toBeNull();
    expect(rockEntityElPre.querySelector('clipPath[id^="rockClip-"]')).not.toBeNull();
    expect(rockEntityElPre.querySelector('[data-testid^="rock-seam-"]')).toBeNull();

    const segRanges = [0, 1, 2, 3].map(idx => {
      const segG = screen.getByTestId(`rock-seg-${rockWithGem.id}-${idx}`);
      const outlinePoly = Array.from(segG.querySelectorAll('polygon')).pop();
      const xs = (outlinePoly.getAttribute('points') || '')
        .trim()
        .split(/\s+/)
        .map(pt => Number(pt.split(',')[0]));
      return { minX: Math.min(...xs), maxX: Math.max(...xs) };
    });
    expect(segRanges[0].minX).toBeLessThanOrEqual(0);
    expect(segRanges[3].maxX).toBeGreaterThanOrEqual(160);
    for (let idx = 0; idx < 3; idx++) {
      expect(segRanges[idx].maxX).toBeGreaterThan(segRanges[idx + 1].minX);
    }

    // Inspecting a single rock segment without pickaxe selected reports `x1` (NOT `x2`/`x3`) and its segment reward
    const plainSeg = rockWithGem.rockSegments.find(s => !s.reward);
    expect(plainSeg).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByTestId(`rock-seg-${rockWithGem.id}-${plainSeg.index}`));
    });
    const rockEntityEl = screen.getByTestId(`entity-${rockWithGem.id}`);
    expect(rockEntityEl.textContent).toContain('x1');
    expect(rockEntityEl.textContent).not.toContain('x2');
    expect(rockEntityEl.textContent).not.toContain('x3');

    await act(async () => {
      fireEvent.click(screen.getByTestId(`rock-seg-${rockWithGem.id}-${gemSeg.index}`));
    });
    await step(1000);
    expect(rockEntityEl.textContent).toContain('x1');
    expect(rockEntityEl.querySelector(`[data-sprite-id="${gemSeg.reward}"]`)).toBeTruthy();

    const pickBtn = Array.from(container.querySelectorAll('button')).find(b => b.textContent.includes('⛏️'));
    expect(pickBtn).toBeDefined();
    await act(async () => {
      fireEvent.click(pickBtn);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`rock-seg-${rockWithGem.id}-${gemSeg.index}`));
    });
    await step(2000);

    expect(
      Array.from(container.querySelectorAll('button')).some(
        b =>
          b.textContent.includes(itemEmoji) ||
          Boolean(b.querySelector(`[data-sprite-id="${gemSeg.reward}"]`))
      )
    ).toBe(true);

    // Full-bag auto-drop: holding 2 pickaxes + 3 other unique items (4/4) still breaks embedded-gem segment and drops gem on floor
    cleanup();
    const fillerItems = ['crystal', 'bone', 'ring', 'gem', 'crown'].filter(id => id !== gemSeg.reward).slice(0, 3);
    const { container: fullContainer } = render(
      <GameInstance
        level={level}
        targetSteps={basePuzzle.settings.targetSteps}
        numDiggers={basePuzzle.settings.numDiggers}
        deepCaveSettings={basePuzzle.settings}
        savedState={{
          levelId: 'underground',
          targetSteps: basePuzzle.settings.targetSteps,
          numDiggers: basePuzzle.settings.numDiggers,
          settings: basePuzzle.settings,
          puzzle: basePuzzle,
          inventory: ['pickaxe', 'pickaxe', ...fillerItems],
          unlockedZones: [1, 2, 3, 4, 5, 6],
          defeated: [],
          pathHistory: [{ x: rockWithGem.x, y: rockWithGem.y - 4, zone: rockWithGem.zone }]
        }}
        lang="en"
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    const fullPickBtn = Array.from(fullContainer.querySelectorAll('button')).find(b => b.textContent.includes('⛏️'));
    expect(fullPickBtn).toBeDefined();
    await act(async () => {
      fireEvent.click(fullPickBtn);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`rock-seg-${rockWithGem.id}-${gemSeg.index}`));
    });
    await step(2000);

    expect(screen.getByTestId(`rock-seg-${rockWithGem.id}-${gemSeg.index}`).getAttribute('data-segment-broken')).toBe('true');
    const droppedGem = screen.getByTestId(`ground-item-${gemSeg.reward}`);
    expect(droppedGem).toBeDefined();
  });

  it('hides closed crate contents, re-closes crates without dust puff, and auto-drops crate loot on full bag', async () => {
    const level = LEVEL_REGISTRY.underground;
    const basePuzzle = getSharedNormalPuzzle();
    expect(basePuzzle).not.toBeNull();

    // Test 1: Zone 1 crates hide their contents when closed, open briefly without dust puff, and re-close
    const z1Empty = basePuzzle.puzzleEntities.find(e => e.zone === 1 && e.containerType === 'crate' && !e.reward);
    const z1Pick = basePuzzle.puzzleEntities.find(e => e.zone === 1 && e.containerType === 'crate' && e.reward === 'pickaxe');
    expect(z1Empty).toBeDefined();
    expect(z1Pick).toBeDefined();

    const { container } = render(
      <GameInstance
        level={level}
        targetSteps={basePuzzle.settings.targetSteps}
        numDiggers={basePuzzle.settings.numDiggers}
        deepCaveSettings={basePuzzle.settings}
        savedState={{
          levelId: 'underground',
          targetSteps: basePuzzle.settings.targetSteps,
          numDiggers: basePuzzle.settings.numDiggers,
          settings: basePuzzle.settings,
          puzzle: basePuzzle,
          inventory: ['crystal'], // room in bag (1/4)
          unlockedZones: [1],
          defeated: [],
          pathHistory: [{ x: 50, y: 8, zone: 1 }]
        }}
        lang="en"
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    const pickEl = screen.getByTestId(`entity-${z1Pick.id}`);
    const emptyEl = screen.getByTestId(`entity-${z1Empty.id}`);

    // Both crates are closed and MUST NOT spoil/display any pickaxe or revealed item
    expect(pickEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();
    expect(pickEl.textContent).not.toContain('⛏️');
    expect(pickEl.querySelector('[data-testid="crate-revealed-item"]')).toBeNull();
    expect(emptyEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();

    // Open empty crate: opens briefly with NO 💨 dust puff, then re-closes
    await act(async () => {
      fireEvent.click(emptyEl);
    });
    await walkUntil(() => emptyEl.querySelector('[data-crate-state="open_empty"]'));
    expect(emptyEl.querySelector('[data-crate-state="open_empty"]')).not.toBeNull();
    expect(container.textContent).not.toContain('💨');

    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(emptyEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();

    // Open filled pickaxe crate: adds pickaxes to inventory AND re-closes cleanly
    await act(async () => {
      fireEvent.click(pickEl);
    });
    await step(2400);
    expect(pickEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();
    expect(Array.from(container.querySelectorAll('button')).some(b => b.textContent.includes('⛏️'))).toBe(true);

    // Re-checking already-looted crate opens it empty briefly and re-closes with no dust puff
    await act(async () => {
      fireEvent.click(pickEl);
    });
    await walkUntil(() => pickEl.querySelector('[data-crate-state="open_empty"]'));
    expect(pickEl.querySelector('[data-crate-state="open_empty"]')).not.toBeNull();
    expect(container.textContent).not.toContain('💨');
    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(pickEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();

    cleanup();

    // Test 2: Clicking a closed item crate with a FULL backpack (4/4) opens & empties it, re-closes, and auto-drops loot onto the floor
    render(
      <GameInstance
        level={level}
        targetSteps={basePuzzle.settings.targetSteps}
        numDiggers={basePuzzle.settings.numDiggers}
        deepCaveSettings={basePuzzle.settings}
        savedState={{
          levelId: 'underground',
          targetSteps: basePuzzle.settings.targetSteps,
          numDiggers: basePuzzle.settings.numDiggers,
          settings: basePuzzle.settings,
          puzzle: basePuzzle,
          inventory: ['crystal', 'bone', 'gem', 'ring'], // 4/4 unique slots full
          unlockedZones: [1],
          defeated: [],
          pathHistory: [{ x: z1Pick.x, y: z1Pick.y, zone: 1 }]
        }}
        lang="en"
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    const pickElFull = screen.getByTestId(`entity-${z1Pick.id}`);
    expect(pickElFull.querySelector('[data-crate-state="closed"]')).not.toBeNull();

    await act(async () => {
      fireEvent.click(pickElFull);
      vi.advanceTimersByTime(1400);
    });
    expect(pickElFull.querySelector('[data-crate-state="closed"]')).not.toBeNull();
    const droppedPickaxes = screen.getAllByTestId('ground-item-pickaxe');
    expect(droppedPickaxes.length).toBe(z1Pick.rewardCount || 1);

    // Clicking the auto-dropped floor item while still full (4/4) triggers bag-full alert instead of picking up
    await act(async () => {
      fireEvent.click(droppedPickaxes[0]);
      vi.advanceTimersByTime(100);
    });
    expect(droppedPickaxes[0].textContent).toContain('🎒');
  });

  it('inspects visible creatures across 1-broken rock without moving and shows visual-only squeeze cue when clicking past the breach', async () => {
    const level = LEVEL_REGISTRY.underground;
    const basePuzzle = getSharedNormalPuzzle();
    const rockLeft = basePuzzle.puzzleEntities.find(e => e.id === 'rock_left_1');
    expect(rockLeft).toBeDefined();

    const gapCenter = getSegmentedRockSegmentCenter(rockLeft, 1, CAVE_WALL_VERTICES);
    // Ensure a Zone 2 creature is squarely visible right behind broken segment 1
    const z2Creature = basePuzzle.puzzleEntities.find(e => e.zone === 2 && !e.isPreset && !e.isGatekeeper);
    expect(z2Creature).toBeDefined();
    z2Creature.x = gapCenter.x;
    z2Creature.y = 31;
    z2Creature.requires = ['apple'];
    z2Creature.reqType = 'OR';

    const { container } = render(
      <GameInstance
        level={level}
        targetSteps={basePuzzle.settings.targetSteps}
        numDiggers={basePuzzle.settings.numDiggers}
        deepCaveSettings={basePuzzle.settings}
        savedState={{
          levelId: 'underground',
          targetSteps: basePuzzle.settings.targetSteps,
          numDiggers: basePuzzle.settings.numDiggers,
          settings: basePuzzle.settings,
          puzzle: basePuzzle,
          inventory: ['cheese'],
          unlockedZones: [1],
          defeated: ['rock_left_1#s1'],
          pathHistory: [{ x: 40, y: 17, zone: 1 }]
        }}
        lang="en"
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(400);
    });

    const heroContainer = screen.getByText('🤠').closest('[class*="transform"]');
    expect(heroContainer.style.left).toBe('40%');
    expect(heroContainer.style.top).toBe('17%');

    // 1. Click inside the broken gap (`gapCenter`) -> smoothly walks hero right up to the breach centered on segment 1
    const innerMap = heroContainer.parentElement;
    vi.spyOn(innerMap, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 1000,
      right: 400,
      bottom: 1000,
      x: 0,
      y: 0,
      toJSON: () => {}
    });

    await act(async () => {
      fireEvent.click(innerMap, {
        clientX: (gapCenter.x / 100) * 400,
        clientY: (gapCenter.y / 100) * 1000
      });
      vi.advanceTimersByTime(1000);
    });

    const heroAfterPeekX = parseFloat(heroContainer.style.left);
    const heroAfterPeekY = parseFloat(heroContainer.style.top);
    expect(Math.abs(heroAfterPeekX - gapCenter.x)).toBeLessThan(1.5);
    expect(heroAfterPeekY).toBeGreaterThan(17);
    expect(heroAfterPeekY).toBeLessThan(20.5);
    expect(container.querySelector('[data-testid="rock-squeeze-cue"]')).toBeNull();

    // 2. Now Zone 2 creature is visible through the gap; clicking it with empty hands shows requirement without moving hero or flashing BLOCKED!
    const z2El = screen.getByTestId(`entity-${z2Creature.id}`);
    expect(z2El.className).not.toContain('opacity-0');
    const preInspectLeft = heroContainer.style.left;
    const preInspectTop = heroContainer.style.top;
    await act(async () => {
      fireEvent.click(z2El);
      vi.advanceTimersByTime(300);
    });

    expect(heroContainer.style.left).toBe(preInspectLeft);
    expect(heroContainer.style.top).toBe(preInspectTop);
    expect(screen.queryByText(STRINGS.en.blocked)).toBeNull();
    expect(z2El.textContent).toContain('🍎');

    // 3. Click unoccupied lit floor beyond the gap (y=26%) -> keeps hero at breach and shows purely visual squeeze cue (zero words!)
    await act(async () => {
      fireEvent.click(innerMap, {
        clientX: (gapCenter.x / 100) * 400,
        clientY: 260
      });
      vi.advanceTimersByTime(200);
    });

    expect(screen.getByTestId('rock-squeeze-cue')).toBeDefined();
    expect(screen.queryByText(STRINGS.en.blocked)).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(container.querySelector('[data-testid="rock-squeeze-cue"]')).toBeNull();
  });
});
