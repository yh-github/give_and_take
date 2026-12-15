import type { LevelId } from './level.ts';

export type AppScreen = 'title' | 'campaign_map' | 'single_setup' | 'playing';

export type GameMode = 'campaign' | 'single';

export type CampaignPresetId = 'easy' | 'normal' | 'hard' | 'expert';

export type CampaignRegionId = 'river_island' | 'open_sea' | 'mist_island';

export type CampaignNodeLayer = 'surface' | 'subterranean' | 'underwater';

export type CampaignNodeId =
  | 'river_crossing'
  | 'waterfall_cove'
  | 'underground'
  | 'deep_cave'
  | 'underwater'
  | 'shipwreck_v2'
  | 'ninja_garden';

export interface CampaignNodeDef {
  id: CampaignNodeId;
  levelId: LevelId;
  regionId: CampaignRegionId;
  layer: CampaignNodeLayer;
  depthTier: number;
  parentNodeId: CampaignNodeId | null;
  requires: CampaignNodeId[];
  nextStoryNodeId?: CampaignNodeId | null;
  maxPreset: CampaignPresetId;
  mapPos: { x: number; y: number };
  icon: string;
}

export interface CampaignNodeProgress {
  completedDifficulties: CampaignPresetId[];
  highestCompleted: CampaignPresetId | null;
  recommendedDifficulty: CampaignPresetId;
  completions: number;
  clearedExits?: ('sea' | 'cave')[];
}

export interface CampaignProgressState {
  version: number;
  raftBuilt: boolean;
  selectedNodeId: CampaignNodeId;
  nodes: Record<CampaignNodeId, CampaignNodeProgress>;
  updatedAt: string;
}

export interface VictoryActionConfig {
  headline?: string | null;
  titleOverride?: string | null;
  unlockBanner?: string | null;
  hintBanner?: string | null;
  hideStars?: boolean;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string | null;
  onSecondary?: () => void;
  replayLabel?: string | null;
  onReplay?: () => void;
}
