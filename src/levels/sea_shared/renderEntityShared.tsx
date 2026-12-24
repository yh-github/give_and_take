import React, { type MouseEvent } from 'react';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import type {
  ItemDefinition,
  LevelDefinition,
  PortalStoneOrientation,
  PuzzleEntity,
  TranslationDictionary
} from '../../types/index.ts';
import type { RiverRaftBuildStage } from '../home_village/components.tsx';
import type { PointReflectionState } from '../ninja_garden/logic.ts';

/** Look of a creature whose trade is done (mermaids wear it inside their swim, see `bodyCarriesShadow`). */
export const DEFEATED_FADE = 'opacity-50 grayscale';

export interface EntitySpriteRenderContext {
  ent: PuzzleEntity;
  level: LevelDefinition;
  dict: TranslationDictionary;
  defeated: readonly string[];
  unlockedZones: readonly number[];
  inventory: readonly string[];
  isDefeated: boolean;
  isSelected: boolean;
  isAnimating: boolean;
  isAlerting: boolean;
  isGoal: boolean;
  isBuried: boolean;
  isDigger: boolean;
  isClam: boolean;
  isCrab: boolean;
  isElevator: boolean;
  isMermaid: boolean;
  isMurkyFar: boolean;
  isTransformed: boolean;
  hasDeepTreasure: boolean;
  isMagicAnimating: boolean;
  isCustomEntity: boolean;
  bodyCarriesShadow: boolean;
  visualY: number;
  rewardItem: ItemDefinition | null | undefined;
  rewardCount: number;
  entitySpriteId: string;
  entitySpriteSrc: string | undefined;
  returnRelicId: string | null;
  returnRelicItem: ItemDefinition | null | undefined;
  returnRelicEmoji: string;
  vaultReqEmojis: string[];
  maxPhases: number;
  phaseProgress: number;
  riverRaftBuildStage: RiverRaftBuildStage;
  ninjaIlluminatedIds: ReadonlySet<string> | null;
  ninjaDirectLit: boolean;
  ninjaNearHero: boolean;
  ninjaReflectionState: PointReflectionState | null;
  ninjaAdaptRatio: number;
  ninjaPortalPlaced: Record<number, string>;
  ninjaPortalOrientations: Record<number, PortalStoneOrientation>;
  ninjaLitBraziers: readonly string[];
  ninjaHidePortalMatch: boolean;
  inspectedPortalSection: number | null;
  portalSputterIndices: readonly number[];
  hasSelectedItem: boolean;
  /** How many a foraging place has left (`LevelRules.stockLeft`). */
  stockLeft: number | null;
  /** The last item the creature took and did not like (`LevelRules.dislikedItem`). */
  dislikedItem: string | null;
  ninjaMysticalAwakening: boolean;
  onPortalSectionClick?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalSectionRotate?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalSectionRemove?: (ent: PuzzleEntity, sectionIndex: number, e: MouseEvent) => void;
  onPortalCloseInspect?: () => void;
}

export function AquaticPresetBadge({
  entitySpriteId,
  entitySpriteSrc,
  emoji,
  bodyCarriesShadow
}: {
  entitySpriteId: string;
  entitySpriteSrc: string | undefined;
  emoji: string | undefined;
  bodyCarriesShadow: boolean;
}) {
  return (
    <div className="animate-bob">
      <div className={bodyCarriesShadow ? 'drop-shadow-xl' : ''}>
        <div className="w-11 h-11 rounded-full bg-amber-950/75 border-2 border-amber-300/70 flex items-center justify-center text-2xl shadow-[0_0_12px_rgba(251,191,36,0.5)]">
          <SpriteIcon
            id={entitySpriteId}
            spriteSrc={entitySpriteSrc}
            emoji={emoji}
          />
        </div>
      </div>
    </div>
  );
}
