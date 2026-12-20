import { CampIcon, SweetAlienPlanetBackground } from './components.tsx';
import sweetAlienPlanetDefinition from './definition.ts';
import type { LevelDefinition } from '../../types/index.ts';

const sweetAlienPlanet: LevelDefinition = {
  ...sweetAlienPlanetDefinition,
  BackgroundComponent: SweetAlienPlanetBackground,
  CampIcon
};

export default sweetAlienPlanet;
