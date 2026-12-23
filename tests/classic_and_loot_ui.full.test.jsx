// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import LEVEL_REGISTRY from '../src/levels/index.ts';
import SingleLevelMenu from '../src/components/SingleLevelMenu.tsx';
import MainMenu from '../src/components/MainMenu.tsx';
import GameMenu from '../src/components/GameMenu.tsx';
import GameInstance from '../src/components/GameInstance.tsx';
import { createInitialCampaignProgress } from '../src/logic/campaign.ts';
import { createSavePayload } from '../src/logic/saveState.ts';
import { ACTION_ANIM_MS } from '../src/constants.ts';
import STRINGS from '../src/strings.ts';

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Classic Edition Placement & Multi-Item Loot Burst', () => {
  it('opens the River Island preview from SingleLevelMenu', () => {
    const onLaunchRiverIsland = vi.fn();
    render(
      <SingleLevelMenu
        dict={STRINGS.en}
        lang="en"
        setLang={() => {}}
        levelDictionary={LEVEL_REGISTRY}
        initialSettings={{ levelId: 'home_village', steps: 5, diggers: 1, deepCaveSettings: null }}
        onStartLevel={() => {}}
        onLaunchRiverIsland={onLaunchRiverIsland}
        onBackToMainMenu={() => {}}
      />
    );
    fireEvent.click(screen.getByTestId('single-level-card-river_island'));
    expect(onLaunchRiverIsland).toHaveBeenCalledTimes(1);
  });

  it('places Classic River Crossing in SingleLevelMenu instead of MainMenu/GameMenu footers', () => {
    const onLaunchClassic = vi.fn();
    const onStartLevel = vi.fn();

    render(
      <SingleLevelMenu
        dict={STRINGS.en}
        lang="en"
        setLang={() => {}}
        levelDictionary={LEVEL_REGISTRY}
        initialSettings={{ levelId: 'home_village', steps: 5, diggers: 1, deepCaveSettings: null }}
        onStartLevel={onStartLevel}
        onLaunchClassic={onLaunchClassic}
        onBackToMainMenu={() => {}}
      />
    );

    const classicCard = screen.getByTestId('single-level-card-classic_river');
    expect(classicCard).toBeDefined();
    fireEvent.click(classicCard);
    expect(screen.getByTestId('classic-level-info')).toBeDefined();

    fireEvent.click(screen.getByTestId('single-level-play-btn'));
    expect(onLaunchClassic).toHaveBeenCalledTimes(1);
    expect(onStartLevel).not.toHaveBeenCalled();

    cleanup();

    const { container: mainContainer } = render(
      <MainMenu
        dict={STRINGS.en}
        lang="en"
        setLang={() => {}}
        campaignProgress={createInitialCampaignProgress()}
        pendingResumeState={null}
        saveVersionWarning={false}
        onDismissSaveVersionWarning={() => {}}
        levelDictionary={LEVEL_REGISTRY}
        onContinueSaved={() => {}}
        onDiscardSaved={() => {}}
        onOpenCampaign={() => {}}
        onOpenSingle={() => {}}
      />
    );
    expect(mainContainer.querySelector('a[href*="classic"]')).toBeNull();

    cleanup();

    const { container: gameMenuContainer } = render(
      <GameMenu
        isOpen={true}
        onClose={() => {}}
        menuView="main"
        setMenuView={() => {}}
        dict={STRINGS.en}
        lang="en"
        setLang={() => {}}
        levelDictionary={LEVEL_REGISTRY}
        menuSettings={{ levelId: 'home_village', steps: 5, diggers: 1, deepCaveSettings: null }}
        setMenuSettings={() => {}}
        onReplay={() => {}}
        onShowSolution={() => {}}
        onGenerateNew={() => {}}
        onExportState={() => ''}
        onImportState={() => ({ success: true })}
        isVictorious={false}
        isDemonstrating={false}
        isAnimatingLoot={false}
        puzzle={null}
        debugMode={false}
        setDebugMode={() => {}}
        lightingSettings={{
          radius: 50,
          blur: 0.45,
          darknessColor: '#080604',
          darknessOpacity: 0.95,
          ambientColor: '#ffaa3c',
          ambientOpacity: 0.06,
          flickerIntensity: 1
        }}
        setLightingSettings={() => {}}
        currentLevelId="home_village"
      />
    );
    expect(gameMenuContainer.querySelector('a[href*="classic"]')).toBeNull();
  });

  it('spawns multiple staggered flying loot icons when collecting an entity with rewardCount > 1', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const level = LEVEL_REGISTRY.home_village;
    const saved = createSavePayload({
      levelId: 'home_village',
      targetSteps: 3,
      numDiggers: 0,
      inventory: [],
      pathHistory: [{ x: 50, y: 80, zone: 1 }],
      puzzle: {
        startItems: [],
        goalEntityId: 'goal_1',
        solution: [],
        puzzleEntities: [
          {
            id: 'crate_bundle',
            name: 'Chest',
            emoji: '🧰',
            x: 50,
            y: 72,
            zone: 1,
            requires: [],
            reqType: 'OR',
            reward: 'apple',
            rewardCount: 3,
            isPreset: true
          },
          {
            id: 'goal_1',
            name: 'Troll',
            emoji: '🧌',
            x: 50,
            y: 35,
            zone: 1,
            requires: ['apple'],
            reqType: 'AND',
            reward: null,
            isGoal: true
          }
        ]
      }
    });

    render(
      <GameInstance
        level={level}
        targetSteps={3}
        numDiggers={0}
        onGenerateNew={() => {}}
        onLoadState={() => {}}
        savedState={saved}
        lang="en"
        setLang={() => {}}
      />
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId('entity-crate_bundle'));
    });

    const flyingNodes = screen.getAllByTestId('flying-loot-item');
    expect(flyingNodes).toHaveLength(3);
    expect(flyingNodes.map(n => n.style.animationDelay)).toEqual(['0ms', '135ms', '270ms']);

    await act(async () => {
      vi.advanceTimersByTime(ACTION_ANIM_MS + 50);
    });
    expect(screen.getByTestId('inventory-backpack-dock').textContent).toContain('3');

    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.queryAllByTestId('flying-loot-item')).toHaveLength(0);
  });
});
