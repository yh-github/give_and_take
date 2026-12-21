import React, { type MouseEvent } from 'react';
import {
  DamagedRaftOutletSVG,
  HiddenCavernSVG,
  WaterfallCurtainOverlay,
  WaterfallLedgeSVG
} from './components.tsx';
import type { EntitySpriteRenderContext } from '../sea_shared/renderEntityShared.tsx';
import type { PuzzleData, PuzzleEntity } from '../../types/index.ts';

export function renderWaterfallCoveEntity(ctx: EntitySpriteRenderContext) {
  const { ent, isDefeated, isSelected, isAnimating, unlockedZones, inventory, defeated, dict } = ctx;

  if (ent.id === 'waterfall_ledge') {
    return (
      <WaterfallLedgeSVG
        isDefeated={isDefeated}
        isSelected={isSelected}
        isAnimating={isAnimating}
      />
    );
  }
  if (ent.id === 'hidden_cavern') {
    return (
      <HiddenCavernSVG
        isRevealed={unlockedZones.includes(2) && (inventory.includes('lantern') || defeated.includes('cave_dwarf') || isDefeated)}
        isSelected={isSelected}
        exitLabel={dict.exit || 'EXIT'}
      />
    );
  }
  if (ent.id === 'raft_outlet') {
    return (
      <DamagedRaftOutletSVG
        isRepaired={isDefeated}
        isSelected={isSelected}
      />
    );
  }
  return undefined;
}

export function WaterfallForegroundOverlay({
  unlockedZones,
  puzzle,
  handleInteract
}: {
  unlockedZones: number[];
  puzzle: PuzzleData | null;
  handleInteract: (ent: PuzzleEntity, e: MouseEvent) => void;
}) {
  return (
    <WaterfallCurtainOverlay
      zone2Unlocked={unlockedZones.includes(2)}
      onCurtainClick={(e) => {
        const ledgeEnt = puzzle?.puzzleEntities.find((ent) => ent.id === 'waterfall_ledge');
        if (ledgeEnt) handleInteract(ledgeEnt, e);
      }}
    />
  );
}
