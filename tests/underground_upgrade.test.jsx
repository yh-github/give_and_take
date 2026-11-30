// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.js';
import STRINGS from '../src/strings.js';
import { UNDERGROUND_PRESETS } from '../src/levels/cave_shared/presets.js';
import { generateUndergroundPuzzle } from '../src/levels/underground/generator.js';
import {
  getUndergroundObstaclePolygons,
  CAVE_WALL_VERTICES,
  UNDERGROUND_BRAZIERS,
  UNDERGROUND_LANDMARKS
} from '../src/levels/underground/components.jsx';
import { findGlobalPath } from '../src/logic/pathfinding.js';
import { getCorridorBounds } from '../src/logic/geometry.js';
import {
  getObstacleSegments,
  computeVisibleEntitiesSet,
  getVisibilityPolygon,
  isPointInVisibilityPolygon
} from '../src/logic/visibility.js';
import { GameInstance } from '../src/components/GameInstance.jsx';

describe('Underground Cave Phase 2 Overhaul Suite', () => {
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

  it('generates distinct pure-pickaxe upper-mine puzzles (0 chasms, 0 trolls, 0 braziers, multi-phase Giant Vault Boulder, Ore Veins, ⛏️ x2 Master Miners)', () => {
    const level = LEVEL_REGISTRY.underground;
    const easy = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.easy, null, 'ug-preset-1');
    const normal = getSharedNormalPuzzle();
    const hard = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.hard, null, 'ug-preset-1');
    const expert = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.expert, null, 'ug-preset-1');

    // Distinct upper-mine landmarks & braziers check
    expect(UNDERGROUND_BRAZIERS).toEqual([]);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'mushroom_grove')).toBe(false);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'ruined_arch')).toBe(false);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'mine_timbers')).toBe(true);
    expect(UNDERGROUND_LANDMARKS.some(l => l.kind === 'abyss_exit_sanctum')).toBe(true);

    for (const [name, preset, p, expectedVaultRows] of [
      ['easy', UNDERGROUND_PRESETS.easy, easy, 1],
      ['normal', UNDERGROUND_PRESETS.normal, normal, 2],
      ['hard', UNDERGROUND_PRESETS.hard, hard, 2],
      ['expert', UNDERGROUND_PRESETS.expert, expert, 2]
    ]) {
      expect(p, `preset ${name} should generate a puzzle`).not.toBeNull();
      expect(p.steps, `preset ${name} steps`).toBeGreaterThanOrEqual(preset.targetSteps);
      expect(p.steps, `preset ${name} steps`).toBeLessThanOrEqual(preset.targetSteps + 1);
      expect(p.goalEntityId).toBe('vault_rock');
      expect(p.geometry.braziers).toEqual([]);

      // Pure pickaxe: zero chasms and zero trolls anywhere
      expect(p.puzzleEntities.some(e => e.isGatekeeper && e.gateType === 'chasm')).toBe(false);
      expect(p.puzzleEntities.some(e => e.isGatekeeper && e.gateType === 'guardian')).toBe(false);
      expect(p.puzzleEntities.some(e => String(e.id).startsWith('troll'))).toBe(false);

      // Segmented barricades: 4 individually breakable segments, always requiredAdjacent=2 (2 stacked rows instead of 3-dot hints)
      expect(p.diagnostics.peekableRocks).toBe(0);
      expect(p.diagnostics.peekVerified).toBe(true);
      expect(p.diagnostics.vaultRows).toBe(expectedVaultRows);
      const rockGates = p.puzzleEntities.filter(e => e.isGatekeeper);
      expect(rockGates.length).toBe(expectedVaultRows === 2 ? 11 : 9);
      for (const rg of rockGates) {
        expect(Boolean(rg.peekable)).toBe(false);
        expect(rg.rockSegments?.length).toBe(4);
        expect(rg.requiredAdjacent).toBe(2);
      }

      // Vault barrier uses 1 row on Easy, 2 consecutive rows on Normal+
      const vault = p.puzzleEntities.find(e => e.id === 'vault_rock');
      expect(vault.gateType).toBe('rock');
      expect(vault.requires).toEqual(['pickaxe']);
      expect(vault.requiredAdjacent).toBe(2);
      const outerVault = p.puzzleEntities.find(e => e.id === 'vault_rock_outer');
      if (expectedVaultRows === 2) {
        expect(outerVault).toBeDefined();
        expect(outerVault.requiredAdjacent).toBe(2);
      } else {
        expect(outerVault).toBeUndefined();
      }

      // Crystal Ball (`🔮`) is excluded from underground upper-mine barter & embedded rock ore pools
      expect(p.startItems).not.toContain('crystal');
      expect(
        p.puzzleEntities.some(
          e =>
            e.reward === 'crystal' ||
            e.requires?.includes('crystal') ||
            e.rockSegments?.some(s => s.reward === 'crystal')
        )
      ).toBe(false);

      // Grounded non-mushroom freebies in crates/mounds only, with many mostly-empty crates
      const bareNonMushPresets = p.puzzleEntities.filter(
        e => e.isPreset && !e.isExit && e.reward !== 'mushroom' && !e.containerType
      );
      expect(bareNonMushPresets).toEqual([]);

      const crates = p.puzzleEntities.filter(e => e.containerType === 'crate');
      const emptyCrates = crates.filter(e => !e.reward);
      const filledCrates = crates.filter(e => Boolean(e.reward));
      expect(crates.length, `preset ${name} should spawn many crates`).toBeGreaterThanOrEqual(6);
      expect(emptyCrates.length, `preset ${name} most crates should be empty`).toBeGreaterThan(filledCrates.length);

      // Starting area (Zone 1) always provides 3 total pickaxes across crates so player can peek both wings and commit
      const z1PickCrates = crates.filter(e => e.zone === 1 && e.reward === 'pickaxe');
      const z1PickCount = z1PickCrates.reduce((sum, c) => sum + (c.rewardCount || 1), 0);
      expect(z1PickCount, `preset ${name} Zone 1 should grant 3 pickaxes`).toBe(3);

      // Zone 9 ends with deep_cave_exit instead of dead-end treasure
      const exitEnt = p.puzzleEntities.find(e => e.id === 'deep_cave_exit');
      expect(exitEnt).toBeDefined();
      expect(exitEnt.isExit).toBe(true);
      expect(exitEnt.zone).toBe(9);
      expect(p.puzzleEntities.some(e => e.isTreasure && e.zone === 9)).toBe(false);
    }

    // Normal, Hard, Expert: both wings, embedded rock gems/nuggets, ⛏️ x2+ Master Miners
    for (const p of [normal, hard, expert]) {
      expect(p.diagnostics.visitsBothWings).toBe(true);
      expect(p.puzzleEntities.some(e => e.rockSegments?.some(s => Boolean(s.reward)))).toBe(true);
      expect(p.puzzleEntities.some(e => e.reward === 'pickaxe' && (e.rewardCount || 1) >= 2)).toBe(true);
      expect(p.difficulty.multiReqGateCount).toBeGreaterThanOrEqual(1);
    }

    expect(hard.difficulty.score).toBeGreaterThan(easy.difficulty.score);
    expect(expert.steps).toBeGreaterThan(normal.steps);

    // Zone 1 3-pickaxe crate positions/splits vary across the preset puzzles
    const z1Layouts = new Set(
      [easy, normal, hard, expert].map(p => {
        const z1Crates = p.puzzleEntities.filter(e => e.zone === 1 && e.containerType === 'crate' && e.reward === 'pickaxe');
        expect(z1Crates.reduce((sum, c) => sum + (c.rewardCount || 1), 0)).toBe(3);
        return z1Crates.map(c => `${c.x},${c.y}:${c.rewardCount || 1}`).sort().join('|');
      })
    );
    expect(z1Layouts.size).toBeGreaterThanOrEqual(2);

    // Max knob targetSteps = 12 should also generate reliably
    const max12 = generateUndergroundPuzzle(level, 12, 3, 'ug-max-12');
    expect(max12).not.toBeNull();
    expect(max12.steps).toBeGreaterThanOrEqual(12);
  });

  it('varies loop-wins vs shortcut-wins side passage modes across seeds', () => {
    const level = LEVEL_REGISTRY.underground;
    const loopPuzzle = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.hard, null, 'ug-route-0');
    const shortcutPuzzle = generateUndergroundPuzzle(level, UNDERGROUND_PRESETS.hard, null, 'ug-route-4');
    expect(loopPuzzle).not.toBeNull();
    expect(shortcutPuzzle).not.toBeNull();
    expect(loopPuzzle.diagnostics.routeMode).toBe('loop_wins');
    expect(shortcutPuzzle.diagnostics.routeMode).toBe('shortcut_wins');
  });

  it('opens sight through peekable rocks and cracked Phase-1 boulders while keeping movement blocked', () => {
    const mockNodes = [
      { id: 'rock_left_1', x: 36, y: 22, zone: 1, isGatekeeper: true, gateType: 'rock', maxPhases: 2, unlocksZones: [2] },
      { id: 'rock_right_1', x: 76, y: 23, zone: 1, isGatekeeper: true, gateType: 'rock', peekable: true, maxPhases: 1, unlocksZones: [3] }
    ];

    const segsIntact = getObstacleSegments(mockNodes, CAVE_WALL_VERTICES, [1], [], 2.5);
    const leftSegsIntact = segsIntact.filter(s => s.rockId === 'rock_left_1');
    const rightSegsIntact = segsIntact.filter(s => s.rockId === 'rock_right_1');
    expect(leftSegsIntact.every(s => s.blocksSight === true)).toBe(true);
    expect(rightSegsIntact.every(s => s.blocksSight === false)).toBe(true);

    // After hitting rock_left_1 once (#p1), sight opens while movement box stays solid
    const segsCracked = getObstacleSegments(mockNodes, CAVE_WALL_VERTICES, [1], ['rock_left_1#p1'], 2.5);
    const leftSegsCracked = segsCracked.filter(s => s.rockId === 'rock_left_1');
    expect(leftSegsCracked.length).toBe(4);
    expect(leftSegsCracked.every(s => s.isRock === true && s.blocksSight === false)).toBe(true);

    // Pathfinding still blocks walking through cracked-but-unbroken rock_left_1
    const polys = getUndergroundObstaclePolygons(2.5);
    const pathAcrossCracked = findGlobalPath(
      { x: 36, y: 18 * 2.5 },
      { x: 36, y: 27 * 2.5 },
      segsCracked,
      { width: 100, height: 250 },
      polys,
      2.5
    );
    expect(pathAcrossCracked).toEqual([]);
  });

  it('blocks sight across intact 4-segment rocks, shoots light through 1 broken rock, and requires 2 adjacent rocks to pass', () => {
    const segNode = [
      {
        id: 'rock_left_1',
        x: 36,
        y: 22,
        zone: 1,
        isGatekeeper: true,
        gateType: 'rock',
        requiredAdjacent: 2,
        unlocksZones: [2],
        rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
      },
      {
        id: 'rock_right_1',
        x: 76,
        y: 23,
        zone: 1,
        isGatekeeper: true,
        gateType: 'rock',
        requiredAdjacent: 2,
        unlocksZones: [3],
        rockSegments: [{ index: 0 }, { index: 1 }, { index: 2 }, { index: 3 }]
      }
    ];
    const bounds = getCorridorBounds(22, CAVE_WALL_VERTICES, false);
    const slotW = (bounds.xRight - bounds.xLeft) / 4;
    const slot0CenterX = bounds.xLeft + 0.5 * slotW;
    const slot1CenterX = bounds.xLeft + 1.5 * slotW;
    const polys = getUndergroundObstaclePolygons(2.5);
    const heroLogical = { x: slot1CenterX, y: 18 };
    const heroOrigin = { x: slot1CenterX, y: 18 * 2.5 };
    const pointBehindSlot0 = { x: slot0CenterX, y: 25 * 2.5 };
    const pointBehindSlot1 = { x: slot1CenterX, y: 25 * 2.5 };

    // 0 broken: blocks 100% of sight AND movement
    const segs0 = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], [], 2.5);
    const poly0 = getVisibilityPolygon(heroLogical, segs0, 55, 2.5);
    expect(isPointInVisibilityPolygon(pointBehindSlot1, poly0)).toBe(false);
    expect(isPointInVisibilityPolygon(pointBehindSlot0, poly0)).toBe(false);
    expect(findGlobalPath(heroOrigin, pointBehindSlot1, segs0, { width: 100, height: 250 }, polys, 2.5)).toEqual([]);

    // 1 broken (#s1): light shoots physically through slot 1 while intact slot 0 still shadows & movement is blocked
    const segs1 = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], ['rock_left_1#s1'], 2.5);
    const poly1 = getVisibilityPolygon(heroLogical, segs1, 55, 2.5);
    expect(isPointInVisibilityPolygon(pointBehindSlot1, poly1)).toBe(true);
    expect(isPointInVisibilityPolygon(pointBehindSlot0, poly1)).toBe(false);
    expect(findGlobalPath(heroOrigin, pointBehindSlot1, segs1, { width: 100, height: 250 }, polys, 2.5)).toEqual([]);

    // 2 non-adjacent broken (#s0 and #s2): movement STILL blocked
    const segsNonAdj = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], ['rock_left_1#s0', 'rock_left_1#s2'], 2.5);
    expect(findGlobalPath(heroOrigin, pointBehindSlot1, segsNonAdj, { width: 100, height: 250 }, polys, 2.5)).toEqual([]);

    // 2 adjacent broken (#s1 and #s2): passage opens and pathfinding succeeds through the gap
    const segsAdj = getObstacleSegments(segNode, CAVE_WALL_VERTICES, [1], ['rock_left_1#s1', 'rock_left_1#s2'], 2.5);
    const pathOpen = findGlobalPath(heroOrigin, pointBehindSlot1, segsAdj, { width: 100, height: 250 }, polys, 2.5);
    expect(pathOpen.length).toBeGreaterThan(0);
  });

  it('scales vertical distance by yScale in computeVisibleEntitiesSet', () => {
    const farVerticalEntity = {
      id: 'far_vert',
      x: 50,
      y: 30,
      zone: 1,
      requires: [],
      reqType: 'AND',
      reward: 'gem'
    };
    const visible = computeVisibleEntitiesSet({
      puzzleEntities: [farVerticalEntity],
      playerPos: { x: 50, y: 2 },
      obstacleSegments: [],
      torchRadius: 50,
      yScale: 2.5,
      levelId: 'underground',
      hasPickaxe: true
    });
    expect(visible.has('far_vert')).toBe(false);
  });

  it('renders 0 braziers, simple DOWN exit without glow clutter, breaks 2-row Vault exit, and transitions to deep_cave', async () => {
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

    // Upper mine renders zero braziers, unstretched muted HTML archeological urns/debris (outside <svg>), and clean non-glowing DOWN exit
    expect(container.querySelectorAll('[data-testid^="brazier-"]')).toHaveLength(0);
    const urnImg = container.querySelector('img[src="./sprites/broken_urn.png"]');
    const debrisImg = container.querySelector('img[src="./sprites/ruin_debris.png"]');
    expect(urnImg).not.toBeNull();
    expect(debrisImg).not.toBeNull();
    expect(urnImg.closest('svg')).toBeNull();
    expect(debrisImg.closest('svg')).toBeNull();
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
          vi.advanceTimersByTime(900);
        });
        expect(screen.getByTestId(`rock-seg-${rowId}-${segIdx}`).getAttribute('data-segment-broken')).toBe('true');
        expect(screen.queryByText(STRINGS.en.questComplete)).toBeNull();
      }
    }

    // Click deep_cave_exit to win and descend to deep_cave
    const exitEntity = screen.getByTestId('entity-deep_cave_exit');
    await act(async () => {
      fireEvent.click(exitEntity);
      vi.advanceTimersByTime(1500);
    });

    expect(screen.getByText(STRINGS.en.questComplete)).toBeDefined();
    const nextBtn = screen.getByTestId('next-level-btn');
    expect(nextBtn.textContent).toContain(STRINGS.en.descendDeeper);

    await act(async () => {
      fireEvent.click(nextBtn);
    });

    expect(onGenerateNew).toHaveBeenCalledTimes(1);
    expect(onGenerateNew.mock.calls[0][0].levelId).toBe('deep_cave');
  });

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
    expect(rockEntityEl.textContent).toContain('x1');
    expect(rockEntityEl.querySelector(`[data-sprite-id="${gemSeg.reward}"]`)).toBeTruthy();

    const pickBtn = Array.from(container.querySelectorAll('button')).find(b => b.textContent.includes('⛏️'));
    expect(pickBtn).toBeDefined();
    await act(async () => {
      fireEvent.click(pickBtn);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`rock-seg-${rockWithGem.id}-${gemSeg.index}`));
      vi.advanceTimersByTime(1400);
    });

    expect(
      Array.from(container.querySelectorAll('button')).some(
        b =>
          b.textContent.includes(itemEmoji) ||
          Boolean(b.querySelector(`[data-sprite-id="${gemSeg.reward}"]`))
      )
    ).toBe(true);
  });

  it('hides closed crate contents, re-closes crates without dust puff, and flashes item briefly on full bag', async () => {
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
      vi.advanceTimersByTime(300);
    });
    expect(emptyEl.querySelector('[data-crate-state="open_empty"]')).not.toBeNull();
    expect(container.textContent).not.toContain('💨');

    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(emptyEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();

    // Open filled pickaxe crate: adds pickaxes to inventory AND re-closes cleanly
    await act(async () => {
      fireEvent.click(pickEl);
      vi.advanceTimersByTime(1400);
    });
    expect(pickEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();
    expect(Array.from(container.querySelectorAll('button')).some(b => b.textContent.includes('⛏️'))).toBe(true);

    // Re-checking already-looted crate opens it empty briefly and re-closes with no dust puff
    await act(async () => {
      fireEvent.click(pickEl);
      vi.advanceTimersByTime(300);
    });
    expect(pickEl.querySelector('[data-crate-state="open_empty"]')).not.toBeNull();
    expect(container.textContent).not.toContain('💨');
    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(pickEl.querySelector('[data-crate-state="closed"]')).not.toBeNull();

    cleanup();

    // Test 2: Clicking a closed item crate with a FULL backpack (4/4) reveals item briefly then re-closes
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
      vi.advanceTimersByTime(250);
    });
    expect(pickElFull.querySelector('[data-crate-state="revealed"]')).not.toBeNull();
    expect(pickElFull.querySelector('[data-testid="crate-revealed-item"]')).not.toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    expect(pickElFull.querySelector('[data-crate-state="closed"]')).not.toBeNull();
  });
});
