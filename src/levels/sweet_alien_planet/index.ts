import { CampIcon, SweetAlienPlanetBackground } from './components.tsx';
import { withConeSprite } from './coneSprite.tsx';
import { renderSweetAlienBubble, renderSweetAlienEntity, renderSweetAlienEntityOverlay } from './renderEntity.tsx';
import { ScoopShuffleGame } from './ScoopShuffleGame.tsx';
import sweetAlienPlanetDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const sweetAlienPlanet: LevelDefinition = {
  ...sweetAlienPlanetDefinition,
  items: sweetAlienPlanetDefinition.items.map(withConeSprite),
  BackgroundComponent: SweetAlienPlanetBackground,
  CampIcon,
  renderEntitySprite: renderSweetAlienEntity,
  renderEntityOverlay: renderSweetAlienEntityOverlay,
  renderEntityBubble: renderSweetAlienBubble,
  LevelOverlayComponent: ScoopShuffleGame
};

export default sweetAlienPlanet;
