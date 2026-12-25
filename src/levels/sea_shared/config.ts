/**
 * What sets the three sea levels apart (`LevelRules.sea`, docs/HEADLESS_ENGINE_PLAN.md §2.4). The rules module and
 * the View read these named features instead of asking which sea level they are on.
 */
import { UNDERWATER_FISH_ITEM_IDS } from '../../constants.ts';
import type { SeaConfig, SeaLight } from '../../engine/types.ts';
import { getHeldLanternfishLightCount } from '../../logic/underwater.ts';
import type { PuzzleData } from '../../types/index.ts';
import { AIR_POCKET_Y, SHIPWRECK_AIR_POCKET_RETURN_POS, isInShipwreckAirPocket } from '../shipwreck/geometry.ts';
import {
  AIR_POCKET_LEFT_WORLD,
  AIR_POCKET_RIGHT_WORLD,
  AIR_POCKET_Y_V2,
  LOWER_BREACH_WORLD,
  SHIPWRECK_V2_AIR_BOUNCE_POS,
  SHIPWRECK_V2_AIR_POCKET_RETURN_POS,
  SHIPWRECK_V2_CAMP_POS,
  SHIPWRECK_V2_INTERIOR_CLIP_POLYGON,
  SHIPWRECK_V2_STERN_LIGHT_POLYGON,
  UPPER_BREACH_WORLD,
  canLightReachShipwreckV2Hull,
  isInShipwreckV2AirPocket,
  isInsideShipwreckV2Hull,
  isInsideShipwreckV2HullShell
} from '../shipwreck_v2/geometry.ts';

export type SeaVariant = 'underwater' | 'shipwreck' | 'shipwreck_v2';

export const MAROONED_SPIRIT_ID = 'marooned_spirit';

/** Ship Wreck v2: sunlight through the stern and the two breaches, and the Marooned Spirit's glow until it is freed. */
function strongroomWreckLights(puzzle: PuzzleData, guardianSatisfied: boolean): SeaLight[] {
  const lights: SeaLight[] = [
    { id: 'stern_breach_sunlight', x: SHIPWRECK_V2_CAMP_POS.x, y: SHIPWRECK_V2_CAMP_POS.y, radius: 44, ambientColor: '#38bdf8' },
    { id: 'upper_breach_sunlight', x: UPPER_BREACH_WORLD.x, y: UPPER_BREACH_WORLD.y, radius: 26, ambientColor: '#38bdf8' },
    { id: 'lower_breach_sunlight', x: LOWER_BREACH_WORLD.x, y: LOWER_BREACH_WORLD.y, radius: 24, ambientColor: '#0ea5e9' }
  ];
  const ghost = puzzle.puzzleEntities.find(e => e.id === MAROONED_SPIRIT_ID);
  if (ghost && !guardianSatisfied) {
    lights.push({ id: 'marooned_spirit_glow', x: ghost.x, y: ghost.y, radius: 34, ambientColor: '#67e8f9' });
  }
  return lights;
}

export const SEA_CONFIGS: Record<SeaVariant, SeaConfig> = {
  underwater: {
    hasSurface: true,
    hull: null,
    hasBoats: true,
    hasDolphin: true,
    canDropItems: true,
    witchTurnsInto: 'merman',
    fishSchools: 'reef',
    solverFishTypes: UNDERWATER_FISH_ITEM_IDS,
    goalWitchCameo: true,
    strongroom: null,
    view: {}
  },
  shipwreck: {
    hasSurface: false,
    hull: {
      isInAirPocket: isInShipwreckAirPocket,
      airPocketReturnPos: { ...SHIPWRECK_AIR_POCKET_RETURN_POS },
      airPocketBounce: { x: 80, y: 37, zone: 4 },
      airPocketY: AIR_POCKET_Y,
      approachesBounceFrom: pos => pos.y > AIR_POCKET_Y + 1,
      airPocketSplashX: [68, 91]
    },
    hasBoats: false,
    hasDolphin: false,
    canDropItems: false,
    witchTurnsInto: 'human',
    fishSchools: null,
    solverFishTypes: ['fish'],
    goalWitchCameo: false,
    strongroom: null,
    view: {
      torchRadius: () => 44,
      isAlwaysVisible: entity => entity.id === 'sea_witch' || Boolean(entity.isGoal),
      legsCutsceneStage: () => ({ hero: { x: 26, y: 74, zone: 1 }, witch: { x: 10, y: 69 } }),
      goalCrownBurst: true,
      airPocketBannerText: true,
      syncViewportDurationToHero: true,
      hullLighting: (lightingSettings) => ({
        ...lightingSettings,
        radius: 44,
        blur: 1.8,
        darknessColor: '#020b1a',
        darknessOpacity: 0.54,
        ambientColor: '#22d3ee',
        ambientOpacity: 0.07,
        flickerIntensity: 0
      })
    }
  },
  shipwreck_v2: {
    hasSurface: false,
    hull: {
      isInAirPocket: isInShipwreckV2AirPocket,
      airPocketReturnPos: { ...SHIPWRECK_V2_AIR_POCKET_RETURN_POS },
      airPocketBounce: { ...SHIPWRECK_V2_AIR_BOUNCE_POS },
      airPocketY: AIR_POCKET_Y_V2,
      approachesBounceFrom: pos => !isInShipwreckV2AirPocket(pos.x, pos.y),
      airPocketSplashX: [AIR_POCKET_LEFT_WORLD.x + 6, AIR_POCKET_RIGHT_WORLD.x - 6]
    },
    hasBoats: false,
    hasDolphin: false,
    canDropItems: false,
    witchTurnsInto: 'human',
    fishSchools: 'trench',
    solverFishTypes: ['fish', 'blowfish'],
    goalWitchCameo: false,
    strongroom: { guardianId: MAROONED_SPIRIT_ID },
    view: {
      // In the air pocket the hero sees; elsewhere only by the lanternfish carried.
      torchRadius: (pos, inventory) => {
        if (pos && isInShipwreckV2AirPocket(pos.x, pos.y)) return 56;
        const lanterns = getHeldLanternfishLightCount(inventory);
        return lanterns > 0 ? 42 + lanterns * 14 : 0;
      },
      isAlwaysVisible: entity => entity.id === 'sea_witch' || !isInsideShipwreckV2Hull(entity.x, entity.y),
      fogOfWar: { exploreSampleDist: 9, unlitDetectRadius: 15 },
      extraLightSources: strongroomWreckLights,
      wildLights: { syncMs: 220, moveThreshold: 1.8, minX: -14, bounds: { minX: 35, maxX: 285, minY: 90, maxY: 410 } },
      stepWalk: { stepRate: 15, minStepMs: 180, maxStepMs: 720, fishSwimRate: 12 },
      hullClicks: { isInsideShell: isInsideShipwreckV2HullShell, isInsideHull: isInsideShipwreckV2Hull },
      legsCutsceneStage: witch => ({
        hero: { x: Math.max(12, witch.x - 14), y: witch.y + 4, zone: 1 },
        witch: { x: witch.x, y: witch.y }
      }),
      needsLanternfish: true,
      octopusShowsGuardedReward: true,
      hullLighting: (lightingSettings, lanternfishLightCount) => ({
        ...lightingSettings,
        radius: typeof lightingSettings.radius === 'number'
          ? lightingSettings.radius
          : (lanternfishLightCount > 0 ? 42 + lanternfishLightCount * 14 : 0),
        blur: 2.5,
        darknessColor: '#020817',
        darknessOpacity: 0.86,
        ambientColor: '#22d3ee',
        ambientOpacity: lanternfishLightCount > 0 ? 0.14 : 0,
        // A fish is no flame. A steady light also lets the darkness rest while nothing moves.
        flickerIntensity: 0
      }),
      filterExtraLights: (lights, blur) =>
        lights.filter((light) => canLightReachShipwreckV2Hull(light, blur * 3)),
      darkHull: {
        polygon: SHIPWRECK_V2_INTERIOR_CLIP_POLYGON.map((p) => `${p.x},${p.y}`).join(' '),
        outsideDarkness: 0.14,
        litAreas: [{ points: SHIPWRECK_V2_STERN_LIGHT_POLYGON.map((p) => `${p.x},${p.y}`).join(' '), darkness: 0.29 }]
      }
    }
  }
};
