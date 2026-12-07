import React, { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { StarDifficultyPicker } from './DifficultyControls.tsx';
import {
  CAMPAIGN_NODES,
  getAllowedPresetsForNode,
  getCampaignNode,
  getCampaignSummary,
  isNodeUnlocked
} from '../logic/campaign.ts';
import type {
  CampaignNodeId,
  CampaignPresetId,
  CampaignProgressState,
  LanguageCode,
  TranslationDictionary
} from '../types/index.ts';

export interface CampaignMapProps {
  dict: TranslationDictionary;
  lang: LanguageCode;
  setLang: Dispatch<SetStateAction<LanguageCode>>;
  progress: CampaignProgressState;
  onSelectNode: (nodeId: CampaignNodeId) => void;
  onStartNode: (nodeId: CampaignNodeId, difficulty: CampaignPresetId) => void;
  onResetProgress: () => void;
  onBackToMainMenu: () => void;
}

export function CampaignMap({
  dict,
  lang,
  setLang,
  progress,
  onSelectNode,
  onStartNode,
  onResetProgress,
  onBackToMainMenu
}: CampaignMapProps) {
  const selectedNode = getCampaignNode(progress.selectedNodeId);
  const selectedNodeProgress = progress.nodes[selectedNode.id];
  const [chosenDifficulty, setChosenDifficulty] = useState<CampaignPresetId>(
    selectedNodeProgress?.recommendedDifficulty || 'normal'
  );
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setChosenDifficulty(progress.nodes[progress.selectedNodeId]?.recommendedDifficulty || 'normal');
  }, [progress.selectedNodeId, progress.nodes]);

  const summary = getCampaignSummary(progress);
  const selectedUnlocked = isNodeUnlocked(selectedNode.id, progress);
  const allowedPresets = getAllowedPresetsForNode(selectedNode.id);

  // Raft visual anchor moves to the currently selected surface/sea route once built, or stays docked at Home Island
  const raftAnchor = progress.raftBuilt
    ? selectedNode.regionId === 'river_island'
      ? { x: 285, y: 185 }
      : selectedNode.regionId === 'open_sea'
        ? { x: 472, y: 230 }
        : selectedNode.regionId === 'mist_island'
          ? { x: 745, y: 215 }
          : { x: 525, y: 475 }
    : { x: 525, y: 495 };

  const getStartButtonLabel = () => {
    if (selectedNode.id === 'home_island') return dict.campaignActionStart;
    if (selectedNode.layer === 'subterranean') return dict.campaignActionDescend;
    if (selectedNode.layer === 'underwater') return dict.campaignActionDive;
    return dict.campaignActionSail;
  };

  const getLockedReason = () => {
    if (selectedNode.requires.includes('home_island') && !progress.raftBuilt) {
      return dict.raftLockedHint;
    }
    const reqId = selectedNode.requires[0];
    if (!reqId) return '';
    const reqNode = getCampaignNode(reqId);
    const reqName = dict.levels[reqNode.levelId] || reqNode.levelId;
    return dict.campaignUnlockReq.replace('{name}', reqName);
  };

  const layerBadgeLabel =
    selectedNode.layer === 'subterranean'
      ? `${dict.campaignLayers.subterranean} (${selectedNode.depthTier})`
      : selectedNode.layer === 'underwater'
        ? `${dict.campaignLayers.underwater} (${selectedNode.depthTier})`
        : dict.campaignLayers.surface;

  return (
    <div
      data-testid="campaign-map-screen"
      dir={lang === 'he' ? 'rtl' : 'ltr'}
      className="min-h-[100dvh] w-full bg-gradient-to-b from-slate-950 via-[#071f33] to-stone-950 text-stone-100 font-serif flex flex-col p-3 sm:p-5 gap-3 overflow-y-auto"
    >
      {/* Top HUD Bar */}
      <div className="w-full max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="campaign-back-to-menu"
          onClick={onBackToMainMenu}
          className="px-3 py-2 rounded-xl bg-stone-800/90 hover:bg-stone-700 border border-stone-600 text-stone-200 text-xs sm:text-sm font-sans font-bold transition-colors cursor-pointer"
        >
          {lang === 'he' ? '→ ' : '← '}
          {dict.mainMenu}
        </button>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
          <h1 className="text-xl sm:text-2xl font-black text-amber-400 tracking-wide">
            {dict.archipelagoTitle}
          </h1>
          <span className="text-xs font-sans font-bold px-2.5 py-1 rounded-full bg-stone-900/90 border border-stone-700 text-stone-200">
            {dict.campaignProgressLabel
              .replace('{done}', String(summary.completedCount))
              .replace('{total}', String(summary.totalCount))}
            {' · '}★ {summary.totalStars}/{summary.maxStars}
          </span>
          {progress.raftBuilt && (
            <span
              data-testid="campaign-raft-ready-badge"
              className="text-xs font-sans font-bold px-2.5 py-1 rounded-full bg-emerald-950/90 border border-emerald-400/70 text-emerald-200"
            >
              ⛵ {dict.raftBuiltBadge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!confirmReset ? (
            <button
              type="button"
              data-testid="campaign-reset-btn"
              onClick={() => setConfirmReset(true)}
              className="px-2.5 py-1.5 rounded-lg bg-stone-900/80 hover:bg-rose-950/80 border border-stone-700 hover:border-rose-500/70 text-stone-400 hover:text-rose-200 text-xs font-sans font-bold transition-colors cursor-pointer"
            >
              {dict.campaignResetBtn}
            </button>
          ) : (
            <div className="flex items-center gap-1.5 bg-rose-950/90 border border-rose-500/80 rounded-xl px-2.5 py-1 text-xs font-sans">
              <span className="text-rose-200 font-bold hidden sm:inline">{dict.campaignResetConfirm}</span>
              <button
                type="button"
                data-testid="campaign-reset-confirm-btn"
                onClick={() => {
                  setConfirmReset(false);
                  onResetProgress();
                }}
                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                {dict.campaignConfirmYes}
              </button>
              <button
                type="button"
                data-testid="campaign-reset-cancel-btn"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-0.5 rounded bg-stone-700 hover:bg-stone-600 text-stone-200 font-bold cursor-pointer"
              >
                {dict.campaignConfirmCancel}
              </button>
            </div>
          )}

          <div className="flex gap-1">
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
      </div>

      {/* Main Content: Map + Selected Node Detail */}
      <div className="w-full max-w-5xl mx-auto flex flex-col gap-3 flex-1">
        {/* Interactive Top-Down Archipelago Map */}
        <div
          data-testid="campaign-archipelago-map"
          dir="ltr"
          className="relative w-full aspect-[1000/620] max-h-[56vh] mx-auto rounded-2xl overflow-hidden border-2 border-cyan-700/70 shadow-[0_18px_50px_rgba(0,0,0,0.65)] bg-[#08243c] select-none"
        >
          <svg
            viewBox="0 0 1000 620"
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="ocean-radial" cx="50%" cy="46%" r="60%">
                <stop offset="0%" stopColor="#0e4a6f" />
                <stop offset="65%" stopColor="#082b47" />
                <stop offset="100%" stopColor="#041526" />
              </radialGradient>
              <linearGradient id="cave-cutaway-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#292524" />
                <stop offset="100%" stopColor="#0c0a09" />
              </linearGradient>
              <linearGradient id="sea-cutaway-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#083344" />
                <stop offset="100%" stopColor="#020617" />
              </linearGradient>
            </defs>

            {/* Ocean Water */}
            <rect width="1000" height="620" fill="url(#ocean-radial)" />

            {/* Cartographic Grid & Compass */}
            <g stroke="#38bdf8" strokeOpacity="0.08" strokeWidth="1">
              <line x1="0" y1="155" x2="1000" y2="155" />
              <line x1="0" y1="310" x2="1000" y2="310" />
              <line x1="0" y1="465" x2="1000" y2="465" />
              <line x1="250" y1="0" x2="250" y2="620" />
              <line x1="500" y1="0" x2="500" y2="620" />
              <line x1="750" y1="0" x2="750" y2="620" />
            </g>
            <g transform="translate(915, 535)" opacity="0.28">
              <circle r="36" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
              <path d="M 0 -32 L 7 -7 L 32 0 L 7 7 L 0 32 L -7 7 L -32 0 L -7 -7 Z" fill="#fbbf24" />
            </g>

            {/* Sea Routes from Home Island */}
            <g fill="none" strokeLinecap="round" strokeDasharray="10 10" strokeWidth="4">
              <path
                d="M 445 485 Q 345 330 235 178"
                stroke={progress.raftBuilt ? '#fbbf24' : '#475569'}
                strokeOpacity={progress.raftBuilt ? 0.85 : 0.45}
              />
              <path
                d="M 480 475 Q 525 365 552 268"
                stroke={progress.raftBuilt ? '#fbbf24' : '#475569'}
                strokeOpacity={progress.raftBuilt ? 0.85 : 0.45}
              />
              <path
                d="M 510 490 Q 700 390 812 214"
                stroke={progress.raftBuilt ? '#fbbf24' : '#475569'}
                strokeOpacity={progress.raftBuilt ? 0.85 : 0.45}
              />
            </g>

            {/* === Region 1: Home Island (Bottom Center) === */}
            <g>
              <ellipse cx="470" cy="512" rx="108" ry="62" fill="#22d3ee" fillOpacity="0.16" />
              <path
                d="M 380 518 Q 415 452 478 456 Q 555 462 560 518 Q 542 568 468 564 Q 395 560 380 518 Z"
                fill="#fde68a"
                stroke="#d97706"
                strokeWidth="3"
              />
              <ellipse cx="468" cy="514" rx="64" ry="34" fill="#65a30d" />
              {/* Wooden Pier */}
              <rect x="462" y="446" width="16" height="24" rx="2" fill="#78350f" stroke="#451a03" strokeWidth="2" />
            </g>

            {/* === Region 2: River & Cave Island (Upper Left) + Subterranean Cutaway === */}
            <g>
              {/* Island landmass */}
              <ellipse cx="205" cy="142" rx="135" ry="96" fill="#22d3ee" fillOpacity="0.14" />
              <path
                d="M 90 146 Q 112 62 206 58 Q 305 64 318 148 Q 295 212 204 214 Q 115 210 90 146 Z"
                fill="#fde68a"
                stroke="#b45309"
                strokeWidth="3"
              />
              <path
                d="M 106 144 Q 124 74 206 72 Q 288 76 302 145 Q 282 198 205 200 Q 125 196 106 144 Z"
                fill="#4d7c0f"
              />
              {/* Winding River across island */}
              <path
                d="M 96 155 Q 160 135 205 156 T 312 148"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="12"
                strokeLinecap="round"
                opacity="0.78"
              />
              {/* Mountain & Cave Entrance */}
              <polygon points="155,120 205,65 255,120" fill="#57534e" stroke="#292524" strokeWidth="2" />
              <path d="M 192 120 C 192 98 218 98 218 120 Z" fill="#0c0a09" />

              {/* Subterranean Cutaway Panel */}
              <rect
                x="115"
                y="236"
                width="180"
                height="244"
                rx="18"
                fill="url(#cave-cutaway-grad)"
                stroke="#78716c"
                strokeWidth="3"
              />
              <line
                x1="205"
                y1="176"
                x2="205"
                y2="430"
                stroke="#a8a29e"
                strokeWidth="3"
                strokeDasharray="6 6"
                opacity="0.7"
              />
              <text
                x="205"
                y="256"
                textAnchor="middle"
                fill="#d6d3d1"
                fontSize="12"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                {dict.campaignLayers.subterranean.toUpperCase()}
              </text>
            </g>

            {/* === Region 3: Open Sea Strait (No landmass!) + Seabed Depth Cutaway === */}
            <g>
              {/* Open Sea Coral Rings & Buoy */}
              <circle cx="555" cy="182" r="46" fill="#06b6d4" fillOpacity="0.16" stroke="#22d3ee" strokeOpacity="0.4" strokeWidth="2" strokeDasharray="5 5" />
              <circle cx="555" cy="182" r="26" fill="#22d3ee" fillOpacity="0.2" />

              {/* Seabed Depth Cutaway Panel */}
              <rect
                x="465"
                y="206"
                width="180"
                height="230"
                rx="18"
                fill="url(#sea-cutaway-grad)"
                stroke="#0284c7"
                strokeWidth="3"
              />
              <line
                x1="555"
                y1="250"
                x2="555"
                y2="386"
                stroke="#38bdf8"
                strokeWidth="3"
                strokeDasharray="6 6"
                opacity="0.7"
              />
              {/* Faint sunken galleon silhouette */}
              <path
                d="M 518 408 L 592 402 L 584 420 L 524 420 Z"
                fill="#1e293b"
                stroke="#38bdf8"
                strokeOpacity="0.35"
                strokeWidth="1.5"
              />
              <text
                x="555"
                y="226"
                textAnchor="middle"
                fill="#7dd3fc"
                fontSize="12"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                {dict.campaignLayers.underwater.toUpperCase()}
              </text>
            </g>

            {/* === Region 4: Eastern Mist Island (Upper Right) === */}
            <g>
              <ellipse cx="825" cy="192" rx="116" ry="82" fill="#22d3ee" fillOpacity="0.14" />
              <path
                d="M 730 198 Q 752 128 828 126 Q 905 130 920 196 Q 900 256 824 256 Q 748 252 730 198 Z"
                fill="#d6d3d1"
                stroke="#78716c"
                strokeWidth="3"
              />
              <path
                d="M 744 196 Q 764 140 826 138 Q 892 142 904 196 Q 888 242 825 242 Q 760 238 744 196 Z"
                fill="#1e3a2f"
              />
              {/* Subtle Torii Silhouette */}
              <path d="M 806 164 L 844 164 M 812 164 L 812 186 M 838 164 L 838 186" stroke="#f87171" strokeWidth="3.5" strokeLinecap="round" opacity="0.75" />
              {/* Misty Eastern Horizon hint */}
              <ellipse cx="935" cy="300" rx="52" ry="30" fill="#cbd5e1" fillOpacity="0.14" />
              <text
                x="915"
                y="304"
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="11"
                fontWeight="bold"
                fontFamily="sans-serif"
                opacity="0.8"
              >
                {dict.campaignFutureShrines}
              </text>
            </g>

            {/* Animated Raft Marker */}
            <g
              transform={`translate(${raftAnchor.x}, ${raftAnchor.y})`}
              opacity={progress.raftBuilt ? 1 : 0.45}
            >
              <circle r="17" fill="#0f172a" fillOpacity="0.7" stroke={progress.raftBuilt ? '#fbbf24' : '#64748b'} strokeWidth="2" />
              <text x="0" y="6" textAnchor="middle" fontSize="18">⛵</text>
            </g>
          </svg>

          {/* Interactive Campaign Nodes */}
          {CAMPAIGN_NODES.map((node) => {
            const unlocked = isNodeUnlocked(node.id, progress);
            const np = progress.nodes[node.id];
            const completed = Boolean(np && np.completions > 0);
            const isSelected = progress.selectedNodeId === node.id;
            const allowedCount = getAllowedPresetsForNode(node.id).length;
            const earnedStars = np?.completedDifficulties.length || 0;
            const title = dict.levels[node.levelId] || node.levelId;

            return (
              <button
                key={node.id}
                type="button"
                data-testid={`campaign-node-${node.id}`}
                data-unlocked={unlocked ? 'true' : 'false'}
                data-completed={completed ? 'true' : 'false'}
                onClick={() => onSelectNode(node.id)}
                style={{
                  left: `${(node.mapPos.x / 1000) * 100}%`,
                  top: `${(node.mapPos.y / 620) * 100}%`
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 transition-transform duration-150 cursor-pointer focus:outline-none ${
                  isSelected ? 'scale-110 z-30' : 'hover:scale-105 z-20'
                }`}
              >
                <div
                  className={`relative w-11 h-11 sm:w-13 sm:h-13 rounded-full flex items-center justify-center border-3 shadow-xl transition-all ${
                    !unlocked
                      ? 'bg-stone-900/90 border-stone-600 text-stone-500 opacity-75'
                      : completed
                        ? 'bg-emerald-950/95 border-emerald-400 text-white shadow-[0_0_18px_rgba(52,211,153,0.45)]'
                        : 'bg-amber-950/95 border-amber-400 text-white shadow-[0_0_20px_rgba(251,191,36,0.55)]'
                  } ${isSelected ? 'ring-4 ring-white/75' : ''}`}
                >
                  <span className="text-xl sm:text-2xl leading-none">
                    {unlocked ? node.icon : '🔒'}
                  </span>

                  {node.depthTier < 0 && (
                    <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-stone-950 border border-cyan-400/70 text-[10px] font-mono font-bold text-cyan-200 leading-none">
                      {node.depthTier}
                    </span>
                  )}

                  {completed && (
                    <span className="absolute -bottom-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 border border-white text-[10px] font-bold text-white flex items-center justify-center shadow">
                      ✓
                    </span>
                  )}
                </div>

                <div
                  className={`px-2 py-0.5 rounded-lg text-[10px] sm:text-xs font-sans font-bold whitespace-nowrap shadow-md border ${
                    isSelected
                      ? 'bg-amber-500 text-stone-950 border-amber-200'
                      : unlocked
                        ? 'bg-stone-900/95 text-stone-100 border-stone-600'
                        : 'bg-stone-950/85 text-stone-400 border-stone-700'
                  }`}
                >
                  {title}
                </div>

                {unlocked && earnedStars > 0 && (
                  <div className="flex items-center gap-0.5 -mt-0.5 text-[10px] leading-none text-amber-300 drop-shadow">
                    {Array.from({ length: allowedCount }).map((_, idx) => (
                      <span key={idx} className={idx < earnedStars ? 'opacity-100' : 'opacity-25'}>
                        ★
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Node Detail Panel */}
        <div
          data-testid="campaign-node-detail"
          className="w-full bg-stone-900/95 border-2 border-stone-600 rounded-2xl p-4 sm:p-5 shadow-2xl flex flex-col gap-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-3xl sm:text-4xl shrink-0">
                {selectedUnlocked ? selectedNode.icon : '🔒'}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-950 border border-cyan-500/50 text-cyan-200">
                    {dict.campaignRegions[selectedNode.regionId]}
                  </span>
                  <span className="text-[11px] font-sans font-bold px-2 py-0.5 rounded-full bg-stone-800 border border-stone-600 text-stone-300">
                    {layerBadgeLabel}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-amber-400 mt-1">
                  {dict.levels[selectedNode.levelId] || selectedNode.levelId}
                </h2>
              </div>
            </div>

            {selectedUnlocked && (
              <div className="text-xs font-sans font-bold px-3 py-1 rounded-full bg-stone-800 border border-stone-700 text-stone-200">
                {selectedNodeProgress?.highestCompleted
                  ? dict.campaignClearedBest.replace(
                      '{diff}',
                      dict.presets[selectedNodeProgress.highestCompleted] ||
                        selectedNodeProgress.highestCompleted
                    )
                  : dict.campaignNotCleared}
              </div>
            )}
          </div>

          <p className="text-sm font-sans text-stone-300 leading-relaxed">
            {dict.campaignNodeDescriptions[selectedNode.id]}
          </p>

          {!selectedUnlocked ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-stone-950/80 border border-amber-700/60 rounded-xl px-4 py-3">
              <div className="text-sm font-sans font-bold text-amber-300">
                🔒 {getLockedReason()}
              </div>
              <button
                type="button"
                disabled
                data-testid="campaign-play-node-btn"
                className="px-6 py-2.5 rounded-xl bg-stone-700 text-stone-400 font-bold text-base opacity-60 cursor-not-allowed"
              >
                {getStartButtonLabel()}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <StarDifficultyPicker
                label={dict.difficultyPreset}
                presets={allowedPresets.map((id) => ({
                  id,
                  label: dict.presets[id] || id
                }))}
                activePresetId={chosenDifficulty}
                customLabel={dict.presets.custom}
                testIdPrefix="campaign-diff"
                onSelectPreset={(id) => setChosenDifficulty(id as CampaignPresetId)}
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs font-sans text-stone-400">
                  {selectedNodeProgress &&
                  selectedNodeProgress.completions > 0 &&
                  selectedNodeProgress.recommendedDifficulty === chosenDifficulty
                    ? dict.campaignSteppedUpHint.replace(
                        '{diff}',
                        dict.presets[chosenDifficulty] || chosenDifficulty
                      )
                    : ''}
                </div>
                <button
                  type="button"
                  data-testid="campaign-play-node-btn"
                  onClick={() => onStartNode(selectedNode.id, chosenDifficulty)}
                  className="sm:min-w-[210px] bg-amber-600 hover:bg-amber-500 py-3 px-6 rounded-xl font-bold text-lg text-white shadow-lg border-b-4 border-amber-800 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer"
                >
                  {getStartButtonLabel()}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CampaignMap;
