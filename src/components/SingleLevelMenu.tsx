import React, { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  LevelDifficultyEditor,
  resolveFinalSettingsForSubmit
} from './DifficultyControls.tsx';
import {
  getSavedSettingsForLevel,
  normalizeSettingsForLevel,
  saveSettingsForLevel
} from '../logic/levelSettings.ts';
import type {
  ActiveGameSettings,
  LanguageCode,
  LevelRegistry,
  TranslationDictionary
} from '../types/index.ts';

const LEVEL_ICONS: Record<string, string> = {
  home_village: '🏡',
  waterfall_cove: '🌊',
  underground: '🕳️',
  deep_cave: '🔦',
  underwater: '🤿',
  shipwreck: '🚢',
  shipwreck_v2: '⚓',
  ninja_garden: '🥷',
  sweet_alien_planet: '🍬'
};

const CLASSIC_LEVEL_ID = 'classic_river';
const ICE_CREAM_SHOP_ID = 'ice_cream_shop';
const BUCKET_SHUFFLE_ID = 'bucket_shuffle';
const RIVER_ISLAND_ID = 'river_island';
export const CLASSIC_EDITION_URL = './classic/index.html';

export interface SingleLevelMenuProps {
  dict: TranslationDictionary;
  lang: LanguageCode;
  setLang: Dispatch<SetStateAction<LanguageCode>>;
  levelDictionary: LevelRegistry;
  initialSettings: ActiveGameSettings;
  onStartLevel: (settings: ActiveGameSettings) => void;
  onLaunchClassic?: () => void;
  onLaunchIceCreamShop?: () => void;
  onLaunchBucketShuffle?: () => void;
  onLaunchRiverIsland?: () => void;
  onBackToMainMenu: () => void;
}

export function SingleLevelMenu({
  dict,
  lang,
  setLang,
  levelDictionary,
  initialSettings,
  onStartLevel,
  onLaunchClassic,
  onLaunchIceCreamShop,
  onLaunchBucketShuffle,
  onLaunchRiverIsland,
  onBackToMainMenu
}: SingleLevelMenuProps) {
  const [settings, setSettings] = useState<ActiveGameSettings>(() =>
    normalizeSettingsForLevel(initialSettings.levelId, initialSettings)
  );
  const [isClassicSelected, setIsClassicSelected] = useState(false);
  const draftsRef = useRef<Record<string, ActiveGameSettings>>({});

  const handleSelectLevel = (newLevelId: string) => {
    if (!isClassicSelected) {
      draftsRef.current[settings.levelId] = normalizeSettingsForLevel(settings.levelId, settings);
    }
    setIsClassicSelected(false);
    const nextSettings = draftsRef.current[newLevelId] || getSavedSettingsForLevel(newLevelId);
    setSettings(nextSettings);
  };

  const handleSelectClassic = () => {
    if (!isClassicSelected) {
      draftsRef.current[settings.levelId] = normalizeSettingsForLevel(settings.levelId, settings);
    }
    setIsClassicSelected(true);
  };

  const handleStart = () => {
    if (isClassicSelected) {
      if (onLaunchClassic) {
        onLaunchClassic();
      } else if (typeof window !== 'undefined') {
        window.location.assign(CLASSIC_EDITION_URL);
      }
      return;
    }
    const finalSettings = resolveFinalSettingsForSubmit(settings);
    saveSettingsForLevel(finalSettings);
    onStartLevel(finalSettings);
  };

  const levels = Object.values(levelDictionary);

  return (
    <div
      data-testid="single-level-menu"
      dir={lang === 'he' ? 'rtl' : 'ltr'}
      className="min-h-[100dvh] w-full bg-gradient-to-b from-stone-950 via-stone-900 to-slate-950 text-stone-100 font-serif flex flex-col items-center p-4 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-2xl flex flex-col gap-4 my-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="single-back-to-menu"
            onClick={onBackToMainMenu}
            className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-xs sm:text-sm font-sans font-bold transition-colors cursor-pointer"
          >
            {lang === 'he' ? '→ ' : '← '}
            {dict.mainMenu}
          </button>

          <h1 className="text-2xl sm:text-3xl font-black text-amber-400 text-center">
            {dict.singleMode}
          </h1>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setLang('he')}
              className={`w-8 h-8 rounded-full border-2 ${lang === 'he' ? 'border-amber-400 scale-105' : 'border-stone-600 opacity-60 hover:opacity-90'} flex items-center justify-center bg-stone-900 transition-all cursor-pointer`}
              title="עברית"
              aria-label="עברית"
            >
              🇮🇱
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`w-8 h-8 rounded-full border-2 ${lang === 'en' ? 'border-amber-400 scale-105' : 'border-stone-600 opacity-60 hover:opacity-90'} flex items-center justify-center bg-stone-900 transition-all cursor-pointer`}
              title="English"
              aria-label="English"
            >
              🇺🇸
            </button>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-stone-800/95 border-4 border-stone-600 rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col gap-5">
          <div>
            <div className="text-xs font-sans font-bold uppercase tracking-wider text-stone-400 mb-2.5">
              {dict.level}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {levels.map((lvl) => {
                const isSelected = !isClassicSelected && settings.levelId === lvl.id;
                const icon = LEVEL_ICONS[lvl.id] || '🗺️';
                const label = dict.levels[lvl.id] || lvl.name;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    data-testid={`single-level-card-${lvl.id}`}
                    onClick={() => handleSelectLevel(lvl.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-950/80 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.25)] scale-[1.02]'
                        : 'bg-stone-900/75 border-stone-700 text-stone-300 hover:border-stone-500 hover:bg-stone-900'
                    }`}
                  >
                    <span className="text-2xl leading-none">{icon}</span>
                    <span className="text-xs font-sans font-bold leading-snug line-clamp-2">
                      {label}
                    </span>
                  </button>
                );
              })}
              <button
                key={CLASSIC_LEVEL_ID}
                type="button"
                data-testid={`single-level-card-${CLASSIC_LEVEL_ID}`}
                onClick={handleSelectClassic}
                className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer ${
                  isClassicSelected
                    ? 'bg-amber-950/80 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.25)] scale-[1.02]'
                    : 'bg-stone-900/75 border-stone-700/80 text-stone-300 hover:border-stone-500 hover:bg-stone-900'
                }`}
              >
                <span className="text-2xl leading-none">📜</span>
                <span className="text-xs font-sans font-bold leading-snug line-clamp-2">
                  {dict.classicLevelName || dict.classicEdition}
                </span>
              </button>
              {onLaunchIceCreamShop && (
                <button
                  key={ICE_CREAM_SHOP_ID}
                  type="button"
                  data-testid={`single-level-card-${ICE_CREAM_SHOP_ID}`}
                  onClick={onLaunchIceCreamShop}
                  className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer bg-pink-950/55 border-pink-500/60 text-pink-100 hover:border-pink-400 hover:bg-pink-900/70"
                >
                  <span className="text-2xl leading-none">🍦</span>
                  <span className="text-xs font-sans font-bold leading-snug line-clamp-2">
                    {lang === 'he' ? 'חנות הגלידה' : 'Ice Cream Shop'}
                  </span>
                </button>
              )}
              {onLaunchBucketShuffle && (
                <button
                  key={BUCKET_SHUFFLE_ID}
                  type="button"
                  data-testid={`single-level-card-${BUCKET_SHUFFLE_ID}`}
                  onClick={onLaunchBucketShuffle}
                  className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer bg-purple-950/60 border-purple-500/60 text-purple-100 hover:border-purple-400 hover:bg-purple-900/70"
                >
                  <span className="text-2xl leading-none">🪣</span>
                  <span className="text-xs font-sans font-bold leading-snug line-clamp-2">
                    {lang === 'he' ? 'ערבוב הדליים' : 'Bucket Shuffle'}
                  </span>
                </button>
              )}
              {onLaunchRiverIsland && (
                <button
                  key={RIVER_ISLAND_ID}
                  type="button"
                  data-testid={`single-level-card-${RIVER_ISLAND_ID}`}
                  onClick={onLaunchRiverIsland}
                  className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer bg-sky-950/60 border-sky-500/60 text-sky-100 hover:border-sky-400 hover:bg-sky-900/70"
                >
                  <span className="text-2xl leading-none">🏝️</span>
                  <span className="text-xs font-sans font-bold leading-snug line-clamp-2">
                    {lang === 'he' ? 'אי הנהר (תצוגה)' : 'River Island (preview)'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {isClassicSelected ? (
            <div
              data-testid="classic-level-info"
              className="bg-stone-900/80 border border-amber-500/40 rounded-2xl p-4 flex flex-col gap-2 text-sm font-sans text-stone-300"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-300 text-base">
                  📜 {dict.classicLevelName || dict.classicEdition}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-950/90 border border-amber-500/50 text-amber-200 text-[11px] font-bold">
                  {dict.classicLevelBadge || 'Frozen Archive'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-stone-300/90 leading-relaxed">
                {dict.classicLevelDesc ||
                  'Play the frozen original River Crossing build with classic emoji sprites and the dotted movement trail.'}
              </p>
            </div>
          ) : (
            <LevelDifficultyEditor
              settings={settings}
              onChange={setSettings}
              dict={dict}
            />
          )}

          <button
            type="button"
            data-testid="single-level-play-btn"
            onClick={handleStart}
            className="w-full bg-amber-600 hover:bg-amber-500 py-3.5 rounded-xl font-bold text-xl text-white shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer"
          >
            {dict.playLevel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default SingleLevelMenu;
