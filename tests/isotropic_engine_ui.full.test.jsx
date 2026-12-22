// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import GameInstance from '../src/components/GameInstance.jsx';

describe('GameInstance isotropic rendering & interaction', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders isotropic level with puzzle-owned geometry, positions camp/entities in world units, and clears chasm with rope', async () => {
    const mockIsoLevel = {
      id: 'deep_cave',
      name: 'The Abyssal Descent',
      items: [
        { id: 'rope', name: 'Rope', emoji: '🪢' },
        { id: 'pickaxe', name: 'Pickaxe', emoji: '⛏️' }
      ],
      entities: [],
      mapNodes: [],
      sceneryNodes: [],
      campPos: { x: 50, y: 20 },
      mechanics: {
        isCaveType: true,
        useIsotropicCoords: true,
        hasPickaxe: true,
        hasDarkness: true,
        darknessType: 'radial',
        isVertical: true,
        screens: 1.5
      },
      BackgroundComponent: ({ geometry }) => <div data-testid="iso-bg" data-height={geometry?.worldHeight} />
    };

    const savedState = {
      levelId: 'deep_cave',
      targetSteps: 3,
      numDiggers: 0,
      inventory: ['rope'],
      unlockedZones: [1],
      defeated: [],
      pathHistory: [{ x: 50, y: 20, zone: 1 }],
      puzzle: {
        levelId: 'deep_cave',
        goalEntityId: 'vault_rock',
        startItems: ['rope'],
        solution: [],
        geometry: {
          worldWidth: 100,
          worldHeight: 256,
          campPos: { x: 50, y: 20 },
          wallPolylines: [
            { points: [{ x: 10, y: 5 }, { x: 90, y: 5 }, { x: 90, y: 250 }, { x: 10, y: 250 }], closed: true }
          ],
          obstaclePolygons: []
        },
        puzzleEntities: [
          {
            id: 'chasm_1',
            x: 50,
            y: 45,
            zone: 1,
            isGatekeeper: true,
            gateType: 'chasm',
            requires: ['rope'],
            reqType: 'AND',
            reward: null,
            unlocksZones: [2],
            collarBounds: { orientation: 'horizontal', xLeft: 38, xRight: 62, yTop: 42, yBottom: 48 }
          },
          {
            id: 'vault_rock',
            x: 50,
            y: 120,
            zone: 2,
            isGatekeeper: true,
            gateType: 'rock',
            requires: ['pickaxe'],
            reqType: 'AND',
            reward: null,
            unlocksZones: [3],
            collarBounds: { orientation: 'horizontal', xLeft: 38, xRight: 62, yTop: 117, yBottom: 123 }
          }
        ]
      }
    };

    const { getByTestId, container } = render(
      <GameInstance level={mockIsoLevel} targetSteps={3} numDiggers={0} savedState={savedState} lang="en" />
    );

    await act(async () => { vi.advanceTimersByTime(200); });

    expect(getByTestId('iso-bg').getAttribute('data-height')).toBe('256');
    // Camp positioned at (20 / 256) * 100 = 7.8125%
    const chasmEl = Array.from(container.querySelectorAll('div[class*="absolute"]')).find(
      el => el.style && el.style.left === '38%' && el.style.width === '24%'
    );
    expect(chasmEl).toBeDefined();
    expect(chasmEl.style.top).toContain('17.578'); // 45 / 256 * 100

    // Clicking chasm without selecting rope inspects its requirement rather than auto-consuming
    await act(async () => { fireEvent.click(chasmEl); });
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(chasmEl.querySelector('[data-sprite-id="rope"]')).toBeTruthy();

    // Select rope in inventory bar, then click chasm to walk up and bridge it
    const ropeSlot = Array.from(container.querySelectorAll('button')).find(
      b => Boolean(b.querySelector('[data-sprite-id="rope"]'))
    );
    expect(ropeSlot).toBeDefined();
    await act(async () => { fireEvent.click(ropeSlot); });
    await act(async () => { fireEvent.click(chasmEl); });
    await act(async () => { vi.advanceTimersByTime(1200); });
    expect(container.querySelector('button [data-sprite-id="rope"]')).toBeNull(); // Rope consumed from inventory
  });

  it('steps hero waypoint-by-waypoint around a wall when clicking an entity lit on the opposite side', async () => {
    const dividerWall = [
      { x: 46, y: 5 },
      { x: 54, y: 5 },
      { x: 54, y: 70 },
      { x: 46, y: 70 }
    ];
    const mockIsoLevel = {
      id: 'deep_cave',
      name: 'The Abyssal Descent',
      items: [{ id: 'crystal', name: 'Crystal', emoji: '💎' }],
      entities: [],
      mapNodes: [],
      sceneryNodes: [],
      campPos: { x: 25, y: 20 },
      mechanics: {
        isCaveType: true,
        useIsotropicCoords: true,
        hasPickaxe: true,
        hasDarkness: true,
        darknessType: 'radial',
        isVertical: true,
        screens: 1.5
      },
      BackgroundComponent: () => <div data-testid="iso-bg" />
    };

    const savedState = {
      levelId: 'deep_cave',
      targetSteps: 3,
      numDiggers: 0,
      inventory: ['crystal'],
      unlockedZones: [1],
      defeated: [],
      litBraziers: ['brazier_east'],
      pathHistory: [{ x: 25, y: 20, zone: 1 }],
      puzzle: {
        levelId: 'deep_cave',
        goalEntityId: 'vault_rock',
        startItems: ['crystal'],
        solution: [],
        geometry: {
          worldWidth: 100,
          worldHeight: 192,
          campPos: { x: 25, y: 20 },
          torchRadius: 45,
          wallPolylines: [
            { points: [{ x: 5, y: 5 }, { x: 95, y: 5 }, { x: 95, y: 187 }, { x: 5, y: 187 }], closed: true },
            { points: dividerWall, closed: true, isPillar: true }
          ],
          obstaclePolygons: [dividerWall],
          braziers: [{ id: 'brazier_east', x: 75, y: 30, zone: 1, radius: 35 }]
        },
        puzzleEntities: [
          {
            id: 'east_trader',
            x: 75,
            y: 20,
            zone: 1,
            emoji: '🧙',
            requires: ['crystal'],
            reqType: 'AND',
            reward: null
          },
          {
            id: 'vault_rock',
            x: 50,
            y: 160,
            zone: 1,
            emoji: '👑',
            isGoal: true,
            isPreset: 'treasure',
            isTreasure: true,
            requires: [],
            reqType: 'AND',
            reward: null
          }
        ]
      }
    };

    const { getByTestId, getByText } = render(
      <GameInstance level={mockIsoLevel} targetSteps={3} numDiggers={0} savedState={savedState} lang="en" />
    );

    await act(async () => { vi.advanceTimersByTime(100); });

    const heroWrap = getByText('🤠').closest('div[style*="left:"]');
    expect(heroWrap.style.left).toBe('25%');

    // Click the trader visible on the opposite side of the divider wall (lit by brazier_east)
    await act(async () => {
      fireEvent.click(getByTestId('entity-east_trader'));
    });

    // Immediately after click, hero starts on the first intermediate waypoint (NOT jumping directly to x=75)
    const firstX = parseFloat(heroWrap.style.left);
    expect(firstX).toBeLessThan(60);

    // Advance through remaining waypoints to arrive around the wall
    for (let i = 0; i < 8; i++) {
      await act(async () => { vi.advanceTimersByTime(800); });
    }
    const arrivedX = parseFloat(heroWrap.style.left);
    const arrivedY = parseFloat(heroWrap.style.top);
    expect(arrivedX).toBeGreaterThan(60);
    expect(arrivedY).toBeLessThan(35);
  });
});
