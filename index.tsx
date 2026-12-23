import React, { useState, useEffect, useCallback } from 'react';
import LEVEL_REGISTRY from './src/levels/index.ts';
import ErrorBoundary from './src/components/ErrorBoundary.tsx';
import GameInstance from './src/components/GameInstance.tsx';
import MainMenu from './src/components/MainMenu.tsx';
import CampaignMap from './src/components/CampaignMap.tsx';
import SingleLevelMenu from './src/components/SingleLevelMenu.tsx';
import { RiverPreviewHarness } from './src/levels/home_village/RiverPreviewHarness.tsx';
import { IslandPreview } from './src/levels/home_village/island/IslandPreview.tsx';
import { IceCreamPlaytestSandbox } from './src/levels/sweet_alien_planet/IceCreamPlaytestSandbox.tsx';
import { BucketShuffleGame } from './src/levels/sweet_alien_planet/BucketShuffleGame.tsx';
import { SpriteIcon } from './src/components/sprites/SpriteIcon.tsx';
import { getAutoSaveWithStatus, clearAutoSave } from './src/logic/saveState.ts';
import { getSavedSettingsForLevel, saveSettingsForLevel } from './src/logic/levelSettings.ts';
import {
  buildActiveSettingsForCampaignNode,
  getCampaignNode,
  isNodeUnlocked,
  loadCampaignProgress,
  recordCampaignRestartLowerDifficulty,
  recordCampaignVictory,
  resetCampaignProgress,
  saveCampaignProgress
} from './src/logic/campaign.ts';
import STRINGS from './src/strings.ts';
import type {
  ActiveGameSettings,
  AppScreen,
  AutoSaveStatus,
  CampaignNodeId,
  CampaignPresetId,
  CampaignProgressState,
  GameMode,
  LanguageCode,
  LevelId,
  LevelRegistry,
  SavePayload,
  VictoryActionConfig
} from './src/types/index.ts';

const LEVEL_DICTIONARY: LevelRegistry = LEVEL_REGISTRY;
const DEFAULT_START_LEVEL_ID: LevelId = 'underground';

export interface AppProps {
  autoResumePrompt?: boolean;
  startAtMainMenu?: boolean;
  defaultLevelId?: LevelId;
  initialSavedState?: SavePayload | null;
}

interface ActiveCampaignVictoryState {
  newlyUnlocked: CampaignNodeId[];
  raftJustBuilt: boolean;
  nextReplayDifficulty: CampaignPresetId;
  nextStoryNodeId: CampaignNodeId | null;
  waterfallExit?: 'sea' | 'cave' | null;
}

const MainApp = ({
  autoResumePrompt = (process.env.NODE_ENV !== 'test'),
  startAtMainMenu = (process.env.NODE_ENV !== 'test'),
  defaultLevelId = DEFAULT_START_LEVEL_ID,
  initialSavedState = null
}: AppProps) => {
  const isEditor =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location?.search || '').get('editor') === 'true';
  const shouldStartAtMenu = Boolean(startAtMainMenu && !isEditor);
  const shouldPrompt = Boolean(autoResumePrompt && !isEditor);

  const [initialAutoSave] = useState<AutoSaveStatus>(() => {
    if (!shouldPrompt) return { state: null, versionMismatch: false };
    const status = getAutoSaveWithStatus(LEVEL_DICTIONARY);
    if (status.versionMismatch) {
      clearAutoSave();
    }
    return status;
  });

  const [pendingResumeState, setPendingResumeState] = useState<SavePayload | null>(
    () => initialAutoSave.state
  );
  const [saveVersionWarning, setSaveVersionWarning] = useState(
    () => Boolean(initialAutoSave.versionMismatch)
  );
  const [showResumePrompt, setShowResumePrompt] = useState(
    () => Boolean(!shouldStartAtMenu && initialAutoSave.state)
  );
  const [screen, setScreen] = useState<AppScreen>(() => (shouldStartAtMenu ? 'title' : 'playing'));
  const [showIceCreamShop, setShowIceCreamShop] = useState<boolean>(false);
  const [showBucketShuffle, setShowBucketShuffle] = useState<boolean>(false);
  const [gameMode, setGameMode] = useState<GameMode>(() =>
    initialAutoSave.state?.gameMode === 'campaign' ? 'campaign' : 'single'
  );
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgressState>(() =>
    loadCampaignProgress()
  );
  const [activeCampaignNodeId, setActiveCampaignNodeId] = useState<CampaignNodeId | null>(
    () => initialAutoSave.state?.campaignNodeId || null
  );
  const [activeCampaignDifficulty, setActiveCampaignDifficulty] = useState<CampaignPresetId | null>(
    () => initialAutoSave.state?.campaignDifficulty || null
  );
  const [campaignBanner, setCampaignBanner] = useState<string | null>(null);
  const [lastVictoryResult, setLastVictoryResult] = useState<ActiveCampaignVictoryState | null>(
    null
  );

  const bootState = pendingResumeState || initialSavedState || null;

  const [activeSettings, setActiveSettings] = useState<ActiveGameSettings>(() => {
    if (bootState) {
      return {
        levelId: bootState.levelId,
        steps: bootState.targetSteps,
        diggers: bootState.numDiggers,
        deepCaveSettings: bootState.settings || null
      };
    }
    return getSavedSettingsForLevel(defaultLevelId);
  });
  const [gameKey, setGameKey] = useState(0);
  const [lang, setLang] = useState<LanguageCode>('he');
  const [savedState, setSavedState] = useState<SavePayload | null>(() => bootState);

  const dict = STRINGS[lang] || STRINGS.en;

  const refreshPendingAutoSave = useCallback(() => {
    if (!shouldPrompt) return;
    const status = getAutoSaveWithStatus(LEVEL_DICTIONARY);
    if (status.versionMismatch) {
      clearAutoSave();
      setSaveVersionWarning(true);
      setPendingResumeState(null);
      return;
    }
    setPendingResumeState(status.state);
  }, [shouldPrompt]);

  useEffect(() => {
    if (!shouldPrompt) return;
    if (!pendingResumeState && !saveVersionWarning) {
      const existingStatus = getAutoSaveWithStatus(LEVEL_DICTIONARY);
      if (existingStatus.versionMismatch) {
        clearAutoSave();
        setSaveVersionWarning(true);
        return;
      }
      const existing = existingStatus.state;
      if (existing) {
        setPendingResumeState(existing);
        setSavedState(existing);
        setActiveSettings({
          levelId: existing.levelId,
          steps: existing.targetSteps,
          diggers: existing.numDiggers,
          deepCaveSettings: existing.settings || null
        });
        if (!shouldStartAtMenu) {
          setShowResumePrompt(true);
        }
      }
    }
  }, [shouldPrompt, shouldStartAtMenu, pendingResumeState, saveVersionWarning]);

  const handleContinueSaved = () => {
    if (pendingResumeState) {
      setSavedState(pendingResumeState);
      setActiveSettings({
        levelId: pendingResumeState.levelId,
        steps: pendingResumeState.targetSteps,
        diggers: pendingResumeState.numDiggers,
        deepCaveSettings: pendingResumeState.settings || null
      });
      if (pendingResumeState.gameMode === 'campaign' && pendingResumeState.campaignNodeId) {
        setGameMode('campaign');
        setActiveCampaignNodeId(pendingResumeState.campaignNodeId);
        setActiveCampaignDifficulty(pendingResumeState.campaignDifficulty || 'normal');
      } else {
        setGameMode('single');
        setActiveCampaignNodeId(null);
        setActiveCampaignDifficulty(null);
      }
      setGameKey((k) => k + 1);
    }
    setShowResumePrompt(false);
    setLastVictoryResult(null);
    setCampaignBanner(null);
    setScreen('playing');
  };

  const handleStartNewGame = () => {
    clearAutoSave();
    setSavedState(null);
    setPendingResumeState(null);
    setShowResumePrompt(false);
    setGameKey((k) => k + 1);
  };

  const handleDiscardSaved = () => {
    clearAutoSave();
    setSavedState(null);
    setPendingResumeState(null);
    setShowResumePrompt(false);
  };

  const applyAndGenerate = (newSettings: ActiveGameSettings) => {
    saveSettingsForLevel(newSettings);
    setGameMode('single');
    setActiveCampaignNodeId(null);
    setActiveCampaignDifficulty(null);
    setActiveSettings(newSettings);
    setSavedState(null);
    setSaveVersionWarning(false);
    setLastVictoryResult(null);
    setCampaignBanner(null);
    setScreen('playing');
    setGameKey((k) => k + 1);
  };

  const handleLoadState = (importedState: SavePayload) => {
    setActiveSettings({
      levelId: importedState.levelId,
      steps: importedState.targetSteps,
      diggers: importedState.numDiggers,
      deepCaveSettings: importedState.settings || null
    });
    setGameMode(importedState.gameMode === 'campaign' ? 'campaign' : 'single');
    setActiveCampaignNodeId(importedState.campaignNodeId || null);
    setActiveCampaignDifficulty(importedState.campaignDifficulty || null);
    setSavedState(importedState);
    setSaveVersionWarning(false);
    setLastVictoryResult(null);
    setScreen('playing');
    setGameKey((k) => k + 1);
  };

  const handleSelectCampaignNode = (nodeId: CampaignNodeId) => {
    setCampaignProgress((prev) => {
      const next: CampaignProgressState = { ...prev, selectedNodeId: nodeId };
      saveCampaignProgress(next);
      return next;
    });
  };

  const handleStartCampaignNode = (nodeId: CampaignNodeId, difficulty: CampaignPresetId) => {
    const nextSettings = buildActiveSettingsForCampaignNode(nodeId, difficulty);
    clearAutoSave();
    setSavedState(null);
    setPendingResumeState(null);
    setShowResumePrompt(false);
    setSaveVersionWarning(false);
    setLastVictoryResult(null);
    setCampaignBanner(null);
    setCampaignProgress((prev) => {
      const next: CampaignProgressState = { ...prev, selectedNodeId: nodeId };
      saveCampaignProgress(next);
      return next;
    });
    setGameMode('campaign');
    setActiveCampaignNodeId(nodeId);
    setActiveCampaignDifficulty(difficulty);
    setActiveSettings(nextSettings);
    setScreen('playing');
    setGameKey((k) => k + 1);
  };

  const handleResetCampaign = () => {
    const fresh = resetCampaignProgress();
    setCampaignProgress(fresh);
  };

  const handleCampaignVictory = useCallback((outcome?: string) => {
    if (gameMode !== 'campaign' || !activeCampaignNodeId || !activeCampaignDifficulty) return;
    const res = recordCampaignVictory(
      campaignProgress,
      activeCampaignNodeId,
      activeCampaignDifficulty,
      outcome
    );
    saveCampaignProgress(res.progress);
    const node = getCampaignNode(activeCampaignNodeId);
    const dynamicNextStoryId: CampaignNodeId | null =
      activeCampaignNodeId === 'waterfall_cove' && res.waterfallExit === 'cave'
        ? 'underground'
        : activeCampaignNodeId === 'waterfall_cove' && res.waterfallExit === 'sea'
          ? 'underwater'
          : (node.nextStoryNodeId ?? null);
    setCampaignProgress(res.progress);
    setLastVictoryResult({
      newlyUnlocked: res.newlyUnlocked,
      raftJustBuilt: res.raftJustBuilt,
      nextReplayDifficulty: res.nextReplayDifficulty,
      nextStoryNodeId: dynamicNextStoryId,
      waterfallExit: res.waterfallExit ?? null
    });
  }, [gameMode, activeCampaignNodeId, activeCampaignDifficulty, campaignProgress]);

  const handleCampaignRestart = useCallback(() => {
    if (gameMode !== 'campaign' || !activeCampaignNodeId || !activeCampaignDifficulty) return;
    const res = recordCampaignRestartLowerDifficulty(
      campaignProgress,
      activeCampaignNodeId,
      activeCampaignDifficulty
    );
    if (res.wasLowered) {
      saveCampaignProgress(res.progress);
      setCampaignProgress(res.progress);
    }
    const nextDiff = res.nextDifficulty;
    const nextSettings = buildActiveSettingsForCampaignNode(activeCampaignNodeId, nextDiff);
    clearAutoSave();
    setSavedState(null);
    setPendingResumeState(null);
    setLastVictoryResult(null);
    setActiveCampaignDifficulty(nextDiff);
    setActiveSettings(nextSettings);
    if (res.wasLowered) {
      const diffLabel = dict.presets[nextDiff] || nextDiff;
      setCampaignBanner(dict.campaignDifficultyLowered.replace('{diff}', diffLabel));
    }
    setGameKey((k) => k + 1);
  }, [gameMode, activeCampaignNodeId, activeCampaignDifficulty, campaignProgress, dict]);

  const handleReturnToMap = () => {
    setLastVictoryResult(null);
    setCampaignBanner(null);
    refreshPendingAutoSave();
    setScreen('campaign_map');
  };

  const handleReturnToMainMenu = () => {
    setLastVictoryResult(null);
    setCampaignBanner(null);
    refreshPendingAutoSave();
    setScreen('title');
  };

  let victoryActions: VictoryActionConfig | null = null;
  if (gameMode === 'campaign' && activeCampaignNodeId && lastVictoryResult) {
    const unlockedNames = lastVictoryResult.newlyUnlocked
      .map((id) => dict.levels[getCampaignNode(id).levelId] || id)
      .join(', ');
    const nextStoryId =
      lastVictoryResult.nextStoryNodeId &&
      isNodeUnlocked(lastVictoryResult.nextStoryNodeId, campaignProgress)
        ? lastVictoryResult.nextStoryNodeId
        : null;
    const nextStoryRecDiff = nextStoryId
      ? campaignProgress.nodes[nextStoryId]?.recommendedDifficulty || 'normal'
      : 'normal';
    const replayDiffLabel =
      dict.presets[lastVictoryResult.nextReplayDifficulty] ||
      lastVictoryResult.nextReplayDifficulty;

    const waterfallTitleOverride =
      activeCampaignNodeId === 'waterfall_cove' && lastVictoryResult.waterfallExit === 'cave'
        ? dict.waterfallCaveVictoryTitle
        : activeCampaignNodeId === 'waterfall_cove' && lastVictoryResult.waterfallExit === 'sea'
          ? dict.waterfallSeaVictoryTitle
          : null;

    victoryActions = {
      headline: lastVictoryResult.raftJustBuilt ? dict.campaignRaftJustBuilt : null,
      titleOverride: waterfallTitleOverride,
      hideStars:
        activeCampaignNodeId === 'home_village' ||
        (activeCampaignNodeId === 'waterfall_cove' && lastVictoryResult.waterfallExit === 'sea'),
      unlockBanner:
        lastVictoryResult.newlyUnlocked.length > 0
          ? dict.campaignUnlockedNew.replace('{names}', unlockedNames)
          : null,
      hintBanner: null,
      primaryLabel: `🗺️ ${dict.worldMap}`,
      onPrimary: handleReturnToMap,
      secondaryLabel: nextStoryId
        ? dict.campaignContinueTo.replace(
            '{name}',
            dict.levels[getCampaignNode(nextStoryId).levelId] || nextStoryId
          )
        : null,
      onSecondary: nextStoryId
        ? () => handleStartCampaignNode(nextStoryId, nextStoryRecDiff)
        : undefined,
      replayLabel: dict.campaignReplayOn.replace('{diff}', replayDiffLabel),
      onReplay: () => handleStartCampaignNode(activeCampaignNodeId, lastVictoryResult.nextReplayDifficulty)
    };
  }

  return (
    <ErrorBoundary>
      {screen === 'title' ? (
        <MainMenu
          dict={dict}
          lang={lang}
          setLang={setLang}
          campaignProgress={campaignProgress}
          pendingResumeState={pendingResumeState}
          saveVersionWarning={saveVersionWarning}
          onDismissSaveVersionWarning={() => setSaveVersionWarning(false)}
          levelDictionary={LEVEL_DICTIONARY}
          onContinueSaved={handleContinueSaved}
          onDiscardSaved={handleDiscardSaved}
          onOpenCampaign={() => setScreen('campaign_map')}
          onOpenSingle={() => setScreen('single_setup')}
        />
      ) : screen === 'campaign_map' ? (
        <CampaignMap
          dict={dict}
          lang={lang}
          setLang={setLang}
          progress={campaignProgress}
          onSelectNode={handleSelectCampaignNode}
          onStartNode={handleStartCampaignNode}
          onResetProgress={handleResetCampaign}
          onBackToMainMenu={handleReturnToMainMenu}
        />
      ) : showIceCreamShop ? (
        <IceCreamPlaytestSandbox
          onBack={() => setShowIceCreamShop(false)}
        />
      ) : showBucketShuffle ? (
        <BucketShuffleGame
          onBack={() => setShowBucketShuffle(false)}
        />
      ) : screen === 'single_setup' ? (
        <SingleLevelMenu
          dict={dict}
          lang={lang}
          setLang={setLang}
          levelDictionary={LEVEL_DICTIONARY}
          initialSettings={activeSettings}
          onStartLevel={applyAndGenerate}
          onLaunchIceCreamShop={() => setShowIceCreamShop(true)}
          onLaunchBucketShuffle={() => setShowBucketShuffle(true)}
          onLaunchRiverIsland={() => window.location.assign('?preview=island')}
          onBackToMainMenu={handleReturnToMainMenu}
        />
      ) : (
        <GameInstance
          key={`${activeSettings.levelId}-${gameKey}`}
          level={LEVEL_DICTIONARY[activeSettings.levelId]}
          targetSteps={activeSettings.steps}
          numDiggers={activeSettings.diggers}
          deepCaveSettings={activeSettings.deepCaveSettings}
          onGenerateNew={applyAndGenerate}
          onLoadState={handleLoadState}
          savedState={savedState}
          saveVersionWarning={saveVersionWarning}
          onDismissSaveVersionWarning={() => setSaveVersionWarning(false)}
          lang={lang}
          setLang={setLang}
          gameMode={gameMode}
          campaignNodeId={activeCampaignNodeId}
          campaignDifficulty={activeCampaignDifficulty}
          onVictory={gameMode === 'campaign' ? handleCampaignVictory : null}
          onCampaignRestart={gameMode === 'campaign' ? handleCampaignRestart : null}
          onReturnToMap={gameMode === 'campaign' ? handleReturnToMap : null}
          onReturnToMainMenu={shouldStartAtMenu ? handleReturnToMainMenu : null}
          campaignBanner={campaignBanner}
          onDismissCampaignBanner={() => setCampaignBanner(null)}
          victoryActions={victoryActions}
        />
      )}

      {screen === 'playing' && showResumePrompt && pendingResumeState && (
        <div
          className="fixed inset-0 z-[400] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 font-serif"
          dir={lang === 'he' ? 'rtl' : 'ltr'}
        >
          <div className="bg-stone-800 border-4 border-amber-600 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl flex flex-col gap-5 text-stone-200 text-center animate-in fade-in duration-300">
            <div className="flex justify-between items-center -mb-2">
              <span className="text-3xl">💾</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setLang('he')}
                  className={`w-8 h-8 rounded-full border text-xs flex items-center justify-center ${lang === 'he' ? 'border-amber-400 bg-amber-950/60' : 'border-stone-600 opacity-60'}`}
                >
                  🇮🇱
                </button>
                <button
                  onClick={() => setLang('en')}
                  className={`w-8 h-8 rounded-full border text-xs flex items-center justify-center ${lang === 'en' ? 'border-amber-400 bg-amber-950/60' : 'border-stone-600 opacity-60'}`}
                >
                  🇺🇸
                </button>
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-amber-500">{dict.continueTitle}</h2>
            <p className="text-sm text-stone-300 leading-relaxed">{dict.continueDesc}</p>

            <div className="bg-stone-900/90 border border-stone-700 rounded-2xl p-4 text-sm font-sans flex flex-col gap-2.5 text-stone-300 text-start">
              <div className="flex justify-between items-center">
                <span className="font-bold text-stone-400">{dict.level}</span>
                <span className="font-bold text-amber-400">
                  {dict.levels[pendingResumeState.levelId] || pendingResumeState.levelId}
                </span>
              </div>
              {pendingResumeState.savedAt && (
                <div className="flex justify-between items-center text-xs text-stone-400">
                  <span>{dict.savedAt}</span>
                  <span>
                    {new Date(pendingResumeState.savedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="font-bold text-stone-400">{dict.inventoryLabel}</span>
                <span className="flex items-center gap-1.5 flex-wrap text-lg">
                  {pendingResumeState.game.inventory.length === 0
                    ? '—'
                    : pendingResumeState.game.inventory.map((itemId, idx) => {
                        const itemObj = LEVEL_DICTIONARY[pendingResumeState.levelId]?.items.find(
                          (i) => i.id === itemId
                        );
                        const label = dict.items?.[itemId] || itemObj?.name || itemId;
                        return (
                          <SpriteIcon
                            key={idx}
                            id={itemObj?.spriteId || itemObj?.id || itemId}
                            spriteSrc={itemObj?.spriteSrc}
                            emoji={itemObj?.emoji || '📦'}
                            alt={label}
                            title={label}
                          />
                        );
                      })}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-2">
              <button
                onClick={handleContinueSaved}
                className="w-full bg-amber-600 hover:bg-amber-500 py-3.5 rounded-xl font-bold text-lg text-white shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-1 transition-all"
              >
                {dict.continueBtn}
              </button>
              <button
                onClick={handleStartNewGame}
                className="w-full bg-stone-700 hover:bg-stone-600 py-3 rounded-xl font-bold text-base text-stone-300 shadow-lg border-b-4 border-stone-900 active:border-b-0 active:translate-y-1 transition-all"
              >
                {dict.newGameBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </ErrorBoundary>
  );
};

export default function App(props: AppProps) {
  const previewParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location?.search || '').get('preview')
      : null;

  if (previewParam === 'river') {
    return (
      <ErrorBoundary>
        <RiverPreviewHarness />
      </ErrorBoundary>
    );
  }

  if (previewParam === 'island') {
    return (
      <ErrorBoundary>
        <IslandPreview />
      </ErrorBoundary>
    );
  }

  if (previewParam === 'ice_cream') {
    return (
      <ErrorBoundary>
        <IceCreamPlaytestSandbox
          onBack={() => {
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.delete('preview');
              window.location.href = url.toString();
            }
          }}
        />
      </ErrorBoundary>
    );
  }

  if (previewParam === 'buckets') {
    return (
      <ErrorBoundary>
        <BucketShuffleGame
          onBack={() => {
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.delete('preview');
              window.location.href = url.toString();
            }
          }}
        />
      </ErrorBoundary>
    );
  }

  return <MainApp {...props} />;
}
