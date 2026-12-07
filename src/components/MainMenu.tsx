import React, { type Dispatch, type SetStateAction } from 'react';
import { SpriteIcon } from './sprites/SpriteIcon.tsx';
import { getCampaignSummary } from '../logic/campaign.ts';
import type {
  CampaignProgressState,
  LanguageCode,
  LevelRegistry,
  SavePayload,
  TranslationDictionary
} from '../types/index.ts';

const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : 'dev';

export interface MainMenuProps {
  dict: TranslationDictionary;
  lang: LanguageCode;
  setLang: Dispatch<SetStateAction<LanguageCode>>;
  campaignProgress: CampaignProgressState;
  pendingResumeState: SavePayload | null;
  saveVersionWarning: boolean;
  onDismissSaveVersionWarning: () => void;
  levelDictionary: LevelRegistry;
  onContinueSaved: () => void;
  onDiscardSaved: () => void;
  onOpenCampaign: () => void;
  onOpenSingle: () => void;
}

export function MainMenu({
  dict,
  lang,
  setLang,
  campaignProgress,
  pendingResumeState,
  saveVersionWarning,
  onDismissSaveVersionWarning,
  levelDictionary,
  onContinueSaved,
  onDiscardSaved,
  onOpenCampaign,
  onOpenSingle
}: MainMenuProps) {
  const summary = getCampaignSummary(campaignProgress);
  const hasCampaignProgress = summary.completedCount > 0 || summary.raftBuilt;
  const campaignBadge = hasCampaignProgress
    ? `${dict.campaignStagesBadge
        .replace('{done}', String(summary.completedCount))
        .replace('{total}', String(summary.totalCount))}${summary.raftBuilt ? ` · ⛵ ${dict.raftBuiltBadge}` : ''}`
    : dict.campaignNewAdventure;

  return (
    <div
      data-testid="main-menu-screen"
      dir={lang === 'he' ? 'rtl' : 'ltr'}
      className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-auto bg-gradient-to-b from-slate-950 via-cyan-950 to-stone-950 text-stone-100 font-serif flex flex-col items-center justify-center p-4 sm:p-6"
    >
      {/* Atmospheric Archipelago Backdrop SVG */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="menu-glow" cx="50%" cy="28%" r="55%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#0891b2" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#menu-glow)" />
        {/* Compass Rose Silhouette */}
        <g transform="translate(600, 390)" stroke="#fbbf24" strokeOpacity="0.18" fill="none">
          <circle r="210" strokeWidth="1.5" strokeDasharray="6 10" />
          <circle r="150" strokeWidth="1" />
          <path d="M 0 -240 L 18 -30 L 240 0 L 18 30 L 0 240 L -18 30 L -240 0 L -18 -30 Z" fill="#fbbf24" fillOpacity="0.04" />
        </g>
        {/* Distant Island Silhouettes */}
        <path d="M 0 680 Q 140 610 290 660 T 560 675 T 890 650 T 1200 685 L 1200 800 L 0 800 Z" fill="#0f172a" opacity="0.7" />
        <path d="M 80 730 Q 250 675 430 725 T 790 715 T 1140 735 L 1200 800 L 0 800 Z" fill="#0c1220" opacity="0.9" />
      </svg>

      {/* Top Language Toggle */}
      <div className="absolute top-4 end-4 z-20 flex gap-2">
        <button
          type="button"
          onClick={() => setLang('he')}
          className={`w-9 h-9 rounded-full border-2 ${lang === 'he' ? 'border-amber-400 scale-105 shadow-lg' : 'border-stone-600 opacity-60 hover:opacity-90'} flex items-center justify-center bg-stone-900/90 transition-all cursor-pointer`}
          title="עברית"
          aria-label="עברית"
        >
          🇮🇱
        </button>
        <button
          type="button"
          onClick={() => setLang('en')}
          className={`w-9 h-9 rounded-full border-2 ${lang === 'en' ? 'border-amber-400 scale-105 shadow-lg' : 'border-stone-600 opacity-60 hover:opacity-90'} flex items-center justify-center bg-stone-900/90 transition-all cursor-pointer`}
          title="English"
          aria-label="English"
        >
          🇺🇸
        </button>
      </div>

      <div className="relative z-10 w-full max-w-lg flex flex-col items-center gap-5 my-auto py-8">
        {saveVersionWarning && (
          <div
            data-testid="save-version-warning"
            className="w-full bg-amber-950/95 border-2 border-amber-500 text-amber-100 px-4 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-3 text-xs sm:text-sm font-sans"
          >
            <span>⚠️ {dict.saveVersionMismatch}</span>
            <button
              type="button"
              onClick={onDismissSaveVersionWarning}
              className="shrink-0 bg-amber-800 hover:bg-amber-700 px-2.5 py-1 rounded-lg font-bold text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Title Emblem */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-sans font-bold tracking-wider uppercase">
            <span>⛵</span>
            <span>{dict.archipelagoTitle}</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black text-amber-400 drop-shadow-[0_4px_18px_rgba(245,158,11,0.35)] tracking-tight">
            {dict.gameTitle}
          </h1>
          <p className="text-sm sm:text-base text-cyan-100/80 font-sans">
            {dict.gameSubtitle}
          </p>
        </div>

        {/* Optional Continue Saved Run Card */}
        {pendingResumeState && (
          <div
            data-testid="main-menu-resume-card"
            className="w-full bg-stone-900/90 border-2 border-amber-500/80 rounded-2xl p-4 shadow-2xl backdrop-blur-md flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-amber-400 text-base">
                <span>💾</span>
                <span>{dict.continueSavedRun}</span>
              </div>
              <span className="text-[11px] font-sans font-bold px-2.5 py-0.5 rounded-full bg-amber-950 border border-amber-600/70 text-amber-200">
                {pendingResumeState.gameMode === 'campaign' ? dict.campaignMode : dict.singleMode}
              </span>
            </div>

            <div className="bg-stone-950/75 border border-stone-700/80 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-sans flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-400 font-bold">{dict.level}</span>
                <span className="font-bold text-amber-300">
                  {dict.levels[pendingResumeState.levelId] ||
                    levelDictionary[pendingResumeState.levelId]?.name ||
                    pendingResumeState.levelId}
                </span>
              </div>
              {pendingResumeState.savedAt && (
                <div className="flex items-center justify-between gap-2 text-xs text-stone-400">
                  <span>{dict.savedAt}</span>
                  <span>
                    {new Date(pendingResumeState.savedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-400 font-bold">{dict.inventoryLabel}</span>
                <span className="flex items-center gap-1.5 flex-wrap text-base">
                  {pendingResumeState.inventory.length === 0
                    ? '—'
                    : pendingResumeState.inventory.map((itemId, idx) => {
                        const itemObj = levelDictionary[pendingResumeState.levelId]?.items.find(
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

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="main-menu-continue-btn"
                onClick={onContinueSaved}
                className="flex-1 bg-amber-600 hover:bg-amber-500 py-2.5 rounded-xl font-bold text-base text-white shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer"
              >
                {dict.continueBtn}
              </button>
              <button
                type="button"
                data-testid="main-menu-discard-btn"
                onClick={onDiscardSaved}
                className="px-4 bg-stone-800 hover:bg-stone-700 py-2.5 rounded-xl font-bold text-sm text-stone-300 border border-stone-600 transition-colors cursor-pointer"
              >
                {dict.discardSave}
              </button>
            </div>
          </div>
        )}

        {/* Primary Mode Selection Cards */}
        <div className="w-full flex flex-col gap-3.5">
          <button
            type="button"
            data-testid="main-menu-campaign-btn"
            onClick={onOpenCampaign}
            className="group w-full text-start bg-gradient-to-br from-amber-600 via-amber-700 to-orange-800 hover:from-amber-500 hover:via-amber-600 hover:to-orange-700 border-2 border-amber-300/70 rounded-2xl p-4 sm:p-5 shadow-[0_10px_35px_rgba(245,158,11,0.28)] border-b-[6px] border-b-amber-950 active:border-b-2 active:translate-y-0.5 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="text-3xl sm:text-4xl drop-shadow-md group-hover:scale-110 transition-transform">
                  🧭
                </span>
                <div className="min-w-0">
                  <div className="text-xl sm:text-2xl font-black text-white leading-tight">
                    {dict.campaignMode}
                  </div>
                  <div className="text-xs sm:text-sm text-amber-100/90 font-sans mt-0.5">
                    {dict.campaignModeDesc}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-xs font-sans font-bold px-2.5 py-1 rounded-full bg-stone-950/45 border border-amber-200/40 text-amber-100">
                {campaignBadge}
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="main-menu-single-btn"
            onClick={onOpenSingle}
            className="group w-full text-start bg-stone-900/90 hover:bg-stone-800/95 border-2 border-stone-600/90 hover:border-cyan-400/70 rounded-2xl p-4 sm:p-5 shadow-xl border-b-[5px] border-b-stone-950 active:border-b-2 active:translate-y-0.5 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="text-3xl sm:text-4xl drop-shadow-md group-hover:scale-110 transition-transform">
                  🗺️
                </span>
                <div className="min-w-0">
                  <div className="text-xl sm:text-2xl font-black text-stone-100 leading-tight">
                    {dict.singleMode}
                  </div>
                  <div className="text-xs sm:text-sm text-stone-300/85 font-sans mt-0.5">
                    {dict.singleModeDesc}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-lg text-stone-400 group-hover:text-cyan-300 transition-colors">
                {lang === 'he' ? '←' : '→'}
              </span>
            </div>
          </button>
        </div>

        {/* Footer */}
        <div className="w-full pt-2 flex items-center justify-between text-xs font-sans text-stone-400">
          <a
            href="./classic/"
            className="hover:text-amber-300 underline decoration-stone-600 hover:decoration-amber-400 transition-colors"
          >
            {dict.classicEdition}
          </a>
          <span className="font-mono text-stone-500">{APP_VERSION}</span>
        </div>
      </div>
    </div>
  );
}

export default MainMenu;
