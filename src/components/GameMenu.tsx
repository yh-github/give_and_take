import React, { useState, useEffect, useRef, type ChangeEvent, type Dispatch, type SetStateAction } from 'react';
import {
  LevelDifficultyEditor,
  resolveFinalSettingsForSubmit
} from './DifficultyControls.tsx';
import {
  normalizeDeepCaveSettings
} from '../levels/deep_cave/presets.ts';
import {
  normalizeUndergroundSettings,
  resolveCaveDarknessMode,
  type CaveDarknessMode
} from '../levels/cave_shared/presets.ts';
import {
  detectSeaPresetId,
  normalizeSeaSettings
} from '../levels/sea_shared/presets.ts';
import {
  detectRiverPresetId,
  normalizeRiverSettings
} from '../levels/river_crossing/presets.ts';
import {
  detectHomeIslandPresetId,
  normalizeHomeIslandSettings
} from '../levels/home_island/presets.ts';
import {
  detectDeepCavePresetId
} from '../levels/deep_cave/presets.ts';
import {
  detectUndergroundPresetId
} from '../levels/cave_shared/presets.ts';
import {
  resolveNinjaGardenSettings
} from '../levels/ninja_garden/presets.ts';
import { stepDownDifficulty } from '../logic/campaign.ts';
import {
  getSavedSettingsForLevel,
  normalizeSettingsForLevel,
  saveSettingsForLevel
} from '../logic/levelSettings.ts';
import {
  checkForAppUpdate,
  getPwaUpdateState,
  subscribePwaUpdateState,
  type PwaUpdateState
} from '../logic/pwaUpdates.ts';
import type {
  ActiveGameSettings,
  CampaignPresetId,
  DeepCavePresetId,
  GameMode,
  ImportStateResult,
  LanguageCode,
  LevelRegistry,
  LightingSettings,
  MenuView,
  PuzzleData,
  TranslationDictionary
} from '../types/index.ts';

export const GAME_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : 'dev';

export const DEFAULT_LIGHTING: LightingSettings = {
  radius: 50,
  blur: 0.45,
  darknessColor: '#080604',
  darknessOpacity: 0.95,
  ambientColor: '#ffaa3c',
  ambientOpacity: 0.06,
  flickerIntensity: 1.0
};

export interface GenerationFailedScreenProps {
  dict: TranslationDictionary;
  failureHint?: string | null;
  onOpenSettings: () => void;
}

export function GenerationFailedScreen({
  dict,
  failureHint = null,
  onOpenSettings
}: GenerationFailedScreenProps) {
  return (
    <div className="min-h-screen bg-stone-900 flex flex-col items-center justify-center font-serif relative p-4 text-center">
      <div className="text-red-500 text-3xl font-black mb-4">{dict.genFailedTitle}</div>
      <div className="text-stone-300 max-w-md">{dict.genFailedDesc}</div>
      {failureHint && (
        <div className="mt-4 max-w-md bg-amber-950/70 border border-amber-600/70 text-amber-200 px-4 py-3 rounded-xl text-sm font-sans">
          {failureHint}
        </div>
      )}
      <button 
        onClick={onOpenSettings} 
        className="mt-8 bg-stone-700 p-4 rounded-xl text-white font-bold hover:bg-stone-600 transition-colors z-[100] relative"
      >
        {dict.openSettings}
      </button>
    </div>
  );
}

export interface GeneratingScreenProps {
  dict: TranslationDictionary;
  isDeepCave?: boolean;
}

export function GeneratingScreen({ dict, isDeepCave = false }: GeneratingScreenProps) {
  const message = isDeepCave && dict.carvingCave ? dict.carvingCave : dict.generating;
  return (
    <div className="min-h-screen bg-stone-900 flex flex-col items-center justify-center font-serif relative">
      <div className="absolute inset-0 bg-stone-900 opacity-80 z-40 backdrop-blur" />
      <div className="text-amber-500 text-3xl font-black z-50 animate-pulse tracking-widest uppercase shadow-black drop-shadow-lg border-y-2 border-amber-500 py-4 px-12 text-center">
        {message}
      </div>
    </div>
  );
}

export interface GameMenuProps {
  isOpen: boolean;
  onClose: () => void;
  menuView: MenuView;
  setMenuView: Dispatch<SetStateAction<MenuView>>;
  dict: TranslationDictionary;
  lang: LanguageCode;
  setLang?: Dispatch<SetStateAction<LanguageCode>>;
  levelDictionary: LevelRegistry;
  menuSettings: ActiveGameSettings;
  setMenuSettings: Dispatch<SetStateAction<ActiveGameSettings>>;
  onReplay: () => void;
  onShowSolution: () => void;
  onGenerateNew: (settings: ActiveGameSettings) => void;
  onExportState?: (() => string) | null;
  onImportState?: ((raw: string) => ImportStateResult) | null;
  isVictorious: boolean;
  isDemonstrating: boolean;
  isAnimatingLoot: boolean;
  puzzle: PuzzleData | null;
  debugMode: boolean;
  setDebugMode: Dispatch<SetStateAction<boolean>>;
  lightingSettings: LightingSettings;
  setLightingSettings: Dispatch<SetStateAction<LightingSettings>>;
  currentLevelId?: string | null;
  activeGameSettings?: ActiveGameSettings | null;
  caveDarknessMode?: CaveDarknessMode | null;
  gameMode?: GameMode;
  campaignDifficulty?: CampaignPresetId | null;
  onReturnToMap?: (() => void) | null;
  onReturnToMainMenu?: (() => void) | null;
}

export function GameMenu({
  isOpen,
  onClose,
  menuView,
  setMenuView,
  dict,
  lang,
  setLang,
  levelDictionary,
  menuSettings,
  setMenuSettings,
  onReplay,
  onShowSolution,
  onGenerateNew,
  onExportState,
  onImportState,
  isVictorious,
  isDemonstrating,
  isAnimatingLoot,
  puzzle,
  debugMode,
  setDebugMode,
  lightingSettings,
  setLightingSettings,
  currentLevelId = null,
  activeGameSettings = null,
  caveDarknessMode = null,
  gameMode = 'single',
  campaignDifficulty = null,
  onReturnToMap = null,
  onReturnToMainMenu = null
}: GameMenuProps) {
  const [copied, setCopied] = useState(false);
  const [exportString, setExportString] = useState('');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pwaUpdateState, setPwaUpdateState] = useState<PwaUpdateState>(() => getPwaUpdateState());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const levelDraftsRef = useRef<Record<string, ActiveGameSettings>>({});

  useEffect(() => subscribePwaUpdateState(setPwaUpdateState), []);

  const handleSelectLevel = (newLevelId: string) => {
    levelDraftsRef.current[menuSettings.levelId] = normalizeSettingsForLevel(
      menuSettings.levelId,
      menuSettings
    );
    const nextSettings =
      levelDraftsRef.current[newLevelId] || getSavedSettingsForLevel(newLevelId);
    setMenuSettings(nextSettings);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        setImportText(content);
        const res = onImportState ? onImportState(content) : { success: false, error: 'No handler' };
        if (res && res.success) {
          setImportText('');
          setImportError(null);
          onClose();
        } else {
          setImportError(res?.error || dict.invalidState || 'Invalid state');
        }
      }
    };
    reader.onerror = () => {
      setImportError('Failed to read file');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  useEffect(() => {
    if (menuView === 'export' && onExportState) {
      setExportString(onExportState());
    }
  }, [menuView, onExportState]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCopy = async () => {
    const text = exportString || (onExportState ? onExportState() : '');
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const text = exportString || (onExportState ? onExportState() : '');
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `give_and_take_save_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = () => {
    setImportError(null);
    if (!importText.trim()) {
      setImportError(dict.invalidState || 'Invalid state');
      return;
    }
    const res = onImportState ? onImportState(importText) : { success: false, error: 'No handler' };
    if (res && res.success) {
      setImportText('');
      setImportError(null);
      onClose();
    } else {
      setImportError(res?.error || dict.invalidState || 'Invalid state');
    }
  };

  if (!isOpen) return null;

  const currentSource = activeGameSettings || {
    levelId: currentLevelId || menuSettings.levelId,
    steps: menuSettings.steps,
    diggers: menuSettings.diggers,
    deepCaveSettings: (puzzle?.settings as Record<string, any> | undefined) || menuSettings.deepCaveSettings || null
  };
  const activeLevelId = currentSource.levelId;
  const activeLevelLabel = dict.levels[activeLevelId] || levelDictionary[activeLevelId]?.name || activeLevelId;
  let activeDiffId: DeepCavePresetId | null = null;
  let currentSummaryChips: string[] = [];

  if (activeLevelId === 'deep_cave') {
    const dc = normalizeDeepCaveSettings(
      currentSource.deepCaveSettings ||
        (puzzle?.settings as Record<string, any> | undefined) ||
        { targetSteps: currentSource.steps, numDiggers: currentSource.diggers }
    );
    activeDiffId = detectDeepCavePresetId(dc);
    const dMode = caveDarknessMode || resolveCaveDarknessMode('deep_cave', dc);
    currentSummaryChips = [
      `${dict.stepsLabel || 'Steps'}: ${dc.targetSteps}`,
      `${dc.rows}×${dc.cols}`,
      ...(dc.numDiggers > 0 ? [`🐭 ${dc.numDiggers}`] : []),
      ...(dict.darknessModes?.[dMode] ? [dict.darknessModes[dMode]] : [])
    ];
  } else if (activeLevelId === 'underground') {
    const ug = normalizeUndergroundSettings(
      currentSource.deepCaveSettings ||
        (puzzle?.settings as Record<string, any> | undefined) ||
        { targetSteps: currentSource.steps, numDiggers: currentSource.diggers }
    );
    activeDiffId = detectUndergroundPresetId(ug);
    const dMode = caveDarknessMode || resolveCaveDarknessMode('underground', ug);
    currentSummaryChips = [
      `${dict.stepsLabel || 'Steps'}: ${ug.targetSteps}`,
      ...(ug.numDiggers > 0 ? [`🐭 ${ug.numDiggers}`] : []),
      ...(dict.darknessModes?.[dMode] ? [dict.darknessModes[dMode]] : [])
    ];
  } else if (activeLevelId === 'underwater' || activeLevelId === 'shipwreck' || activeLevelId === 'shipwreck_v2') {
    const sea = normalizeSeaSettings({
      targetSteps: currentSource.steps,
      numDiggers: currentSource.diggers
    });
    activeDiffId = detectSeaPresetId(sea);
    currentSummaryChips = [
      `${dict.stepsLabel || 'Steps'}: ${sea.targetSteps}`,
      ...(sea.numDiggers > 0 ? [`🐙 ${sea.numDiggers}`] : [])
    ];
  } else if (activeLevelId === 'ninja_garden') {
    const ng = resolveNinjaGardenSettings(currentSource.steps, currentSource.deepCaveSettings || null);
    activeDiffId = ng.presetId;
    currentSummaryChips = [`⛩️ ${ng.portalSections}`, `🥷 ${ng.ninjaCount}`, `🦉 ${ng.critterCount}`];
  } else if (activeLevelId === 'home_island') {
    const home = normalizeHomeIslandSettings({
      targetSteps: currentSource.steps,
      numDiggers: currentSource.diggers
    });
    activeDiffId = detectHomeIslandPresetId(home);
    currentSummaryChips = [
      `${dict.stepsLabel || 'Steps'}: ${home.targetSteps}`,
      ...(home.numDiggers > 0 ? [`🦀 ${home.numDiggers}`] : [])
    ];
  } else if (activeLevelId === 'river_crossing') {
    const river = normalizeRiverSettings({
      targetSteps: currentSource.steps,
      numDiggers: currentSource.diggers
    });
    activeDiffId = detectRiverPresetId(river);
    currentSummaryChips = [
      `${dict.stepsLabel || 'Steps'}: ${river.targetSteps}`,
      ...(river.numDiggers > 0 ? [`🐶 ${river.numDiggers}`] : [])
    ];
  }

  const renderLanguageToggle = () => {
    if (!setLang || (menuView !== 'main' && menuView !== 'settings')) return null;
    return (
      <div className="flex gap-1.5 items-center justify-self-end">
        <button
          type="button"
          onClick={() => setLang('he')}
          className={`w-8 h-8 rounded-full border-2 ${lang === 'he' ? 'border-amber-400 scale-105 shadow-lg' : 'border-stone-600 opacity-55 hover:opacity-85'} flex items-center justify-center bg-stone-900 transition-all cursor-pointer`}
          title="עברית"
          aria-label="עברית"
        >
          🇮🇱
        </button>
        <button
          type="button"
          onClick={() => setLang('en')}
          className={`w-8 h-8 rounded-full border-2 ${lang === 'en' ? 'border-amber-400 scale-105 shadow-lg' : 'border-stone-600 opacity-55 hover:opacity-85'} flex items-center justify-center bg-stone-900 transition-all cursor-pointer`}
          title="English"
          aria-label="English"
        >
          🇺🇸
        </button>
      </div>
    );
  };

  const headerTitle =
    menuView === 'main'
      ? dict.menu
      : menuView === 'settings'
        ? dict.settings
        : menuView === 'export'
          ? dict.exportTitle
          : menuView === 'import'
            ? dict.importTitle
            : dict.advancedDebug || '🛠️ Advanced / Debug';

  const isWideView = menuView === 'settings' || menuView === 'lighting';

  const handleGenerateFromSettings = () => {
    const nextSettings = resolveFinalSettingsForSubmit(menuSettings);
    saveSettingsForLevel(nextSettings);
    onGenerateNew(nextSettings);
  };

  const restartLowerDiff =
    gameMode === 'campaign' && campaignDifficulty && campaignDifficulty !== 'easy'
      ? stepDownDifficulty(campaignDifficulty)
      : null;

  return (
    <div
      className="absolute inset-0 z-[300] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 font-serif"
      dir={lang === 'he' ? 'rtl' : 'ltr'}
    >
      <div
        className={`bg-stone-800 border-4 border-stone-600 rounded-3xl ${
          isWideView ? 'max-w-lg' : 'max-w-md'
        } w-full max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-stone-200`}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-5 sm:px-6 pt-4 pb-3 border-b-2 border-stone-600 shrink-0">
          <div aria-hidden="true" />
          <h2
            className={`${
              menuView === 'lighting' ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
            } font-black text-amber-500 text-center leading-tight`}
          >
            {headerTitle}
          </h2>
          <div className="flex justify-end">{renderLanguageToggle()}</div>
        </div>

        {menuView === 'main' ? (
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-4 flex flex-col gap-3 custom-scrollbar">
            <div
              data-testid="current-game-settings-summary"
              className="bg-stone-900/75 border border-stone-700 rounded-2xl px-3.5 py-2.5 text-xs font-sans flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-400 font-bold uppercase tracking-wider">
                  {dict.currentGame || 'Current Map'}
                </span>
                <span className="flex items-center gap-1.5 font-bold text-amber-300">
                  <span>{activeLevelLabel}</span>
                  {activeDiffId && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-950 border border-amber-600/70 text-amber-200 text-[11px]">
                      {dict.presets?.[activeDiffId] || activeDiffId}
                    </span>
                  )}
                </span>
              </div>
              {currentSummaryChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px] text-stone-300">
                  {currentSummaryChips.map((chip, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded-md bg-stone-800 border border-stone-700/80">
                      {chip}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={onReplay}
              className="w-full bg-stone-600 py-3 rounded-xl font-bold text-lg hover:bg-stone-500 shadow-lg border-b-4 border-stone-800 active:border-b-0 active:translate-y-1 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{dict.restart}</span>
              {restartLowerDiff && (
                <span
                  data-testid="restart-lower-difficulty-badge"
                  className="text-xs font-sans font-bold px-2 py-0.5 rounded-full bg-amber-950/90 border border-amber-500/70 text-amber-200"
                >
                  {dict.campaignRestartLowerHint.replace('{diff}', dict.presets?.[restartLowerDiff] || restartLowerDiff)}
                </span>
              )}
            </button>
            <button
              onClick={onShowSolution}
              disabled={isVictorious || isDemonstrating || isAnimatingLoot || !puzzle}
              className="w-full bg-indigo-600 py-3 rounded-xl font-bold text-lg hover:bg-indigo-500 shadow-lg border-b-4 border-indigo-800 active:border-b-0 active:translate-y-1 disabled:opacity-50 cursor-pointer"
            >
              {dict.showSolution}
            </button>
            {gameMode === 'campaign' && onReturnToMap ? (
              <button
                type="button"
                data-testid="menu-return-to-map-btn"
                onClick={onReturnToMap}
                className="w-full bg-amber-600 py-3 rounded-xl font-bold text-lg hover:bg-amber-500 shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-1 cursor-pointer"
              >
                🗺️ {dict.worldMap}
              </button>
            ) : (
              <button
                onClick={() => {
                  if (activeGameSettings) {
                    levelDraftsRef.current = { [activeGameSettings.levelId]: activeGameSettings };
                    setMenuSettings(activeGameSettings);
                  } else {
                    levelDraftsRef.current = {};
                  }
                  setMenuView('settings');
                }}
                className="w-full bg-amber-600 py-3 rounded-xl font-bold text-lg hover:bg-amber-500 shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-1 cursor-pointer"
              >
                {dict.generateMap}
              </button>
            )}

            <div className="grid grid-cols-2 gap-3 pt-0.5">
              <button
                onClick={() => { setCopied(false); setMenuView('export'); }}
                className="w-full bg-emerald-700 py-2.5 rounded-xl font-bold text-base hover:bg-emerald-600 shadow-lg border-b-4 border-emerald-900 active:border-b-0 active:translate-y-1 transition-all cursor-pointer"
              >
                {dict.exportState}
              </button>
              <button
                onClick={() => { setImportError(null); setImportText(''); setMenuView('import'); }}
                className="w-full bg-cyan-700 py-2.5 rounded-xl font-bold text-base hover:bg-cyan-600 shadow-lg border-b-4 border-cyan-900 active:border-b-0 active:translate-y-1 transition-all cursor-pointer"
              >
                {dict.importState}
              </button>
            </div>

            {onReturnToMainMenu && (
              <button
                type="button"
                data-testid="menu-return-to-title-btn"
                onClick={onReturnToMainMenu}
                className="w-full bg-stone-700/90 py-2.5 rounded-xl font-bold text-base text-stone-200 hover:bg-stone-600 shadow border-b-4 border-stone-900 active:border-b-0 active:translate-y-1 transition-all cursor-pointer"
              >
                🏠 {dict.mainMenu}
              </button>
            )}

            <button
              onClick={onClose}
              className="mt-1 text-stone-400 hover:text-white font-bold tracking-widest uppercase transition-colors cursor-pointer"
            >
              {dict.resume}
            </button>
            <div className="pt-2 border-t border-stone-700/70 flex items-center justify-between gap-2">
              <a
                href="./classic/"
                className="text-xs font-sans text-stone-400 hover:text-amber-300 underline decoration-stone-600 hover:decoration-amber-400 transition-colors"
              >
                {dict.classicEdition || 'Classic Edition (River Crossing)'}
              </a>
              <button
                type="button"
                data-testid="open-advanced-debug-btn"
                onClick={() => setMenuView('lighting')}
                className="text-xs font-sans text-stone-500 hover:text-stone-300 underline decoration-stone-700 hover:decoration-stone-400 transition-colors cursor-pointer"
              >
                {dict.advancedDebug || '🛠️ Advanced / Debug'}
              </button>
            </div>
          </div>
        ) : menuView === 'settings' ? (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-4 space-y-3.5 custom-scrollbar">
              <label className="flex flex-col gap-1.5 font-bold text-base">
                <span>{dict.level}</span>
                <select
                  className="w-full bg-stone-900 border-2 border-stone-600 rounded-xl p-2.5 outline-none focus:border-amber-500 text-amber-400 cursor-pointer"
                  value={menuSettings.levelId}
                  onChange={(e) => handleSelectLevel(e.target.value)}
                >
                  {Object.values(levelDictionary).map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>{dict.levels[lvl.id] || lvl.name}</option>
                  ))}
                </select>
              </label>

              <LevelDifficultyEditor
                settings={menuSettings}
                onChange={setMenuSettings}
                dict={dict}
              />
            </div>

            <div className="px-5 sm:px-6 pb-4 pt-3 border-t border-stone-700/70 shrink-0 flex flex-col gap-2">
              <button
                onClick={handleGenerateFromSettings}
                className="w-full bg-amber-600 py-3.5 rounded-xl font-bold text-xl hover:bg-amber-500 shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-1 cursor-pointer"
              >
                {dict.genMap}
              </button>
              <button
                onClick={() => setMenuView('main')}
                className="text-stone-400 hover:text-white font-bold tracking-widest uppercase transition-colors py-1 cursor-pointer"
              >
                {dict.back}
              </button>
            </div>
          </>
        ) : menuView === 'export' ? (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-4 flex flex-col gap-3 custom-scrollbar">
              <p className="text-sm text-stone-300 text-center leading-relaxed">{dict.exportDesc}</p>
              <textarea
                readOnly
                value={exportString}
                onFocus={(e) => e.target.select()}
                className="w-full h-44 bg-stone-900 border-2 border-stone-600 rounded-lg p-3 font-mono text-xs text-amber-300 outline-none select-all custom-scrollbar resize-none"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleCopy}
                  className="flex-1 bg-amber-600 hover:bg-amber-500 py-3 rounded-xl font-bold text-sm sm:text-base text-white shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-1 transition-all cursor-pointer"
                >
                  {copied ? dict.copied : dict.copyToClipboard}
                </button>
                <button
                  onClick={handleDownload}
                  className="bg-stone-700 hover:bg-stone-600 px-4 py-3 rounded-xl font-bold text-sm sm:text-base text-stone-200 shadow-lg border-b-4 border-stone-900 active:border-b-0 active:translate-y-1 transition-all cursor-pointer"
                  title={dict.downloadFile}
                >
                  {dict.downloadFile}
                </button>
              </div>
            </div>
            <div className="px-5 sm:px-6 pb-4 pt-2 border-t border-stone-700/70 shrink-0 flex justify-center">
              <button
                onClick={() => setMenuView('main')}
                className="text-stone-400 hover:text-white font-bold tracking-widest uppercase transition-colors py-1 cursor-pointer"
              >
                {dict.back}
              </button>
            </div>
          </>
        ) : menuView === 'import' ? (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-4 flex flex-col gap-3 custom-scrollbar">
              <p className="text-sm text-stone-300 text-center leading-relaxed">{dict.importDesc}</p>
              <input
                type="file"
                ref={fileInputRef}
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full bg-stone-700 hover:bg-stone-600 py-3 rounded-xl font-bold text-base text-stone-100 border-2 border-stone-500 shadow-md flex items-center justify-center gap-2 active:translate-y-0.5 transition-all cursor-pointer"
              >
                {dict.uploadFile || "📁 Upload File (.json)"}
              </button>

              <div className="flex items-center gap-2 my-0.5">
                <div className="flex-1 h-px bg-stone-600" />
                <span className="text-xs text-stone-400 font-sans uppercase tracking-wider">{dict.or || "or"}</span>
                <div className="flex-1 h-px bg-stone-600" />
              </div>

              <textarea
                value={importText}
                onChange={(e) => { setImportText(e.target.value); setImportError(null); }}
                placeholder={dict.pastePlaceholder}
                className="w-full h-32 bg-stone-900 border-2 border-stone-600 rounded-lg p-3 font-mono text-xs text-stone-200 outline-none focus:border-amber-500 custom-scrollbar resize-none"
              />
              {importError && (
                <div className="bg-red-950/80 border border-red-500 text-red-200 px-3 py-2 rounded-lg text-xs font-sans">
                  ⚠️ {importError}
                </div>
              )}
              <button
                onClick={handleImportSubmit}
                className="w-full bg-cyan-700 hover:bg-cyan-600 py-3 rounded-xl font-bold text-base text-white shadow-lg border-b-4 border-cyan-900 active:border-b-0 active:translate-y-1 transition-all cursor-pointer"
              >
                {dict.loadState}
              </button>
            </div>
            <div className="px-5 sm:px-6 pb-4 pt-2 border-t border-stone-700/70 shrink-0 flex justify-center">
              <button
                onClick={() => setMenuView('main')}
                className="text-stone-400 hover:text-white font-bold tracking-widest uppercase transition-colors py-1 cursor-pointer"
              >
                {dict.back}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-4 space-y-3.5 custom-scrollbar">
              <div className="text-xs font-sans font-bold uppercase tracking-wider text-stone-400">{dict.lighting}</div>
              <label className="flex items-center justify-between font-bold text-base cursor-pointer bg-stone-900/60 border border-stone-700/80 rounded-xl px-3.5 py-2.5">
                <span>{dict.specialVision}</span>
                <input
                  type="checkbox"
                  checked={debugMode}
                  onChange={(e) => setDebugMode(e.target.checked)}
                  className="w-5 h-5 accent-amber-500 cursor-pointer"
                />
              </label>

              {(currentLevelId || menuSettings.levelId) === 'deep_cave' && dict.debugLightOverrideNote && (
                <div
                  data-testid="deep-cave-lighting-note"
                  className="bg-amber-950/60 border border-amber-600/70 text-amber-200 px-3 py-2 rounded-lg text-xs font-sans"
                >
                  {dict.debugLightOverrideNote}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 bg-stone-900/60 border border-stone-700/80 rounded-xl p-3">
                <label className="flex flex-col gap-1 text-xs font-bold min-w-0">
                  <span className="flex justify-between gap-2 text-stone-300">
                    <span className="truncate">{dict.radius}</span>
                    <span className="text-amber-400 font-mono shrink-0">{lightingSettings.radius}</span>
                  </span>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={lightingSettings.radius}
                    onChange={(e) => setLightingSettings({ ...lightingSettings, radius: parseInt(e.target.value) })}
                    className="menu-range w-full min-w-0 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-bold min-w-0">
                  <span className="flex justify-between gap-2 text-stone-300">
                    <span className="truncate">{dict.blur}</span>
                    <span className="text-amber-400 font-mono shrink-0">{lightingSettings.blur}</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.1"
                    value={lightingSettings.blur}
                    onChange={(e) => setLightingSettings({ ...lightingSettings, blur: parseFloat(e.target.value) })}
                    className="menu-range w-full min-w-0 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-bold min-w-0">
                  <span className="flex justify-between gap-2 text-stone-300">
                    <span className="truncate">{dict.darknessOpacity}</span>
                    <span className="text-amber-400 font-mono shrink-0">{lightingSettings.darknessOpacity}</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={lightingSettings.darknessOpacity}
                    onChange={(e) => setLightingSettings({ ...lightingSettings, darknessOpacity: parseFloat(e.target.value) })}
                    className="menu-range w-full min-w-0 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-bold min-w-0">
                  <span className="flex justify-between gap-2 text-stone-300">
                    <span className="truncate">{dict.ambientOpacity}</span>
                    <span className="text-amber-400 font-mono shrink-0">{lightingSettings.ambientOpacity}</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="0.5"
                    step="0.01"
                    value={lightingSettings.ambientOpacity}
                    onChange={(e) => setLightingSettings({ ...lightingSettings, ambientOpacity: parseFloat(e.target.value) })}
                    className="menu-range w-full min-w-0 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-bold min-w-0 sm:col-span-2">
                  <span className="flex justify-between gap-2 text-stone-300">
                    <span className="truncate">{dict.flicker}</span>
                    <span className="text-amber-400 font-mono shrink-0">{lightingSettings.flickerIntensity}</span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="5"
                    step="0.1"
                    value={lightingSettings.flickerIntensity}
                    onChange={(e) => setLightingSettings({ ...lightingSettings, flickerIntensity: parseFloat(e.target.value) })}
                    className="menu-range w-full min-w-0 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-bold min-w-0">
                  <span className="text-stone-300 truncate">{dict.darknessColor}</span>
                  <input
                    type="color"
                    value={lightingSettings.darknessColor}
                    onChange={(e) => setLightingSettings({ ...lightingSettings, darknessColor: e.target.value })}
                    className="w-full h-9 bg-stone-900 border-2 border-stone-600 rounded cursor-pointer"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold min-w-0">
                  <span className="text-stone-300 truncate">{dict.ambientColor}</span>
                  <input
                    type="color"
                    value={lightingSettings.ambientColor}
                    onChange={(e) => setLightingSettings({ ...lightingSettings, ambientColor: e.target.value })}
                    className="w-full h-9 bg-stone-900 border-2 border-stone-600 rounded cursor-pointer"
                  />
                </label>
              </div>

              <button
                onClick={() => setLightingSettings(DEFAULT_LIGHTING)}
                className="w-full bg-stone-700 py-2 rounded-lg font-bold hover:bg-stone-600 border-b-2 border-stone-900 transition-all cursor-pointer"
              >
                {dict.resetDefaults}
              </button>

              <div className="pt-2 border-t border-stone-700/60 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    data-testid="debug-game-version"
                    className="text-xs text-stone-400 font-mono"
                  >
                    {GAME_VERSION}
                  </span>
                  <button
                    type="button"
                    data-testid="check-updates-btn"
                    disabled={pwaUpdateState.status === 'checking' || pwaUpdateState.status === 'updating'}
                    onClick={() => {
                      void checkForAppUpdate({ manual: true });
                    }}
                    className="text-xs font-sans font-bold px-3 py-1.5 rounded-lg bg-stone-700 hover:bg-stone-600 text-amber-300 border border-stone-600 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {pwaUpdateState.status === 'checking'
                      ? (dict.updateChecking || 'Checking for updates...')
                      : (dict.checkForUpdates || '🔄 Check for Updates')}
                  </button>
                </div>
                {pwaUpdateState.status !== 'idle' && (
                  <div
                    data-testid="pwa-update-status"
                    className="text-[11px] font-sans text-stone-400 text-end"
                  >
                    {pwaUpdateState.status === 'checking'
                      ? (dict.updateChecking || 'Checking for updates...')
                      : pwaUpdateState.status === 'up-to-date'
                        ? (dict.updateUpToDate || '✓ Up to date')
                        : pwaUpdateState.status === 'updating'
                          ? (dict.updateApplying || '⬇️ Updating — reloading...')
                          : pwaUpdateState.status === 'offline'
                            ? (dict.updateOffline || 'Offline — cannot check')
                            : pwaUpdateState.status === 'unavailable'
                              ? (dict.updateUnavailable || 'Auto-update active in installed app')
                              : (dict.updateError || 'Update check failed')}
                  </div>
                )}
              </div>
            </div>
            <div className="px-5 sm:px-6 pb-4 pt-2 border-t border-stone-700/70 shrink-0 flex justify-center">
              <button
                onClick={() => setMenuView('main')}
                className="text-stone-400 hover:text-white font-bold tracking-widest uppercase transition-colors py-1 cursor-pointer"
              >
                {dict.back}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default GameMenu;
