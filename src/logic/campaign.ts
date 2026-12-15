import { DEEP_CAVE_PRESETS, normalizeDeepCaveSettings } from '../levels/deep_cave/presets.ts';
import { UNDERGROUND_PRESETS, normalizeUndergroundSettings } from '../levels/cave_shared/presets.ts';
import { SEA_PRESETS } from '../levels/sea_shared/presets.ts';
import { RIVER_PRESETS } from '../levels/river_crossing/presets.ts';
import { WATERFALL_PRESETS } from '../levels/waterfall_cove/presets.ts';
import { NINJA_GARDEN_PRESETS } from '../levels/ninja_garden/presets.ts';
import type {
  ActiveGameSettings,
  CampaignNodeDef,
  CampaignNodeId,
  CampaignNodeProgress,
  CampaignPresetId,
  CampaignProgressState
} from '../types/index.ts';

export const CAMPAIGN_STORAGE_KEY = 'give_and_take_campaign_v1';
export const CAMPAIGN_PROGRESS_VERSION = 1;

export const DIFFICULTY_ORDER: readonly CampaignPresetId[] = ['easy', 'normal', 'hard', 'expert'];

export const CAMPAIGN_NODES: readonly CampaignNodeDef[] = [
  {
    id: 'river_crossing',
    levelId: 'river_crossing',
    regionId: 'river_island',
    layer: 'surface',
    depthTier: 0,
    parentNodeId: null,
    requires: [],
    nextStoryNodeId: 'waterfall_cove',
    maxPreset: 'expert',
    mapPos: { x: 205, y: 158 },
    icon: '🌉'
  },
  {
    id: 'waterfall_cove',
    levelId: 'waterfall_cove',
    regionId: 'river_island',
    layer: 'surface',
    depthTier: 0,
    parentNodeId: 'river_crossing',
    requires: ['river_crossing'],
    nextStoryNodeId: 'underwater',
    maxPreset: 'expert',
    mapPos: { x: 308, y: 175 },
    icon: '🌊'
  },
  {
    id: 'underground',
    levelId: 'underground',
    regionId: 'river_island',
    layer: 'subterranean',
    depthTier: -1,
    parentNodeId: 'waterfall_cove',
    requires: ['waterfall_cove'],
    nextStoryNodeId: 'deep_cave',
    maxPreset: 'expert',
    mapPos: { x: 205, y: 298 },
    icon: '🕳️'
  },
  {
    id: 'deep_cave',
    levelId: 'deep_cave',
    regionId: 'river_island',
    layer: 'subterranean',
    depthTier: -2,
    parentNodeId: 'underground',
    requires: ['underground'],
    nextStoryNodeId: null,
    maxPreset: 'expert',
    mapPos: { x: 205, y: 428 },
    icon: '🔦'
  },
  {
    id: 'underwater',
    levelId: 'underwater',
    regionId: 'open_sea',
    layer: 'underwater',
    depthTier: -1,
    parentNodeId: null,
    requires: ['waterfall_cove'],
    nextStoryNodeId: 'shipwreck_v2',
    maxPreset: 'expert',
    mapPos: { x: 555, y: 248 },
    icon: '🤿'
  },
  {
    id: 'shipwreck_v2',
    levelId: 'shipwreck_v2',
    regionId: 'open_sea',
    layer: 'underwater',
    depthTier: -2,
    parentNodeId: 'underwater',
    requires: ['underwater'],
    nextStoryNodeId: null,
    maxPreset: 'expert',
    mapPos: { x: 555, y: 382 },
    icon: '⚓'
  },
  {
    id: 'ninja_garden',
    levelId: 'ninja_garden',
    regionId: 'mist_island',
    layer: 'surface',
    depthTier: 0,
    parentNodeId: null,
    requires: ['waterfall_cove'],
    nextStoryNodeId: null,
    maxPreset: 'expert',
    mapPos: { x: 825, y: 192 },
    icon: '🥷'
  }
];

const NODE_MAP: Record<CampaignNodeId, CampaignNodeDef> = CAMPAIGN_NODES.reduce(
  (acc, node) => {
    acc[node.id] = node;
    return acc;
  },
  {} as Record<CampaignNodeId, CampaignNodeDef>
);

export function getCampaignNode(nodeId: CampaignNodeId): CampaignNodeDef {
  return NODE_MAP[nodeId] || CAMPAIGN_NODES[0];
}

export function getAllowedPresetsForNode(nodeId: CampaignNodeId): CampaignPresetId[] {
  const node = getCampaignNode(nodeId);
  const maxIdx = DIFFICULTY_ORDER.indexOf(node.maxPreset);
  return DIFFICULTY_ORDER.slice(0, (maxIdx >= 0 ? maxIdx : DIFFICULTY_ORDER.length - 1) + 1);
}

export function clampPresetForNode(nodeId: CampaignNodeId, presetId: CampaignPresetId): CampaignPresetId {
  const allowed = getAllowedPresetsForNode(nodeId);
  if (allowed.includes(presetId)) return presetId;
  return allowed[allowed.length - 1];
}

export function stepUpDifficulty(
  current: CampaignPresetId,
  maxPreset: CampaignPresetId = 'expert'
): CampaignPresetId {
  const curIdx = DIFFICULTY_ORDER.indexOf(current);
  const maxIdx = DIFFICULTY_ORDER.indexOf(maxPreset);
  const safeCur = curIdx >= 0 ? curIdx : 1;
  const safeMax = maxIdx >= 0 ? maxIdx : DIFFICULTY_ORDER.length - 1;
  return DIFFICULTY_ORDER[Math.min(safeMax, safeCur + 1)];
}

export function stepDownDifficulty(current: CampaignPresetId): CampaignPresetId {
  const curIdx = DIFFICULTY_ORDER.indexOf(current);
  const safeCur = curIdx >= 0 ? curIdx : 1;
  return DIFFICULTY_ORDER[Math.max(0, safeCur - 1)];
}

function createInitialNodeProgress(): CampaignNodeProgress {
  return {
    completedDifficulties: [],
    highestCompleted: null,
    recommendedDifficulty: 'normal',
    completions: 0
  };
}

export function createInitialCampaignProgress(): CampaignProgressState {
  const nodes = {} as Record<CampaignNodeId, CampaignNodeProgress>;
  for (const node of CAMPAIGN_NODES) {
    nodes[node.id] = createInitialNodeProgress();
  }
  return {
    version: CAMPAIGN_PROGRESS_VERSION,
    raftBuilt: false,
    selectedNodeId: 'river_crossing',
    nodes,
    updatedAt: new Date().toISOString()
  };
}

function normalizeNodeProgress(
  nodeId: CampaignNodeId,
  raw?: Partial<CampaignNodeProgress> | null
): CampaignNodeProgress {
  const allowed = getAllowedPresetsForNode(nodeId);
  const rawCompleted = Array.isArray(raw?.completedDifficulties)
    ? raw!.completedDifficulties.filter((d): d is CampaignPresetId => allowed.includes(d as CampaignPresetId))
    : [];
  const uniqueCompleted = Array.from(new Set(rawCompleted));
  let highest: CampaignPresetId | null = null;
  for (const diff of DIFFICULTY_ORDER) {
    if (uniqueCompleted.includes(diff)) highest = diff;
  }
  const rawRec = raw?.recommendedDifficulty;
  const recommendedDifficulty =
    rawRec && allowed.includes(rawRec as CampaignPresetId)
      ? (rawRec as CampaignPresetId)
      : 'normal';
  const completions = Number.isFinite(Number(raw?.completions))
    ? Math.max(uniqueCompleted.length, Math.floor(Number(raw?.completions)))
    : uniqueCompleted.length;
  const rawExits = Array.isArray(raw?.clearedExits)
    ? raw!.clearedExits.filter((e): e is 'sea' | 'cave' => e === 'sea' || e === 'cave')
    : [];
  const clearedExits =
    rawExits.length > 0
      ? Array.from(new Set(rawExits))
      : nodeId === 'waterfall_cove' && completions > 0
        ? (['sea', 'cave'] as ('sea' | 'cave')[])
        : undefined;

  return {
    completedDifficulties: uniqueCompleted,
    highestCompleted: highest,
    recommendedDifficulty,
    completions,
    ...(clearedExits ? { clearedExits } : {})
  };
}

export function normalizeCampaignProgress(raw?: Partial<CampaignProgressState> | null): CampaignProgressState {
  const base = createInitialCampaignProgress();
  if (!raw || typeof raw !== 'object') return base;

  const nodes = { ...base.nodes };
  for (const node of CAMPAIGN_NODES) {
    nodes[node.id] = normalizeNodeProgress(node.id, raw.nodes?.[node.id]);
  }
  const legacyHomeCompletions = Number((raw.nodes as Record<string, any> | undefined)?.home_island?.completions || 0);
  const raftBuilt = Boolean(raw.raftBuilt || nodes.river_crossing.completions > 0 || legacyHomeCompletions > 0);
  const selectedNodeId =
    raw.selectedNodeId && NODE_MAP[raw.selectedNodeId] ? raw.selectedNodeId : 'river_crossing';

  return {
    version: CAMPAIGN_PROGRESS_VERSION,
    raftBuilt,
    selectedNodeId,
    nodes,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt
  };
}

export function loadCampaignProgress(): CampaignProgressState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createInitialCampaignProgress();
    }
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return createInitialCampaignProgress();
    const parsed = JSON.parse(raw) as Partial<CampaignProgressState>;
    return normalizeCampaignProgress(parsed);
  } catch {
    return createInitialCampaignProgress();
  }
}

export function saveCampaignProgress(state: CampaignProgressState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const normalized = normalizeCampaignProgress(state);
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function resetCampaignProgress(): CampaignProgressState {
  const fresh = createInitialCampaignProgress();
  saveCampaignProgress(fresh);
  return fresh;
}

export function isNodeUnlocked(nodeId: CampaignNodeId, progress: CampaignProgressState): boolean {
  const node = NODE_MAP[nodeId];
  if (!node) return false;
  if (node.requires.length === 0) return true;
  if (!node.requires.every((reqId) => (progress.nodes[reqId]?.completions || 0) > 0)) {
    return false;
  }
  if (node.requires.includes('waterfall_cove')) {
    const wfExits = progress.nodes.waterfall_cove?.clearedExits;
    if (Array.isArray(wfExits) && wfExits.length > 0) {
      if (nodeId === 'underground') return wfExits.includes('cave');
      if (nodeId === 'underwater' || nodeId === 'ninja_garden') return wfExits.includes('sea');
    }
  }
  return true;
}

export function getUnlockedNodes(progress: CampaignProgressState): CampaignNodeId[] {
  return CAMPAIGN_NODES.filter((node) => isNodeUnlocked(node.id, progress)).map((n) => n.id);
}

export interface CampaignVictoryResult {
  progress: CampaignProgressState;
  newlyUnlocked: CampaignNodeId[];
  raftJustBuilt: boolean;
  nextReplayDifficulty: CampaignPresetId;
  waterfallExit?: 'sea' | 'cave' | null;
}

export function recordCampaignVictory(
  progress: CampaignProgressState,
  nodeId: CampaignNodeId,
  completedDifficulty: CampaignPresetId,
  outcome?: string
): CampaignVictoryResult {
  const node = getCampaignNode(nodeId);
  const safeCompleted = clampPresetForNode(nodeId, completedDifficulty);
  const beforeUnlocked = new Set(getUnlockedNodes(progress));

  const prevNode = progress.nodes[nodeId] || createInitialNodeProgress();
  const completedDifficulties = Array.from(
    new Set([...prevNode.completedDifficulties, safeCompleted])
  );
  let highestCompleted: CampaignPresetId | null = prevNode.highestCompleted;
  for (const diff of DIFFICULTY_ORDER) {
    if (completedDifficulties.includes(diff)) highestCompleted = diff;
  }
  const nextReplayDifficulty = stepUpDifficulty(safeCompleted, node.maxPreset);
  const raftJustBuilt = !progress.raftBuilt && nodeId === 'river_crossing';

  const waterfallExit: 'sea' | 'cave' | null =
    nodeId === 'waterfall_cove'
      ? outcome === 'cave'
        ? 'cave'
        : outcome === 'sea'
          ? 'sea'
          : null
      : null;

  const addedExits: ('sea' | 'cave')[] =
    nodeId === 'waterfall_cove'
      ? waterfallExit
        ? [waterfallExit]
        : ['sea', 'cave']
      : [];
  const nextExits =
    nodeId === 'waterfall_cove'
      ? Array.from(new Set([...(prevNode.clearedExits || []), ...addedExits]))
      : prevNode.clearedExits;

  const nextProgressBase: CampaignProgressState = {
    ...progress,
    raftBuilt: Boolean(progress.raftBuilt || nodeId === 'river_crossing'),
    nodes: {
      ...progress.nodes,
      [nodeId]: {
        completedDifficulties,
        highestCompleted,
        recommendedDifficulty: nextReplayDifficulty,
        completions: prevNode.completions + 1,
        ...(nextExits ? { clearedExits: nextExits } : {})
      }
    },
    updatedAt: new Date().toISOString()
  };

  const afterUnlocked = getUnlockedNodes(nextProgressBase);
  const newlyUnlocked = afterUnlocked.filter((id) => !beforeUnlocked.has(id));

  let nextSelected = progress.selectedNodeId;
  const preferredNextId: CampaignNodeId | null =
    nodeId === 'waterfall_cove' && waterfallExit === 'cave'
      ? 'underground'
      : nodeId === 'waterfall_cove' && waterfallExit === 'sea'
        ? 'underwater'
        : node.nextStoryNodeId ?? null;

  if (preferredNextId && isNodeUnlocked(preferredNextId, nextProgressBase)) {
    nextSelected = preferredNextId;
  } else if (newlyUnlocked.length > 0) {
    nextSelected = newlyUnlocked[0];
  } else {
    nextSelected = nodeId;
  }

  const nextProgress: CampaignProgressState = {
    ...nextProgressBase,
    selectedNodeId: nextSelected
  };

  return {
    progress: nextProgress,
    newlyUnlocked,
    raftJustBuilt,
    nextReplayDifficulty,
    waterfallExit
  };
}

export interface CampaignRestartResult {
  progress: CampaignProgressState;
  nextDifficulty: CampaignPresetId;
  wasLowered: boolean;
}

export function recordCampaignRestartLowerDifficulty(
  progress: CampaignProgressState,
  nodeId: CampaignNodeId,
  currentDifficulty: CampaignPresetId
): CampaignRestartResult {
  const nextDifficulty = stepDownDifficulty(currentDifficulty);
  const wasLowered = nextDifficulty !== currentDifficulty;
  if (!wasLowered) {
    return { progress, nextDifficulty, wasLowered: false };
  }

  const prevNode = progress.nodes[nodeId] || createInitialNodeProgress();
  const nextProgress: CampaignProgressState = {
    ...progress,
    nodes: {
      ...progress.nodes,
      [nodeId]: {
        ...prevNode,
        recommendedDifficulty: nextDifficulty
      }
    },
    updatedAt: new Date().toISOString()
  };

  return {
    progress: nextProgress,
    nextDifficulty,
    wasLowered: true
  };
}

export function buildActiveSettingsForCampaignNode(
  nodeId: CampaignNodeId,
  presetId: CampaignPresetId
): ActiveGameSettings {
  const node = getCampaignNode(nodeId);
  const safePreset = clampPresetForNode(nodeId, presetId);

  if (node.levelId === 'river_crossing') {
    const preset = RIVER_PRESETS[safePreset];
    return {
      levelId: 'river_crossing',
      steps: preset.targetSteps,
      diggers: preset.numDiggers,
      deepCaveSettings: null
    };
  }
  if (node.levelId === 'waterfall_cove') {
    const preset = WATERFALL_PRESETS[safePreset];
    return {
      levelId: 'waterfall_cove',
      steps: preset.targetSteps,
      diggers: preset.numDiggers,
      deepCaveSettings: null
    };
  }
  if (node.levelId === 'underground') {
    const normalized = normalizeUndergroundSettings(UNDERGROUND_PRESETS[safePreset]);
    return {
      levelId: 'underground',
      steps: normalized.targetSteps,
      diggers: normalized.numDiggers,
      deepCaveSettings: normalized
    };
  }
  if (node.levelId === 'deep_cave') {
    const normalized = normalizeDeepCaveSettings(DEEP_CAVE_PRESETS[safePreset]);
    return {
      levelId: 'deep_cave',
      steps: normalized.targetSteps,
      diggers: normalized.numDiggers,
      deepCaveSettings: normalized
    };
  }
  if (node.levelId === 'underwater' || node.levelId === 'shipwreck_v2' || node.levelId === 'shipwreck') {
    const preset = SEA_PRESETS[safePreset];
    return {
      levelId: node.levelId,
      steps: preset.targetSteps,
      diggers: preset.numDiggers,
      deepCaveSettings: null
    };
  }
  if (node.levelId === 'ninja_garden') {
    const preset = NINJA_GARDEN_PRESETS[safePreset];
    return {
      levelId: 'ninja_garden',
      steps: preset.targetSteps,
      diggers: preset.critterCount,
      deepCaveSettings: { ...preset } as unknown as Record<string, any>
    };
  }

  return {
    levelId: node.levelId,
    steps: 5,
    diggers: 0,
    deepCaveSettings: null
  };
}

export function getCampaignSummary(progress: CampaignProgressState): {
  completedCount: number;
  totalCount: number;
  totalStars: number;
  maxStars: number;
  raftBuilt: boolean;
} {
  let completedCount = 0;
  let totalStars = 0;
  let maxStars = 0;
  for (const node of CAMPAIGN_NODES) {
    const np = progress.nodes[node.id];
    if (np && np.completions > 0) completedCount++;
    totalStars += np?.completedDifficulties.length || 0;
    maxStars += getAllowedPresetsForNode(node.id).length;
  }
  return {
    completedCount,
    totalCount: CAMPAIGN_NODES.length,
    totalStars,
    maxStars,
    raftBuilt: progress.raftBuilt
  };
}
