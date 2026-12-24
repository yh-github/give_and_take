import React, { useRef, useState, type ComponentProps, type Dispatch, type SetStateAction } from 'react';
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

/** The first version of the game, frozen: a page of its own. */
const CLASSIC_ID = 'classic_river';
export const CLASSIC_EDITION_URL = './classic/index.html';

export interface SingleLevelMenuProps
  extends Pick<ComponentProps<typeof LevelDifficultyEditor>, 'ninjaEyeStyle' | 'onToggleNinjaEyeStyle'> {
  dict: TranslationDictionary;
  lang: LanguageCode;
  setLang?: Dispatch<SetStateAction<LanguageCode>>;
  levelDictionary: LevelRegistry;
  initialSettings: ActiveGameSettings;
  onStartLevel: (settings: ActiveGameSettings) => void;
  onLaunchClassic?: () => void;
  onBack: () => void;
  /** Where `onBack` leads (default: the main menu). */
  backLabel?: string;
}

interface CardProps {
  id: string;
  icon: string;
  label: string;
  isSelected?: boolean;
  onClick: () => void;
}

const Card = ({ id, icon, label, isSelected = false, onClick }: CardProps) => (
  <button
    type="button"
    data-testid={`single-level-card-${id}`}
    aria-pressed={isSelected}
    onClick={onClick}
    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer ${
      isSelected
        ? 'bg-amber-950/80 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.25)] scale-[1.02]'
        : 'bg-stone-900/75 border-stone-700 text-stone-300 hover:border-stone-500 hover:bg-stone-900'
    }`}
  >
    <span className="text-2xl leading-none">{icon}</span>
    <span className="text-xs font-sans font-bold leading-snug line-clamp-2">{label}</span>
  </button>
);

/**
 * The one menu for choosing a level and its difficulty: from the title screen, and over a running game. It lists what
 * is in the level registry; a level's icon and whether it is a legacy one are in its definition.
 */
export function SingleLevelMenu({
  dict,
  lang,
  setLang,
  levelDictionary,
  initialSettings,
  onStartLevel,
  onLaunchClassic,
  onBack,
  backLabel = dict.mainMenu,
  ninjaEyeStyle,
  onToggleNinjaEyeStyle
}: SingleLevelMenuProps) {
  const [settings, setSettings] = useState<ActiveGameSettings>(() =>
    normalizeSettingsForLevel(initialSettings.levelId, initialSettings)
  );
  const [isLegacyOpen, setIsLegacyOpen] = useState(() => Boolean(levelDictionary[initialSettings.levelId]?.isLegacy));
  const [isClassicSelected, setIsClassicSelected] = useState(false);
  const [prototypeId, setPrototypeId] = useState<string | null>(null);
  const draftsRef = useRef<Record<string, ActiveGameSettings>>({});

  const prototypes = Object.values(levelDictionary).flatMap((lvl) => lvl.prototypes ?? []);
  const levels = Object.values(levelDictionary).filter((lvl) => Boolean(lvl.isLegacy) === isLegacyOpen);

  const handleSelectLevel = (newLevelId: string) => {
    draftsRef.current[settings.levelId] = normalizeSettingsForLevel(settings.levelId, settings);
    setIsClassicSelected(false);
    setSettings(draftsRef.current[newLevelId] || getSavedSettingsForLevel(newLevelId));
  };

  /** The chosen level is always one of those shown. */
  const openLegacy = (open: boolean) => {
    setIsLegacyOpen(open);
    const first = Object.values(levelDictionary).find((lvl) => Boolean(lvl.isLegacy) === open);
    if (first) handleSelectLevel(first.id);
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

  const prototype = prototypes.find(({ id }) => id === prototypeId);
  if (prototype) return <prototype.Game onBack={() => setPrototypeId(null)} />;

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
            onClick={onBack}
            className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 text-xs sm:text-sm font-sans font-bold transition-colors cursor-pointer"
          >
            {lang === 'he' ? '→ ' : '← '}
            {backLabel}
          </button>

          <h1 className="text-2xl sm:text-3xl font-black text-amber-400 text-center">
            {dict.singleMode}
          </h1>

          {setLang ? (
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
          ) : <div />}
        </div>

        {/* Main Card */}
        <div className="bg-stone-800/95 border-4 border-stone-600 rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col gap-5">
          <div>
            <div className="text-xs font-sans font-bold uppercase tracking-wider text-stone-400 mb-2.5">
              {isLegacyOpen ? dict.legacyLevels : dict.level}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {levels.map((lvl) => (
                <Card
                  key={lvl.id}
                  id={lvl.id}
                  icon={lvl.icon}
                  label={dict.levels[lvl.id] || lvl.name}
                  isSelected={!isClassicSelected && settings.levelId === lvl.id}
                  onClick={() => handleSelectLevel(lvl.id)}
                />
              ))}
              {isLegacyOpen && (
                <>
                  <Card
                    id={CLASSIC_ID}
                    icon="📜"
                    label={dict.classicLevelName || dict.classicEdition}
                    isSelected={isClassicSelected}
                    onClick={() => setIsClassicSelected(true)}
                  />
                  {prototypes.map(({ id, icon, label }) => (
                    <Card key={id} id={id} icon={icon} label={label[lang]} onClick={() => setPrototypeId(id)} />
                  ))}
                </>
              )}
            </div>
            <button
              type="button"
              data-testid="single-level-legacy-toggle"
              onClick={() => openLegacy(!isLegacyOpen)}
              className="mt-2.5 w-full py-2 rounded-xl bg-stone-900/50 border border-stone-700 text-stone-400 hover:text-stone-200 hover:border-stone-500 text-xs font-sans font-bold transition-colors cursor-pointer"
            >
              {isLegacyOpen ? `${lang === 'he' ? '→' : '←'} ${dict.back}` : `🗄️ ${dict.legacyLevels}`}
            </button>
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
              ninjaEyeStyle={ninjaEyeStyle}
              onToggleNinjaEyeStyle={onToggleNinjaEyeStyle}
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
