import React from 'react';
import {
  FloorPickupSVG,
  GardenSanctuarySVG,
  MeditatingNinjaSVG,
  ZenCairnSVG
} from './components.tsx';
import type { EntitySpriteRenderContext } from '../sea_shared/renderEntityShared.tsx';

export function renderNinjaGardenEntity(ctx: EntitySpriteRenderContext) {
  const {
    ent, isDefeated, isAlerting, maxPhases, phaseProgress, rewardItem,
    ninjaPortalPlaced, ninjaPortalOrientations, ninjaLitBraziers, ninjaHidePortalMatch,
    inspectedPortalSection, portalSputterIndices, hasSelectedItem, ninjaMysticalAwakening,
    ninjaDirectLit, ninjaIlluminatedIds, ninjaNearHero, ninjaReflectionState, ninjaAdaptRatio,
    onPortalSectionClick, onPortalSectionRotate, onPortalSectionRemove, onPortalCloseInspect
  } = ctx;

  if (ent.id === 'zen_cairn') {
    return (
      <ZenCairnSVG
        maxPhases={maxPhases}
        phaseProgress={phaseProgress}
        isDefeated={isDefeated}
        portalSections={ent.portalSections || []}
        placedItems={ninjaPortalPlaced}
        placedOrientations={ninjaPortalOrientations}
        litBraziers={ninjaLitBraziers}
        hideIndividualMatch={ninjaHidePortalMatch}
        inspectedSectionIndex={inspectedPortalSection}
        sputteringIndices={portalSputterIndices}
        hasSelectedItem={hasSelectedItem}
        mysticalAwakening={ninjaMysticalAwakening}
        renderInspectExternally
        onClickSection={(sectionIdx, e) => onPortalSectionClick?.(ent, sectionIdx, e)}
        onRotateSection={(sectionIdx, e) => onPortalSectionRotate?.(ent, sectionIdx, e)}
        onRemoveSection={(sectionIdx, e) => onPortalSectionRemove?.(ent, sectionIdx, e)}
        onCloseInspect={onPortalCloseInspect}
      />
    );
  }
  if (ent.id.startsWith('shrine_')) {
    return (
      <GardenSanctuarySVG
        shrineId={ent.id}
        isDefeated={isDefeated}
        isAlerting={isAlerting}
        mysticalAwakening={ninjaMysticalAwakening}
      />
    );
  }
  if (ent.id.startsWith('ninja_')) {
    return (
      <MeditatingNinjaSVG
        isDefeated={isDefeated}
        hasPendingTrade={Boolean(ent.requires && ent.requires.length > 0 && !isDefeated)}
        ninjaIndex={Math.max(0, (Number.parseInt(ent.id.replace('ninja_', ''), 10) || 1) - 1)}
      />
    );
  }
  if (ent.id.startsWith('pickup_')) {
    return (
      <FloorPickupSVG
        itemId={ent.reward || ''}
        emoji={rewardItem?.emoji || ent.emoji || '✨'}
        isShiny={Boolean(ent.isShiny)}
        isDirectLit={ninjaDirectLit}
        isIlluminated={Boolean(ninjaDirectLit || (ent.isShiny && (ninjaReflectionState?.lit ?? ninjaIlluminatedIds?.has(ent.id))))}
        isNearHero={ninjaNearHero}
        reflectionTint={ninjaReflectionState?.tint ?? null}
        reflectionIntensity={ninjaReflectionState?.intensity ?? 0}
        adaptRatio={ninjaAdaptRatio}
      />
    );
  }
  return undefined;
}
