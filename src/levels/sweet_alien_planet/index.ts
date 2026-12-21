import { CampIcon, SweetAlienPlanetBackground } from './components.tsx';
import { renderSweetAlienEntity, renderSweetAlienEntityOverlay } from './renderEntity.tsx';
import sweetAlienPlanetDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const sweetAlienPlanet: LevelDefinition = {
  ...sweetAlienPlanetDefinition,
  BackgroundComponent: SweetAlienPlanetBackground,
  CampIcon,
  renderEntitySprite: renderSweetAlienEntity,
  renderEntityOverlay: renderSweetAlienEntityOverlay
};

export default sweetAlienPlanet;
