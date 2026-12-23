/**
 * Internationalization (i18n) dictionary types.
 */

export type LanguageCode = 'en' | 'he';

export type PresetNameKey = 'easy' | 'normal' | 'hard' | 'expert' | 'custom';

export type DeepCaveKnobKey =
  | 'targetSteps'
  | 'rows'
  | 'cols'
  | 'branchingFactor'
  | 'spurCount'
  | 'decoyCount'
  | 'pickaxeSurplus'
  | 'maxBacktracks'
  | 'maxBacktrackRows'
  | 'numDiggers'
  | 'encounterCount'
  | 'torchRadius';

export interface TranslationDictionary {
  menu: string;
  restart: string;
  showSolution: string;
  generateMap: string;
  resume: string;
  exportState: string;
  importState: string;
  exportTitle: string;
  exportDesc: string;
  copyToClipboard: string;
  copied: string;
  downloadFile: string;
  importTitle: string;
  importDesc: string;
  loadState: string;
  pastePlaceholder: string;
  invalidState: string;
  uploadFile: string;
  continueTitle: string;
  continueDesc: string;
  continueBtn: string;
  newGameBtn: string;
  savedAt: string;
  inventoryLabel: string;
  zonesLabel: string;
  inventoryFull: string;
  inventoryFullTip: string;
  inventoryFullTipBoat: string;
  inventoryFullTipAnchor: string;
  inventoryFullTipTrash: string;
  scoopMix: string;
  scoopSkip: string;
  scoopDone: string;
  scoopSaveCone: string;
  scoopEmpty: string;
  scoopNewCone: string;
  outOfAirTitle: string;
  outOfAirChooseKeep: string;
  outOfAirFishLostHint: string;
  outOfAirSingleItem: string;
  outOfAirEmpty: string;
  outOfAirWitchSingle: string;
  outOfAirWitchEmpty: string;
  outOfAirWitchBtn: string;
  outOfAirAirPocketSingle: string;
  outOfAirAirPocketEmpty: string;
  outOfAirAirPocketBtn: string;
  outOfAirLostAtSea: string;
  outOfAirRestartBtn: string;
  outOfAirKeepBadge: string;
  outOfAirDropFloat: string;
  outOfAirDropSink?: string;
  outOfAirFishGone: string;
  outOfAirSurfaceBtn: string;
  fishingTapNow: string;
  fishingCaught: string;
  fishingEscaped: string;
  airPocketBlocked: string;
  settings: string;
  level: string;
  minQuestChain: string;
  diggersMemory: string;
  genMap: string;
  back: string;
  genFailedTitle: string;
  genFailedDesc: string;
  openSettings: string;
  generating: string;
  dropItem: string;
  dropInWater?: string;
  raftChestTitle?: string;
  tentChestTitle?: string;
  anchorChestTitle?: string;
  pavilionChestTitle?: string;
  raftChestDesc?: string;
  raftChestEmpty?: string;
  raftChestBackpack?: string;
  raftChestStorage?: string;
  raftChestMoveAll?: string;
  raftChestBtn?: string;
  witchCameoMsg?: string;
  blocked: string;
  exit: string;
  deeperCaveExit: string;
  descendDeeper: string;
  questComplete: string;
  sailAwayTitle?: string;
  waterfallRapidsTitle?: string;
  waterfallRapidsHint?: string;
  waterfallSkipToCove?: string;
  waterfallPlungeBanner?: string;
  waterfallCaveVictoryTitle?: string;
  waterfallSeaVictoryTitle?: string;
  waterfallHintCave?: string;
  waterfallHintSea?: string;
  entities: Record<string, string>;
  items: Record<string, string>;
  levels: Record<string, string>;
  carvingCave: string;
  difficultyPreset: string;
  presets: Record<PresetNameKey, string> & Record<string, string>;
  advancedSettings: string;
  knobs: Record<DeepCaveKnobKey, string> & Record<string, string>;
  deepCaveTimeoutHint: string;
  debugLightOverrideNote: string;
  saveVersionMismatch: string;
  or: string;
  advancedDebug?: string;
  checkForUpdates?: string;
  updateChecking?: string;
  updateUpToDate?: string;
  updateApplying?: string;
  updateOffline?: string;
  updateUnavailable?: string;
  updateError?: string;
  lighting: string;
  specialVision: string;
  radius: string;
  blur: string;
  darknessColor: string;
  darknessOpacity: string;
  ambientColor: string;
  ambientOpacity: string;
  flicker: string;
  resetDefaults: string;
  classicEdition: string;
  classicLevelName?: string;
  classicLevelDesc?: string;
  classicLevelBadge?: string;
  language?: string;
  currentGame?: string;
  stepsLabel?: string;
  darknessLabel?: string;
  darknessModes?: {
    revealed: string;
    fog: string;
    darkness: string;
  };
  gardenAdaptLit?: string;
  gardenAdaptAdjusting?: string;
  gardenAdaptReady?: string;
  gardenBellTooltip?: string;
  gardenProgressTooltip?: string;
  gardenAcceptBow?: string;
  gardenEyeStyleGlint?: string;
  gardenEyeStyleGoogly?: string;
  gameTitle: string;
  gameSubtitle: string;
  campaignMode: string;
  campaignModeDesc: string;
  singleMode: string;
  singleModeDesc: string;
  mainMenu: string;
  worldMap: string;
  playLevel: string;
  continueSavedRun: string;
  discardSave: string;
  archipelagoTitle: string;
  raftBuiltBadge: string;
  raftLockedHint: string;
  campaignResetBtn: string;
  campaignResetConfirm: string;
  campaignConfirmYes: string;
  campaignConfirmCancel: string;
  campaignRegions: Record<string, string>;
  campaignLayers: Record<string, string>;
  campaignNodeDescriptions: Record<string, string>;
  campaignUnlockReq: string;
  campaignRaftJustBuilt: string;
  campaignUnlockedNew: string;
  campaignReplayOn: string;
  campaignContinueTo: string;
  campaignDifficultyLowered: string;
  campaignRestartLowerHint: string;
  campaignClearedBest: string;
  campaignNotCleared: string;
  campaignSteppedUpHint: string;
  campaignActionStart: string;
  campaignActionSail: string;
  campaignActionDescend: string;
  campaignActionDive: string;
  campaignProgressLabel: string;
  campaignStagesBadge: string;
  campaignNewAdventure: string;
  campaignFutureShrines: string;
}

export type TranslationsMap = Record<LanguageCode, TranslationDictionary>;
