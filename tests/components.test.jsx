// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
import App from '../index.jsx';
import STRINGS from '../src/strings.js';
import LEVEL_REGISTRY from '../src/levels/index.js';
import InventoryBar from '../src/components/InventoryBar.jsx';
import GameEntity from '../src/components/GameEntity.jsx';
import { GAME_VERSION, GameMenu } from '../src/components/GameMenu.tsx';
import CaveVisibility from '../src/levels/underground/CaveVisibility.tsx';
import { SpriteIcon, SvgEmbeddedSprite } from '../src/components/sprites/SpriteIcon.tsx';
import { AUTOSAVE_STORAGE_KEY, createSavePayload, exportStateToString } from '../src/logic/saveState.ts';
import { UNDERGROUND_PRESETS } from '../src/levels/cave_shared/presets.ts';
import { makeFrozenSavePayload } from './fixtures/puzzleFixtures.ts';
import { getDefaultSettingsForLevel, getSavedSettingsForLevel } from '../src/logic/levelSettings.ts';
import {
  attachPwaRegistration,
  checkForAppUpdate,
  getPwaUpdateState,
  resetPwaUpdateMonitorForTests,
  setPwaReloadHandlerForTests
} from '../src/logic/pwaUpdates.ts';

describe('GUI Component & Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    resetPwaUpdateMonitorForTests();
    vi.restoreAllMocks();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('renders App, inventory/undo, lighting modal, settings, and language toggle', async () => {
    const { container } = render(
      <App
        initialSavedState={makeFrozenSavePayload('underground', {
          targetSteps: UNDERGROUND_PRESETS.normal.targetSteps,
          numDiggers: UNDERGROUND_PRESETS.normal.numDiggers,
          settings: UNDERGROUND_PRESETS.normal
        })}
      />
    );
    expect(container).toBeDefined();

    // Advance past puzzle generation timer (150ms)
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    // Language buttons should NOT clutter TopBar on the gameplay HUD; settings button, undo button, and 4 inventory slots should be visible
    expect(screen.queryByText('🇺🇸')).toBeNull();
    expect(screen.queryByText('🇮🇱')).toBeNull();
    const gearBtn = screen.getByText('⚙️');
    expect(gearBtn).toBeDefined();

    const undoBtn = screen.getByText('↩️');
    expect(undoBtn).toBeDefined();
    expect(undoBtn.closest('button').disabled).toBe(true);
    const slotButtons = document.querySelectorAll('button[class*="rounded-[2.5cqw]"]');
    expect(slotButtons.length).toBe(4);

    // Floating eye button is removed; Lighting Settings now lives inside Menu -> Advanced / Debug
    expect(screen.queryByTitle('Lighting Settings')).toBeNull();

    // Open settings menu -> language switch is in the header (without "Language:" label) and GAME_VERSION is moved inside debug menu
    await act(async () => {
      fireEvent.click(gearBtn);
    });
    expect(screen.getByText(STRINGS.he.menu)).toBeDefined();
    expect(screen.getByText(STRINGS.he.restart)).toBeDefined();
    expect(screen.queryByText(STRINGS.he.language)).toBeNull();
    expect(screen.queryByText(GAME_VERSION)).toBeNull();
    expect(GAME_VERSION).toMatch(/^v\d+\.\d+\.\d+-r\d+-[0-9a-f]+$/);

    // Open Advanced / Debug from the menu -> GAME_VERSION lives here
    await act(async () => {
      fireEvent.click(screen.getByTestId('open-advanced-debug-btn'));
    });
    expect(screen.getByText(STRINGS.he.lighting)).toBeDefined();
    expect(screen.getByText(STRINGS.he.specialVision)).toBeDefined();
    expect(screen.getByText(STRINGS.he.radius)).toBeDefined();
    expect(screen.getByText(STRINGS.he.blur)).toBeDefined();
    expect(screen.getByText(GAME_VERSION)).toBeDefined();

    // Return to main menu for the remaining assertions
    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.he.back));
    });

    const enBtn = screen.getByText('🇺🇸');
    const heBtn = screen.getByText('🇮🇱');

    // Switch to English and verify both main menu and Settings sub-view keep language switch & update copy
    await act(async () => {
      fireEvent.click(enBtn);
    });
    expect(screen.getByText(STRINGS.en.menu)).toBeDefined();
    expect(screen.getByText(STRINGS.en.restart)).toBeDefined();
    expect(screen.getByText('Export')).toBeDefined();
    expect(screen.getByText('Import')).toBeDefined();
    expect(screen.queryByText(STRINGS.en.language)).toBeNull();
    const summaryCard = screen.getByTestId('current-game-settings-summary');
    expect(summaryCard.textContent).toContain(STRINGS.en.levels.underground);
    expect(summaryCard.textContent).toContain(STRINGS.en.presets.normal);

    const genMapMenuBtn = screen.getByText(STRINGS.en.generateMap);
    await act(async () => {
      fireEvent.click(genMapMenuBtn);
    });
    expect(screen.getByText(STRINGS.en.settings)).toBeDefined();
    expect(screen.queryByText(STRINGS.en.language)).toBeNull();
    // Underground difficulty uses 1-4 star rating; other options are collapsed under Advanced Settings
    expect(screen.getByTestId('underground-preset-easy').getAttribute('data-filled')).toBe('true');
    expect(screen.getByTestId('underground-preset-normal').getAttribute('data-filled')).toBe('true');
    expect(screen.getByTestId('underground-preset-hard').getAttribute('data-filled')).toBe('false');
    expect(screen.getByTestId('underground-preset-expert').getAttribute('data-filled')).toBe('false');
    expect(screen.queryByTestId('underground-knob-targetSteps')).toBeNull();
    expect(screen.queryByTestId('underground-knob-numDiggers')).toBeNull();

    // Clicking 3rd star (Hard) fills stars 1..3
    await act(async () => {
      fireEvent.click(screen.getByTestId('underground-preset-hard'));
    });
    expect(screen.getByTestId('underground-preset-hard').getAttribute('data-filled')).toBe('true');
    expect(screen.getByTestId('underground-preset-expert').getAttribute('data-filled')).toBe('false');

    // Expanding Advanced Settings reveals all underground knobs including targetSteps and numDiggers
    await act(async () => {
      fireEvent.click(screen.getByTestId('toggle-underground-advanced-settings'));
    });
    expect(screen.getByTestId('underground-knob-targetSteps')).toBeDefined();
    expect(screen.getByTestId('underground-knob-numDiggers')).toBeDefined();
    expect(screen.getByText(STRINGS.en.diggersMemory)).toBeDefined();
    expect(screen.getByText('🇺🇸')).toBeDefined();
    expect(screen.getByText('🇮🇱')).toBeDefined();

    // River Crossing also uses 1-4 star presets with other options under Advanced Settings
    const levelSelect = screen.getByRole('combobox');
    await act(async () => {
      fireEvent.change(levelSelect, { target: { value: 'home_village' } });
    });
    expect(screen.getByTestId('river-preset-easy')).toBeDefined();
    expect(screen.getByTestId('river-preset-expert')).toBeDefined();
    expect(screen.queryByTestId('river-knob-targetSteps')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByTestId('toggle-river-advanced-settings'));
    });
    expect(screen.getByTestId('river-knob-targetSteps')).toBeDefined();
    expect(screen.getByTestId('river-knob-numDiggers')).toBeDefined();

    // Switch back to Hebrew inside Settings view, then return to main menu
    await act(async () => {
      fireEvent.click(screen.getByText('🇮🇱'));
    });
    expect(screen.getByText(STRINGS.he.settings)).toBeDefined();

    const backBtn = screen.getByText(STRINGS.he.back);
    await act(async () => {
      fireEvent.click(backBtn);
    });
    expect(screen.getByText(STRINGS.he.menu)).toBeDefined();
    expect(screen.getByText(STRINGS.he.restart)).toBeDefined();

    // Pressing Escape inside the menu (main or settings view) closes it and resumes gameplay
    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.he.generateMap));
    });
    expect(screen.getByText(STRINGS.he.settings)).toBeDefined();
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(screen.queryByText(STRINGS.he.settings)).toBeNull();
    expect(screen.queryByText(STRINGS.he.menu)).toBeNull();
  });

  it('renders visual backpack capacity pill and full alert banner', () => {
    const level = LEVEL_REGISTRY.underground;
    const { rerender } = render(
      <InventoryBar
        inventory={['crystal', 'emerald']}
        selectedItemTypes={[]}
        toggleInventoryType={() => {}}
        handleUndo={() => {}}
        isDemonstrating={false}
        isAnimatingLoot={false}
        isRefillingAir={false}
        historyStack={[]}
        level={level}
        dict={STRINGS.en}
        isInventoryFullAlert={false}
      />
    );

    // Shows 2/4 capacity
    expect(screen.getByText('2/4')).toBeDefined();
    expect(screen.getByText('🎒')).toBeDefined();

    // Rerender with 4 unique items (Full) and isInventoryFullAlert=true
    rerender(
      <InventoryBar
        inventory={['crystal', 'emerald', 'relic', 'rope']}
        selectedItemTypes={[]}
        toggleInventoryType={() => {}}
        handleUndo={() => {}}
        isDemonstrating={false}
        isAnimatingLoot={false}
        isRefillingAir={false}
        historyStack={[]}
        level={level}
        dict={STRINGS.en}
        isInventoryFullAlert={true}
      />
    );

    // Shows 4/4 capacity
    expect(screen.getByText('4/4')).toBeDefined();
    // Shows alert banner with tent drop tip
    expect(screen.getByText(STRINGS.en.inventoryFullTip)).toBeDefined();
  });

  it('renders boat drop icon and boat tip banner on underwater level when inventory is full', () => {
    const underwaterLevel = LEVEL_REGISTRY.underwater;
    render(
      <InventoryBar
        inventory={['pearl', 'shell', 'comb', 'mirror']}
        selectedItemTypes={[]}
        toggleInventoryType={() => {}}
        handleUndo={() => {}}
        isDemonstrating={false}
        isAnimatingLoot={false}
        isRefillingAir={false}
        historyStack={[]}
        level={underwaterLevel}
        dict={STRINGS.en}
        isInventoryFullAlert={true}
      />
    );

    expect(screen.getByText('⛵')).toBeDefined();
    expect(screen.getByText(STRINGS.en.inventoryFullTipBoat)).toBeDefined();
  });

  it('hides floating reward orbs on mermaids and shrouds distant clam pearls with ? until hero swims close', () => {
    const underwaterLevel = LEVEL_REGISTRY.underwater;
    const mermaidEnt = {
      id: 'mermaid_1',
      emoji: '🧜‍♀️',
      requires: ['comb'],
      reqType: 'OR',
      reward: 'mermaid_voice',
      orbit: { rx: 22, ry: 9, duration: 7.5 },
      x: 30,
      y: 31,
      zone: 1,
      isGatekeeper: false
    };
    const clamEnt = {
      id: 'giant_clam_0',
      emoji: '🐚',
      requires: ['sea_kelp'],
      reqType: 'OR',
      reward: 'pearl',
      x: 22,
      y: 93,
      zone: 3,
      isGatekeeper: false
    };
    const dummyPuzzle = {
      goalEntityId: 'giant_octopus',
      puzzleEntities: [mermaidEnt, clamEnt]
    };

    const { rerender } = render(
      <>
        <GameEntity
          ent={mermaidEnt}
          puzzle={dummyPuzzle}
          level={underwaterLevel}
          defeated={[]}
          alertEntityId={null}
          alertReason={null}
          selectedEntityId={null}
          animatingEntities={[]}
          buriedEntities={[]}
          inkFogEntities={new Set()}
          unlockedZones={[1, 2, 3]}
          visibleEntitiesSet={new Set(['mermaid_1', 'giant_clam_0'])}
          wallSegments={[]}
          displayPlayerPos={{ x: 50, y: 14 }}
          breakingRockIds={[]}
          isTransformed={false}
          hasDeepTreasure={false}
          getCustomEntityMovement={() => ({ x: 30, y: 31, visualOffset: '' })}
          handleInteract={() => {}}
          dict={STRINGS.en}
        />
        <GameEntity
          ent={clamEnt}
          puzzle={dummyPuzzle}
          level={underwaterLevel}
          defeated={[]}
          alertEntityId={null}
          alertReason={null}
          selectedEntityId={null}
          animatingEntities={[]}
          buriedEntities={[]}
          inkFogEntities={new Set()}
          unlockedZones={[1, 2, 3]}
          visibleEntitiesSet={new Set(['mermaid_1', 'giant_clam_0'])}
          wallSegments={[]}
          displayPlayerPos={{ x: 50, y: 65 }} // Far from (22, 93)
          breakingRockIds={[]}
          isTransformed={true}
          hasDeepTreasure={false}
          getCustomEntityMovement={() => null}
          handleInteract={() => {}}
          dict={STRINGS.en}
        />
      </>
    );

    // Mermaid never renders a floating reward orb ('🎵') outside her sprite; distant clam shows '❓' instead of '⚪'
    expect(screen.queryByText('🎵')).toBeNull();
    expect(screen.getByTestId('mermaid-orbit-mermaid_1')).toBeDefined();
    expect(screen.getByText('❓')).toBeDefined();
    expect(screen.queryByText('⚪')).toBeNull();

    // Move hero close to clam (<= 22)
    rerender(
      <GameEntity
        ent={clamEnt}
        puzzle={dummyPuzzle}
        level={underwaterLevel}
        defeated={[]}
        alertEntityId={null}
        alertReason={null}
        selectedEntityId={null}
        animatingEntities={[]}
        buriedEntities={[]}
        inkFogEntities={new Set()}
        unlockedZones={[1, 2, 3]}
        visibleEntitiesSet={new Set(['mermaid_1', 'giant_clam_0'])}
        wallSegments={[]}
        displayPlayerPos={{ x: 25, y: 90 }} // Distance ~4.2 (<= 22)
        breakingRockIds={[]}
        isTransformed={true}
        hasDeepTreasure={false}
        getCustomEntityMovement={() => null}
        handleInteract={() => {}}
        dict={STRINGS.en}
      />
    );

    // Nearby clam reveals pearl '⚪' inside its shell
    expect(screen.getByText('⚪')).toBeDefined();
  });

  it('SpriteIcon renders registered SVG sprites, quality image assets via spriteSrc, and emoji fallbacks', () => {
    const { container } = render(
      <div>
        <SpriteIcon id="rope" emoji="🪢" alt="Rope" testId="sprite-rope" />
        <SpriteIcon id="blowfish" emoji="🐡" alt="Lanternfish" testId="sprite-fish" />
        <SpriteIcon id="sea_witch" emoji="😈" alt="Sea Witch" testId="sprite-witch" />
        <SpriteIcon id="miner" emoji="👷" alt="Dwarven Miner" testId="sprite-miner" />
        <SpriteIcon id="miner_core_1" emoji="👷" alt="Dwarven Miner Core" testId="sprite-miner-prefix" />
        <SpriteIcon id="emerald" emoji="🟩" alt="Emerald" testId="sprite-emerald" />
        <SpriteIcon id="gold_nugget" emoji="🪙" alt="Gold Nugget" testId="sprite-gold-nugget" />
        <SpriteIcon id="chalice" emoji="🏆" alt="Dwarven Chalice" testId="sprite-chalice" />
        <SpriteIcon
          id="custom_goblin"
          spriteSrc="/sprites/goblin.webp"
          emoji="👺"
          alt="Custom Goblin"
          testId="sprite-img"
        />
        <SpriteIcon id="unregistered_item" emoji="💎" testId="sprite-fallback" />
        <svg viewBox="0 0 100 100">
          <SvgEmbeddedSprite id="rope" emoji="🪢" x={50} y={50} size={24} />
          <SvgEmbeddedSprite id="gold_nugget" emoji="🪙" x={65} y={35} size={22} />
          <SvgEmbeddedSprite id="img_item" spriteSrc="/sprites/gem.png" emoji="💎" x={20} y={20} size={20} />
          <SvgEmbeddedSprite id="plain_item" emoji="⭐" x={80} y={80} size={20} />
        </svg>
      </div>
    );

    const ropeImg = screen.getByTestId('sprite-rope').querySelector('img');
    expect(ropeImg).toBeTruthy();
    expect(ropeImg.getAttribute('src')).toBe('./sprites/rope.png');

    expect(screen.getByTestId('sprite-fish').querySelector('svg')).toBeTruthy();

    const witchImg = screen.getByTestId('sprite-witch').querySelector('img');
    expect(witchImg).toBeTruthy();
    expect(witchImg.getAttribute('src')).toBe('./sprites/sea_witch.png');

    const minerImg = screen.getByTestId('sprite-miner').querySelector('img');
    expect(minerImg).toBeTruthy();
    expect(minerImg.getAttribute('src')).toBe('./sprites/miner.png');

    const minerPrefixImg = screen.getByTestId('sprite-miner-prefix').querySelector('img');
    expect(minerPrefixImg).toBeTruthy();
    expect(minerPrefixImg.getAttribute('src')).toBe('./sprites/miner.png');

    const emeraldImg = screen.getByTestId('sprite-emerald').querySelector('img');
    expect(emeraldImg).toBeTruthy();
    expect(emeraldImg.getAttribute('src')).toBe('./sprites/emerald.png');

    expect(screen.getByTestId('sprite-gold-nugget').querySelector('svg')).toBeTruthy();

    const chaliceImg = screen.getByTestId('sprite-chalice').querySelector('img');
    expect(chaliceImg).toBeTruthy();
    expect(chaliceImg.getAttribute('src')).toBe('./sprites/chalice.png');

    const imgEl = screen.getByTestId('sprite-img').querySelector('img');
    expect(imgEl).toBeTruthy();
    expect(imgEl.getAttribute('src')).toBe('/sprites/goblin.webp');

    expect(screen.getByTestId('sprite-fallback').textContent).toBe('💎');
    expect(container.querySelector('svg image[href="./sprites/rope.png"]')).toBeTruthy();
    expect(container.querySelector('svg image[href="/sprites/gem.png"]')).toBeTruthy();
    expect(container.querySelector('svg text').textContent).toBe('⭐');
  });

  it('GameEntity scales cave miners to 12.5cqw and wraps guarded rewards in dedicated animate-bob container', () => {
    const caveLevel = LEVEL_REGISTRY.underground;
    const minerEnt = {
      id: 'miner_core_1',
      name: 'Miner',
      emoji: '👷',
      requires: ['rope'],
      reqType: 'OR',
      reward: 'emerald',
      zone: 2,
      x: 30,
      y: 40
    };
    const dummyPuzzle = {
      startItems: ['rope'],
      goalEntityId: 'vault_rock',
      puzzleEntities: [minerEnt]
    };

    render(
      <GameEntity
        ent={minerEnt}
        puzzle={dummyPuzzle}
        level={caveLevel}
        defeated={[]}
        alertEntityId={null}
        alertReason={null}
        selectedEntityId={null}
        animatingEntities={[]}
        buriedEntities={[]}
        inkFogEntities={new Set()}
        unlockedZones={[1, 2]}
        visibleEntitiesSet={new Set(['miner_core_1'])}
        wallSegments={[]}
        displayPlayerPos={{ x: 32, y: 42 }}
        breakingRockIds={[]}
        getCustomEntityMovement={() => null}
        handleInteract={() => {}}
        dict={STRINGS.en}
      />
    );

    const entityRoot = screen.getByTestId('entity-miner_core_1');
    expect(entityRoot.querySelector('.text-\\[12\\.5cqw\\]')).toBeTruthy();

    const rewardCenter = within(entityRoot).getByTestId('guarded-reward-center');
    const rewardOffset = within(entityRoot).getByTestId('guarded-reward-offset');
    expect(rewardCenter.className).toContain('-translate-x-1/2');
    expect(rewardCenter.className).toContain('-translate-y-1/2');
    expect(rewardCenter.className).toContain('z-0');
    expect(entityRoot.querySelector('.relative.z-10')).toBeTruthy();
    expect(rewardOffset.className).toContain('translate-x-[7.2cqw]');
    expect(rewardOffset.className).not.toContain('-translate-x-1/2');
    expect(rewardOffset.className).not.toContain('-translate-y-1/2');

    const emeraldImg = entityRoot.querySelector('img[src="./sprites/emerald.png"]');
    expect(emeraldImg).toBeTruthy();
    expect(emeraldImg.closest('.animate-bob')).toBeTruthy();
  });

  it('GameEntity positions guarded rewards symmetrically on right-side and standard-size creatures', () => {
    const caveLevel = LEVEL_REGISTRY.underground;
    const rightCreature = {
      id: 'spider_right',
      name: 'Spider',
      emoji: '🕷️',
      requires: ['mushroom'],
      reqType: 'OR',
      reward: 'gold_nugget',
      zone: 2,
      x: 74,
      y: 45
    };
    const dummyPuzzle = {
      startItems: ['mushroom'],
      goalEntityId: 'vault_rock',
      puzzleEntities: [rightCreature]
    };

    const { rerender } = render(
      <GameEntity
        ent={rightCreature}
        puzzle={dummyPuzzle}
        level={caveLevel}
        defeated={[]}
        alertEntityId={null}
        alertReason={null}
        selectedEntityId={null}
        animatingEntities={[]}
        buriedEntities={[]}
        inkFogEntities={new Set()}
        unlockedZones={[1, 2]}
        visibleEntitiesSet={new Set(['spider_right'])}
        wallSegments={[]}
        displayPlayerPos={{ x: 70, y: 45 }}
        breakingRockIds={[]}
        getCustomEntityMovement={() => null}
        handleInteract={() => {}}
        dict={STRINGS.en}
      />
    );

    const entityRoot = screen.getByTestId('entity-spider_right');
    const rewardCenter = within(entityRoot).getByTestId('guarded-reward-center');
    const rewardOffsetIdle = within(entityRoot).getByTestId('guarded-reward-offset');
    expect(rewardCenter.className).toContain('-translate-x-1/2');
    expect(rewardCenter.className).toContain('z-0');
    expect(rewardOffsetIdle.className).toContain('-translate-x-[5.8cqw]');
    expect(rewardOffsetIdle.className).toContain('translate-y-[0.5cqw]');

    rerender(
      <GameEntity
        ent={rightCreature}
        puzzle={dummyPuzzle}
        level={caveLevel}
        defeated={[]}
        alertEntityId={null}
        alertReason={null}
        selectedEntityId="spider_right"
        animatingEntities={[]}
        buriedEntities={[]}
        inkFogEntities={new Set()}
        unlockedZones={[1, 2]}
        visibleEntitiesSet={new Set(['spider_right'])}
        wallSegments={[]}
        displayPlayerPos={{ x: 70, y: 45 }}
        breakingRockIds={[]}
        getCustomEntityMovement={() => null}
        handleInteract={() => {}}
        dict={STRINGS.en}
      />
    );

    const rewardOffsetSelected = within(entityRoot).getByTestId('guarded-reward-offset');
    expect(rewardOffsetSelected.className).toContain('-translate-x-[7.2cqw]');
    expect(rewardOffsetSelected.className).toContain('-translate-y-[2.2cqw]');
  });

  it('Continue Game screen renders custom SpriteIcon assets instead of old emojis for saved inventory items', () => {
    localStorage.clear();
    const caveSave = createSavePayload({
      levelId: 'deep_cave',
      targetSteps: 5,
      numDiggers: 0,
      seed: 'seedbank_easy_0',
      settings: { targetSteps: 5, numDiggers: 0 },
      compact: true,
      inventory: ['rope', 'emerald', 'chalice', 'gold_nugget'],
      unlockedZones: [1],
      pathHistory: [{ x: 50, y: 20, zone: 1 }]
    });
    localStorage.setItem(AUTOSAVE_STORAGE_KEY, exportStateToString(caveSave));

    const { container } = render(<App autoResumePrompt />);
    expect(screen.getByText(STRINGS.he.continueTitle)).toBeDefined();
    expect(screen.queryByText(STRINGS.he.zonesLabel)).toBeNull();

    // Custom raster/SVG sprites must render in the Continue Game inventory preview — never old fallback emojis
    expect(container.querySelector('[data-sprite-id="rope"] img[src="./sprites/rope.png"]')).toBeTruthy();
    expect(container.querySelector('[data-sprite-id="emerald"] img[src="./sprites/emerald.png"]')).toBeTruthy();
    expect(container.querySelector('[data-sprite-id="chalice"] img[src="./sprites/chalice.png"]')).toBeTruthy();
    expect(container.querySelector('[data-sprite-id="gold_nugget"] svg')).toBeTruthy();
    expect(screen.queryByText('🪢')).toBeNull();
    expect(screen.queryByText('🟩')).toBeNull();
    expect(screen.queryByText('🏆')).toBeNull();
    expect(screen.queryByText('🪙')).toBeNull();

    localStorage.clear();
  });

  it('CaveVisibility renders explored mask polygons differently for Easy (revealed), Normal/Hard (fog), and Expert (darkness)', () => {
    const explored = ['10,10 30,10 30,30 10,30'];
    const baseProps = {
      heroPos: { x: 50, y: 50 },
      polygon: [{ x: 40, y: 40 }, { x: 60, y: 40 }, { x: 60, y: 60 }],
      exploredPolygons: explored,
      gameTime: 0
    };

    const { rerender } = render(<CaveVisibility {...baseProps} darknessMode="revealed" />);
    expect(screen.getByTestId('cave-darkness-overlay').getAttribute('data-darkness-mode')).toBe('revealed');
    expect(screen.getByTestId('explored-mask-0').getAttribute('fill')).toBe('black');

    rerender(<CaveVisibility {...baseProps} darknessMode="fog" />);
    expect(screen.getByTestId('cave-darkness-overlay').getAttribute('data-darkness-mode')).toBe('fog');
    expect(screen.getByTestId('explored-mask-0').getAttribute('fill')).toBe('#8f8f8f');

    rerender(<CaveVisibility {...baseProps} darknessMode="darkness" />);
    expect(screen.getByTestId('cave-darkness-overlay').getAttribute('data-darkness-mode')).toBe('darkness');
    expect(screen.queryByTestId('explored-mask-0')).toBeNull();
  });

  it('defaults every level to Normal when switching in Settings and remembers last-used settings per level', async () => {
    const onGenerateNew = vi.fn();
    const initialSettings = getDefaultSettingsForLevel('underground');

    function MenuHarness() {
      const [menuView, setMenuView] = React.useState('settings');
      const [menuSettings, setMenuSettings] = React.useState(initialSettings);
      const [debugMode, setDebugMode] = React.useState(false);
      const [lightingSettings, setLightingSettings] = React.useState({
        radius: 50,
        blur: 0.45,
        darknessColor: '#080604',
        darknessOpacity: 0.95,
        ambientColor: '#ffaa3c',
        ambientOpacity: 0.06,
        flickerIntensity: 1.0
      });
      return (
        <GameMenu
          isOpen
          onClose={() => {}}
          menuView={menuView}
          setMenuView={setMenuView}
          dict={STRINGS.en}
          lang="en"
          levelDictionary={LEVEL_REGISTRY}
          menuSettings={menuSettings}
          setMenuSettings={setMenuSettings}
          onReplay={() => {}}
          onShowSolution={() => {}}
          onGenerateNew={onGenerateNew}
          isVictorious={false}
          isDemonstrating={false}
          isAnimatingLoot={false}
          puzzle={null}
          debugMode={debugMode}
          setDebugMode={setDebugMode}
          lightingSettings={lightingSettings}
          setLightingSettings={setLightingSettings}
          activeGameSettings={initialSettings}
        />
      );
    }

    const { unmount } = render(<MenuHarness />);
    const levelSelect = screen.getByRole('combobox');

    // Switching from underground to every other level defaults to Normal (never Custom)
    const checks = [
      { id: 'deep_cave', prefix: 'preset-btn', customBadge: 'deep-cave-custom-badge' },
      { id: 'underwater', prefix: 'sea-preset', customBadge: 'sea-custom-badge' },
      { id: 'shipwreck', prefix: 'sea-preset', customBadge: 'sea-custom-badge' },
      { id: 'shipwreck_v2', prefix: 'sea-preset', customBadge: 'sea-custom-badge' },
      { id: 'home_village', prefix: 'river-preset', customBadge: 'river-custom-badge' },
      { id: 'ninja_garden', prefix: 'ninja-preset', customBadge: 'ninja-custom-badge' }
    ];

    for (const chk of checks) {
      await act(async () => {
        fireEvent.change(levelSelect, { target: { value: chk.id } });
      });
      expect(screen.getByTestId(`${chk.prefix}-easy`).getAttribute('data-filled')).toBe('true');
      expect(screen.getByTestId(`${chk.prefix}-normal`).getAttribute('data-filled')).toBe('true');
      expect(screen.getByTestId(`${chk.prefix}-hard`).getAttribute('data-filled')).toBe('false');
      if (chk.customBadge) {
        expect(screen.queryByTestId(chk.customBadge)).toBeNull();
      }
    }

    // Select Hard on deep_cave and click Generate Map -> persisted per-level
    await act(async () => {
      fireEvent.change(levelSelect, { target: { value: 'deep_cave' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('preset-btn-hard'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText(STRINGS.en.genMap));
    });
    expect(onGenerateNew).toHaveBeenCalledTimes(1);
    expect(getSavedSettingsForLevel('deep_cave').steps).toBe(12);
    // Other levels remain at Normal
    expect(getSavedSettingsForLevel('underwater').steps).toBe(6);

    // Remount fresh MenuHarness and switch to deep_cave -> recalls Hard (3 stars)
    unmount();
    render(<MenuHarness />);
    await act(async () => {
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'deep_cave' } });
    });
    expect(screen.getByTestId('preset-btn-hard').getAttribute('data-filled')).toBe('true');
    expect(screen.getByTestId('preset-btn-expert').getAttribute('data-filled')).toBe('false');
    expect(screen.queryByTestId('deep-cave-custom-badge')).toBeNull();
  });

  it('checks for PWA updates manually from the Debug menu and throttles automatic foreground checks', async () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const reg = { installing: null, waiting: null, update: updateMock };
    attachPwaRegistration(reg, '/sw.js');
    expect(getPwaUpdateState().status).toBe('up-to-date');

    // Immediate automatic foreground check is throttled within 60s
    await checkForAppUpdate({ manual: false });
    expect(updateMock).not.toHaveBeenCalled();

    // Advancing 61s allows an automatic foreground visibility check
    await act(async () => {
      vi.advanceTimersByTime(61_000);
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(updateMock).toHaveBeenCalledTimes(1);

    // Clicking "Check for Updates" inside Debug menu runs immediately (bypasses throttle)
    const noop = () => {};
    render(
      <GameMenu
        isOpen
        onClose={noop}
        menuView="lighting"
        setMenuView={noop}
        dict={STRINGS.he}
        lang="he"
        levelDictionary={LEVEL_REGISTRY}
        menuSettings={getDefaultSettingsForLevel('underground')}
        setMenuSettings={noop}
        onReplay={noop}
        onShowSolution={noop}
        onGenerateNew={noop}
        isVictorious={false}
        isDemonstrating={false}
        isAnimatingLoot={false}
        puzzle={null}
        debugMode={false}
        setDebugMode={noop}
        lightingSettings={{
          radius: 50,
          blur: 0.45,
          darknessColor: '#080604',
          darknessOpacity: 0.95,
          ambientColor: '#ffaa3c',
          ambientOpacity: 0.06,
          flickerIntensity: 1.0
        }}
        setLightingSettings={noop}
      />
    );

    const checkBtn = screen.getByTestId('check-updates-btn');
    expect(checkBtn).toBeDefined();

    reg.waiting = {};
    await act(async () => {
      fireEvent.click(checkBtn);
      await Promise.resolve();
    });
    expect(updateMock).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('pwa-update-status').textContent).toBe(STRINGS.he.updateApplying);
  });

  it('checks immediately on startup, nudges waiting SW, and restarts automatically when version.json is newer', async () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const unregisterMock = vi.fn().mockResolvedValue(true);
    const reloadMock = vi.fn();
    setPwaReloadHandlerForTests(reloadMock);

    // 1. Startup with checkImmediately=true fetches /sw.js and /version.json; newer version triggers recovery + restart
    const fetchMock = vi.fn().mockImplementation(async (url) => {
      if (String(url).includes('version.json')) {
        return {
          ok: true,
          json: async () => ({ version: 'v99.99.99-r9999-deadbeef' })
        };
      }
      return { ok: true };
    });
    vi.stubGlobal('fetch', fetchMock);

    const reg = { installing: null, waiting: null, update: updateMock, unregister: unregisterMock };
    await act(async () => {
      attachPwaRegistration(reg, '/sw.js', { checkImmediately: true });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(unregisterMock).toHaveBeenCalledTimes(1);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(getPwaUpdateState().status).toBe('updating');

    // 2. Waiting worker on attach is nudged with SKIP_WAITING immediately
    resetPwaUpdateMonitorForTests();
    const postMessageMock = vi.fn();
    const regWithWaiting = {
      installing: null,
      waiting: { postMessage: postMessageMock },
      update: vi.fn().mockResolvedValue(undefined)
    };
    attachPwaRegistration(regWithWaiting, '/sw.js');
    expect(postMessageMock).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(getPwaUpdateState().status).toBe('updating');
  });

  it('River Crossing timber trees do not render a floating guarded log item', () => {
    const riverLevel = LEVEL_REGISTRY.home_village;
    const timberTree = {
      id: 'timber_tree_0',
      name: 'Timber Pine',
      emoji: '🌲',
      requires: ['axe'],
      keepRequires: ['axe'],
      reqType: 'AND',
      reward: 'wood',
      rewardCount: 1,
      zone: 2,
      x: 24,
      y: 23
    };
    render(
      <GameEntity
        ent={timberTree}
        puzzle={{ startItems: [], goalEntityId: 'raft_dock', puzzleEntities: [timberTree] }}
        level={riverLevel}
        defeated={[]}
        alertEntityId={null}
        alertReason={null}
        selectedEntityId={null}
        animatingEntities={[]}
        buriedEntities={[]}
        inkFogEntities={new Set()}
        unlockedZones={[1, 2]}
        visibleEntitiesSet={null}
        wallSegments={[]}
        displayPlayerPos={{ x: 24, y: 26 }}
        breakingRockIds={[]}
        getCustomEntityMovement={() => null}
        handleInteract={() => {}}
        dict={STRINGS.en}
      />
    );

    const entityRoot = screen.getByTestId('entity-timber_tree_0');
    expect(within(entityRoot).queryByTestId('guarded-reward-center')).toBeNull();
    expect(within(entityRoot).getByTestId('standing-timber-tree')).toBeTruthy();
  });
});
