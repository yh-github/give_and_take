// Engine Phase 3 (docs/HEADLESS_ENGINE_PLAN.md): the `cave_shared` rules module (rocks and segments, peeking
// across barriers, treasure hoard, braziers, settings) and the reachability/visibility selectors.
import { describe, it, expect } from 'vitest';
import {
  caveConfigOf,
  createGameState,
  findCaveBreach,
  getLevelDefinition,
  getLevelRules,
  isPointRevealed,
  navigationWorldHeight,
  selectCaveLightSources,
  selectLitBraziers,
  selectOccluderType,
  selectVisibleBrazierIds,
  selectVisibleEntityIds,
  settingsTorchRadius,
  step
} from '../src/engine/index.ts';
import { getSegmentedRockSegmentCenter, getProceduralObstacleSegments } from '../src/logic/visibility.ts';
import { CAVE_WALL_VERTICES } from '../src/levels/underground/geometry.ts';
import {
  DEFAULT_UNDERGROUND_SETTINGS,
  deriveUndergroundSettingsFromSteps,
  normalizeUndergroundSettings
} from '../src/levels/cave_shared/presets.ts';
import { DEEP_CAVE_PRESETS, DEFAULT_DEEP_CAVE_SETTINGS, normalizeDeepCaveSettings } from '../src/levels/deep_cave/presets.ts';
import { loadFrozenPuzzle } from './fixtures/puzzleFixtures.ts';

const underground = getLevelDefinition('underground');
const deepCave = getLevelDefinition('deep_cave');
const ugPuzzle = loadFrozenPuzzle('underground');
const dcPuzzle = loadFrozenPuzzle('deep_cave');
const ug = (init = {}) => createGameState(underground, ugPuzzle, init);
const dc = (init = {}) => createGameState(deepCave, dcPuzzle, init);

describe('cave_shared rules', () => {
  it('both caves use the shared module, with their own geometry', () => {
    expect(caveConfigOf('underground')).toMatchObject({ walls: CAVE_WALL_VERTICES, campFireRadius: 22, minWorldHeight: 295 });
    expect(caveConfigOf('deep_cave')).toMatchObject({ walls: null, campFireRadius: 28 });
    expect(caveConfigOf('home_village')).toBeNull();
    expect(getLevelRules('deep_cave').regeneratesFromSeed).toBe(true);
    expect(getLevelRules('underground').regeneratesFromSeed).toBeFalsy();
  });

  it('hitting a rock segment sends the hero to that segment', () => {
    const rock = ugPuzzle.puzzleEntities.find(e => e.id === 'rock_left_1');
    const res = step(ug({ inventory: ['pickaxe'] }), { type: 'interact', entityId: rock.id, offer: ['pickaxe'], segment: 2 });
    expect(res.rejected).toBeUndefined();
    const centre = getSegmentedRockSegmentCenter(rock, 2, CAVE_WALL_VERTICES);
    expect(res.events.find(e => e.type === 'HeroMoved').to).toMatchObject({ x: centre.x, y: centre.y });
    expect(res.state.defeated).toContain('rock_left_1#s2');
    expect(res.events).toContainEqual(expect.objectContaining({ type: 'RockSegmentBroken', entityId: rock.id, index: 2 }));
  });

  it('peeking: a locked creature shows what it wants to empty hands, but stays locked', () => {
    const start = dc();
    const peek = step(start, { type: 'interact', entityId: 'goblin_tr_4', offer: [] });
    expect(peek.rejected?.reason).toBe('zone_locked');
    expect(peek.events).toEqual([{ type: 'EntityInspected', entityId: 'goblin_tr_4', walked: false }]);
    expect(peek.state).toBe(start);
    expect(peek.undoable).toBe(false);
    const offered = step(dc(), { type: 'interact', entityId: 'goblin_tr_4', offer: ['compass'] });
    expect(offered.rejected?.reason).toBe('zone_locked');
    expect(offered.events).toEqual([]);
  });

  it('a treasure collects the whole hoard and wins; a trade with the goal does not', () => {
    const won = step(dc({ unlockedZones: [1, 2, 3, 4] }), { type: 'interact', entityId: 'vault_treasure', offer: [] });
    expect(won.state.status).toBe('won');
    expect(won.events.map(e => e.type)).toEqual(expect.arrayContaining(['TreasureHoardCollected', 'Victory']));
    // Underground's goal is the vault rock: breaking it opens the vault, it does not win.
    const vault = ugPuzzle.puzzleEntities.find(e => e.id === ugPuzzle.goalEntityId);
    expect(getLevelRules('underground').isVictory(ug(), vault, true)).toBe(false);
  });

  it('rocks, chasms and guardians are what the walk goes around', () => {
    const byType = id => selectOccluderType('deep_cave', dcPuzzle.puzzleEntities.find(e => e.id === id));
    expect(byType('rock_3')).toBe('rock');
    const chasm = dcPuzzle.puzzleEntities.find(e => e.gateType === 'chasm');
    if (chasm) expect(byType(chasm.id)).toBe('chasm');
    expect(selectOccluderType('deep_cave', { id: 'x', isGatekeeper: true, gateType: 'guardian' })).toBe('guardian');
    expect(selectOccluderType('home_village', { id: 'troll', isGatekeeper: true })).toBeNull();
  });

  it('lightBrazier: refused in a locked zone (naming the gate), lit and undoable otherwise', () => {
    const locked = step(dc(), { type: 'lightBrazier', brazierId: 'brazier_2' });
    expect(locked.rejected?.reason).toBe('zone_locked');
    const gate = dcPuzzle.puzzleEntities.find(e => e.isGatekeeper && e.unlocksZones?.includes(2));
    expect(locked.rejected?.entityId).toBe(gate?.id);

    const lit = step(dc(), { type: 'lightBrazier', brazierId: 'brazier_1', arrivalPos: { x: 1, y: 2, zone: 1 } });
    expect(lit.rejected).toBeUndefined();
    expect(lit.undoable).toBe(true);
    expect(selectLitBraziers(lit.state)).toEqual(['brazier_1']);
    expect(lit.state.hero).toMatchObject({ x: 1, y: 2, zone: 1 });
    expect(lit.events).toContainEqual(expect.objectContaining({ type: 'LevelEvent', name: 'brazierLit' }));
    expect(step(dc(), { type: 'lightBrazier', brazierId: 'nope' }).rejected?.reason).toBe('unknown_entity');
  });

  it('settings: the same presets the View resolved before', () => {
    const ugRules = getLevelRules('underground');
    expect(ugRules.resolveSettings({ saved: null, explicit: null, targetSteps: 9, numDiggers: 2 }))
      .toEqual(deriveUndergroundSettingsFromSteps(9, 2));
    expect(ugRules.resolveSettings({ saved: { preset: 'hard' }, explicit: { preset: 'easy' }, targetSteps: 7, numDiggers: 0 }))
      .toEqual(normalizeUndergroundSettings({ preset: 'hard' }));
    const dcRules = getLevelRules('deep_cave');
    expect(dcRules.resolveSettings({ saved: null, explicit: null, targetSteps: 10, numDiggers: 3 }))
      .toEqual(normalizeDeepCaveSettings(DEFAULT_DEEP_CAVE_SETTINGS, { targetSteps: 10, numDiggers: 3 }));
    expect(dcRules.normalizeSettings({ preset: 'expert' })).toEqual(normalizeDeepCaveSettings({ preset: 'expert' }));
    expect(ugRules.nextLevelStart(DEFAULT_UNDERGROUND_SETTINGS)).toEqual({
      levelId: 'deep_cave',
      steps: DEEP_CAVE_PRESETS.normal.targetSteps,
      diggers: DEEP_CAVE_PRESETS.normal.numDiggers,
      settings: DEEP_CAVE_PRESETS.normal
    });
  });
});

describe('reachability and visibility selectors', () => {
  it('world height, torch radius and fixed lights', () => {
    expect(navigationWorldHeight('underground', 250)).toBe(295);
    expect(navigationWorldHeight('underground', 400)).toBe(400);
    expect(navigationWorldHeight('deep_cave', 250)).toBe(250);

    const withTorch = { levelId: 'underground', puzzle: { ...ugPuzzle, settings: { torchRadius: 31 } } };
    expect(settingsTorchRadius(withTorch, false)).toBe(31);
    expect(settingsTorchRadius(withTorch, true)).toBeNull();
    expect(settingsTorchRadius({ levelId: 'deep_cave', puzzle: withTorch.puzzle }, false)).toBeNull();

    const camp = { x: 50, y: 20 };
    expect(selectCaveLightSources(dc(), camp)).toEqual([
      { id: 'camp_fire', x: 50, y: 20, radius: 28, ambientColor: '#fde68a' }
    ]);
    const lit = selectCaveLightSources(dc({ levelState: { litBraziers: ['brazier_1'] } }), camp);
    expect(lit.map(s => s.id)).toEqual(['camp_fire', 'brazier_1']);
    expect(selectCaveLightSources(createGameState(getLevelDefinition('home_village'), loadFrozenPuzzle('home_village')), camp))
      .toEqual([]);
  });

  it('what the torch reaches, and what a click into the dark may do', () => {
    const state = dc();
    const segments = getProceduralObstacleSegments(dcPuzzle.puzzleEntities, dcPuzzle.geometry, []);
    const campPos = dcPuzzle.geometry.campPos;
    const query = { from: campPos, segments, radius: 30, yScale: 1, extraLightSources: [] };
    const seen = selectVisibleEntityIds(state, deepCave, query);
    const far = selectVisibleEntityIds(state, deepCave, { ...query, radius: 0.01 });
    expect(seen.size).toBeGreaterThanOrEqual(far.size);
    expect(selectVisibleBrazierIds(state, deepCave, query)).toBeInstanceOf(Set);
    expect(selectVisibleBrazierIds(ug(), underground, query)).toBeNull();

    const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const inside = { x: 5, y: 5 };
    const light = { polygon: null, extraPolygons: [], explored: [square] };
    expect(isPointRevealed(inside, { ...light, mode: 'revealed' })).toBe(true);
    expect(isPointRevealed(inside, { ...light, mode: 'fog' })).toBe(true);
    expect(isPointRevealed(inside, { ...light, mode: 'darkness' })).toBe(false);
    expect(isPointRevealed(inside, { ...light, explored: [], polygon: square, mode: 'darkness' })).toBe(true);

    const geo = { segments, polygons: [], worldWidth: 100, worldHeight: 256, yScale: 1, isotropic: true };
    // No rock is partly broken yet, so no click is a breach; other levels never have one.
    expect(findCaveBreach(state, { ...campPos, zone: 1 }, { x: 50, y: 60 }, geo)).toBeNull();
    expect(findCaveBreach({ ...state, levelId: 'home_village' }, { ...campPos, zone: 1 }, { x: 50, y: 60 }, geo)).toBeNull();
  });
});
