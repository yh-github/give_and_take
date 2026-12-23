// @vitest-environment happy-dom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import App from '../index.jsx';
import GameInstance from '../src/components/GameInstance.tsx';
import LEVEL_REGISTRY from '../src/levels/index.js';
import STRINGS from '../src/strings.js';
import { loadFrozenPuzzle, makeFrozenSavePayload } from './fixtures/puzzleFixtures.ts';
import {
  createSavePayload,
  validateSaveState,
  saveToAutoSave,
  getAutoSave,
  clearAutoSave,
  exportStateToString,
  importStateFromString,
  AUTOSAVE_STORAGE_KEY,
  SAVE_STATE_VERSION
} from '../src/logic/saveState.js';

describe('Save & Auto-Save System', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  describe('saveState logic unit tests', () => {
    it('creates a valid save payload and validates it successfully', () => {
      const puzzle = loadFrozenPuzzle('underground');
      expect(puzzle).toBeDefined();

      const payload = createSavePayload({
        levelId: 'underground',
        targetSteps: 5,
        numDiggers: 0,
        puzzle,
        inventory: ['pickaxe', 'mushroom'],
        unlockedZones: [1, 2],
        defeated: ['preset_pick_42_16'],
        pathHistory: [{ x: 50, y: 14, zone: 1 }]
      });

      expect(payload.version).toBe(SAVE_STATE_VERSION);
      expect(payload.levelId).toBe('underground');
      expect(payload.game.inventory).toEqual(['pickaxe', 'mushroom']);
      expect(payload.game.unlockedZones).toEqual([1, 2]);
      expect(payload.game.defeated).toEqual(['preset_pick_42_16']);
      expect(payload.inventory).toBeUndefined();

      const validation = validateSaveState(payload, LEVEL_REGISTRY);
      expect(validation.valid).toBe(true);
    });

    it('preserves hasUnlockedMerman on underwater saves and rejects legacy v1 underwater saves as incompatible', () => {
      const puzzle = loadFrozenPuzzle('underwater');
      const v3Payload = createSavePayload({
        levelId: 'underwater',
        targetSteps: 4,
        numDiggers: 0,
        puzzle,
        inventory: ['comb'],
        pathHistory: [{ x: 50, y: 14, zone: 1 }],
        hasUnlockedMerman: true,
        isTransformed: false
      });
      expect(v3Payload.version).toBe(SAVE_STATE_VERSION);
      expect(v3Payload.hasUnlockedMerman).toBe(true);
      expect(validateSaveState(v3Payload, LEVEL_REGISTRY).valid).toBe(true);
      // A v2 Under the Sea save (same air and merman rules) still loads.
      expect(validateSaveState({ ...v3Payload, version: 2 }, LEVEL_REGISTRY).valid).toBe(true);

      const legacyV1Underwater = { ...v3Payload, version: 1 };
      const legacyCheck = validateSaveState(legacyV1Underwater, LEVEL_REGISTRY);
      expect(legacyCheck.valid).toBe(false);
      expect(legacyCheck.versionMismatch).toBe(true);
    });

    it('rejects invalid or corrupted save payloads', () => {
      expect(validateSaveState(null).valid).toBe(false);
      expect(validateSaveState({}).valid).toBe(false);
      expect(validateSaveState({ levelId: 'invalid_realm', puzzle: {} }, LEVEL_REGISTRY).valid).toBe(false);
      expect(validateSaveState({ levelId: 'underground', puzzle: { puzzleEntities: [] } }).valid).toBe(false);
    });

    it('saves to and reads from localStorage via autosave functions', () => {
      const puzzle = loadFrozenPuzzle('underground');
      const payload = createSavePayload({
        levelId: 'underground',
        targetSteps: 5,
        numDiggers: 0,
        puzzle,
        inventory: ['gem'],
        pathHistory: [{ x: 50, y: 2, zone: 1 }]
      });

      const savedOk = saveToAutoSave(payload);
      expect(savedOk).toBe(true);

      const loaded = getAutoSave(LEVEL_REGISTRY);
      expect(loaded).toBeDefined();
      expect(loaded.game.inventory).toEqual(['gem']);

      clearAutoSave();
      expect(getAutoSave(LEVEL_REGISTRY)).toBeNull();
    });

    it('exports to and imports from JSON string correctly', () => {
      const puzzle = loadFrozenPuzzle('underground');
      const payload = createSavePayload({
        levelId: 'underground',
        targetSteps: 5,
        numDiggers: 0,
        puzzle,
        inventory: ['rope', 'relic'],
        pathHistory: [{ x: 50, y: 2, zone: 1 }]
      });

      const exportedStr = exportStateToString(payload);
      expect(typeof exportedStr).toBe('string');
      expect(exportedStr).toContain('"levelId": "underground"');

      const importRes = importStateFromString(exportedStr, LEVEL_REGISTRY);
      expect(importRes.success).toBe(true);
      expect(importRes.state.game.inventory).toEqual(['rope', 'relic']);

      const badImport = importStateFromString('invalid json {{{', LEVEL_REGISTRY);
      expect(badImport.success).toBe(false);
      expect(badImport.error).toBeDefined();
    });
  });

  describe('GameMenu Export & Import UI tests', () => {
    it('allows opening export view, copying state, and returning to menu', async () => {
      render(<App autoResumePrompt={false} initialSavedState={makeFrozenSavePayload('underground')} />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      // Open settings menu
      const gearBtn = screen.getByText('⚙️');
      await act(async () => {
        fireEvent.click(gearBtn);
      });

      // Click Export Game State
      const exportBtn = screen.getByText(STRINGS.he.exportState);
      await act(async () => {
        fireEvent.click(exportBtn);
      });

      // Export view should show textarea with valid JSON
      const textarea = document.querySelector('textarea');
      expect(textarea).toBeDefined();
      expect(textarea.value).toContain('"levelId": "underground"');

      // Click copy button
      const copyBtn = screen.getByText(STRINGS.he.copyToClipboard);
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      // Back button returns to main menu
      const backBtn = screen.getByText(STRINGS.he.back);
      await act(async () => {
        fireEvent.click(backBtn);
      });

      expect(screen.getByText(STRINGS.he.exportState)).toBeDefined();
    });

    it('handles import state with valid and invalid JSON', async () => {
      render(<App autoResumePrompt={false} initialSavedState={makeFrozenSavePayload('underground')} />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      const gearBtn = screen.getByText('⚙️');
      await act(async () => {
        fireEvent.click(gearBtn);
      });

      const importBtn = screen.getByText(STRINGS.he.importState);
      await act(async () => {
        fireEvent.click(importBtn);
      });

      const textarea = document.querySelector('textarea');
      const loadBtn = screen.getByText(STRINGS.he.loadState);

      // Attempt loading invalid JSON
      await act(async () => {
        fireEvent.change(textarea, { target: { value: 'not valid json' } });
        fireEvent.click(loadBtn);
      });

      expect(screen.getByText(/⚠️/)).toBeDefined();

      // Now create valid JSON and import
      const puzzle = loadFrozenPuzzle('underground');
      const validPayload = createSavePayload({
        levelId: 'underground',
        targetSteps: 5,
        numDiggers: 0,
        puzzle,
        inventory: ['bone', 'pickaxe'],
        pathHistory: [{ x: 50, y: 10, zone: 1 }]
      });

      await act(async () => {
        fireEvent.change(textarea, { target: { value: JSON.stringify(validPayload) } });
        fireEvent.click(loadBtn);
        vi.advanceTimersByTime(500);
      });

      // Menu closes upon successful import
      expect(screen.queryByText(STRINGS.he.importTitle)).toBeNull();
    });

    it('allows loading game state by uploading a JSON file', async () => {
      render(<App autoResumePrompt={false} initialSavedState={makeFrozenSavePayload('underground')} />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      const gearBtn = screen.getByText('⚙️');
      await act(async () => {
        fireEvent.click(gearBtn);
      });

      const importBtn = screen.getByText(STRINGS.he.importState);
      await act(async () => {
        fireEvent.click(importBtn);
      });

      // Verify Upload File button is visible
      const uploadBtn = screen.getByText(STRINGS.he.uploadFile);
      expect(uploadBtn).toBeDefined();

      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).toBeDefined();

      const puzzle = loadFrozenPuzzle('underground');
      const validPayload = createSavePayload({
        levelId: 'underground',
        targetSteps: 5,
        numDiggers: 0,
        puzzle,
        inventory: ['gem', 'crystal'],
        pathHistory: [{ x: 50, y: 10, zone: 1 }]
      });

      const file = new File([JSON.stringify(validPayload)], 'save.json', { type: 'application/json' });

      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [file] } });
      });

      // Wait for FileReader asynchronous task in happy-dom
      await act(async () => {
        await new Promise(r => setTimeout(r, 50));
        vi.advanceTimersByTime(500);
      });

      // Menu closes upon successful file upload and import
      expect(screen.queryByText(STRINGS.he.importTitle)).toBeNull();
    });
  });

  describe('Saves from before the engine state (v2: flat fields + historyStack)', () => {
    it('resumes a v2 save, re-saves it as v3, and undoes into its saved history', async () => {
      const river = LEVEL_REGISTRY.home_village;
      const puzzle = loadFrozenPuzzle('home_village');
      const camp = { ...river.campPos, zone: 1 };
      const { game: _game, history: _history, ...common } = createSavePayload({
        levelId: 'home_village',
        targetSteps: 4,
        numDiggers: 0,
        puzzle,
        pathHistory: [camp]
      });
      // As the game wrote it before Phase 2: the backpack, chest and progress (and the same in every undo
      // entry) as flat fields, with `Date.now() + Math.random()` uids.
      const v2Save = {
        ...common,
        version: 2,
        inventory: ['apple', 'apple', 'bread'],
        campItems: [{ uid: 1765000000000.25, id: 'gold', x: camp.x, y: camp.y, inChest: true }],
        defeated: [],
        unlockedZones: [1],
        historyStack: [{
          inventory: ['apple', 'apple', 'bread', 'gold'],
          defeated: [],
          unlockedZones: [1],
          campItems: [],
          pathHistory: [camp],
          envItemState: 'active',
          inkFogEntities: []
        }]
      };
      expect(validateSaveState(v2Save, LEVEL_REGISTRY).valid).toBe(true);

      render(
        <GameInstance
          level={river}
          targetSteps={4}
          numDiggers={0}
          onGenerateNew={() => {}}
          onLoadState={() => {}}
          savedState={v2Save}
          lang="en"
          setLang={() => {}}
        />
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId('camp-chest-btn'));
      });
      expect(screen.getByTestId('camp-chest-count').textContent).toBe('1');
      expect(screen.getByTestId('backpack-move-all-apple')).toBeDefined();

      const resaved = getAutoSave(LEVEL_REGISTRY);
      expect(resaved.version).toBe(SAVE_STATE_VERSION);
      expect(resaved.inventory).toBeUndefined();
      expect(resaved.game.inventory).toEqual(['apple', 'apple', 'bread']);
      expect(resaved.game.campItems.map(ci => ci.id)).toEqual(['gold']);
      expect(resaved.history).toHaveLength(1);
      expect(resaved.history[0].game.inventory).toEqual(['apple', 'apple', 'bread', 'gold']);

      await act(async () => {
        fireEvent.click(screen.getByTitle('Undo'));
      });
      const undone = getAutoSave(LEVEL_REGISTRY);
      expect(undone.game.inventory).toEqual(['apple', 'apple', 'bread', 'gold']);
      expect(undone.game.campItems).toEqual([]);
      expect(undone.history).toHaveLength(0);
    });
  });

  describe('Auto-save & Resume Prompt tests', () => {
    it('prompts the user to continue when an auto-save exists upon re-entering the game', async () => {
      const puzzle = loadFrozenPuzzle('underground');
      const payload = createSavePayload({
        levelId: 'underground',
        targetSteps: 5,
        numDiggers: 0,
        puzzle,
        inventory: ['crystal', 'emerald'],
        unlockedZones: [1, 2],
        defeated: ['rock_left_1'],
        pathHistory: [{ x: 36, y: 22, zone: 1 }]
      });

      saveToAutoSave(payload);

      render(<App autoResumePrompt={true} />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      // Resume prompt should appear
      expect(screen.getByText(STRINGS.he.continueTitle)).toBeDefined();
      expect(screen.getByText(STRINGS.he.continueBtn)).toBeDefined();
      expect(screen.getByText(STRINGS.he.newGameBtn)).toBeDefined();

      // Click Continue Game
      const continueBtn = screen.getByText(STRINGS.he.continueBtn);
      await act(async () => {
        fireEvent.click(continueBtn);
        vi.advanceTimersByTime(500);
      });

      // Modal is dismissed and game resumes
      expect(screen.queryByText(STRINGS.he.continueTitle)).toBeNull();
    });

    it('clears autosave and starts new game when user declines resume prompt', async () => {
      const puzzle = loadFrozenPuzzle('underground');
      const payload = createSavePayload({
        levelId: 'underground',
        targetSteps: 5,
        numDiggers: 0,
        puzzle,
        inventory: ['relic'],
        pathHistory: [{ x: 50, y: 2, zone: 1 }]
      });

      saveToAutoSave(payload);

      render(<App autoResumePrompt={true} defaultLevelId="home_village" />);

      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      expect(screen.getByText(STRINGS.he.continueTitle)).toBeDefined();

      // Click Start New Game
      const newGameBtn = screen.getByText(STRINGS.he.newGameBtn);
      await act(async () => {
        fireEvent.click(newGameBtn);
        vi.advanceTimersByTime(500);
      });

      expect(screen.queryByText(STRINGS.he.continueTitle)).toBeNull();
      expect(localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();
    });
  });
});
