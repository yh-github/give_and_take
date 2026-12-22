import { useState, useEffect, useRef, useMemo } from 'react';
import { LANTERNFISH_WILD_LIGHT_RADIUS } from '../../constants.ts';
import {
  selectCaveLightSources,
  selectLightPolygon,
  selectVisibleBrazierIds,
  selectVisibleEntityIds,
  selectVisibleWorldItemIds,
  settingsTorchRadius,
  type LightSource,
  type SeaConfig,
  type SeaViewConfig
} from '../../engine/index.ts';
import {
  isFogPersistentCaveStructure,
  resolveCaveDarknessMode,
  type CaveDarknessMode
} from '../../levels/cave_shared/presets.ts';
import { glideTrail } from '../../levels/cave_shared/darkness.ts';
import { CAVE_WALL_VERTICES } from '../../levels/underground/components.tsx';
import { isCampChestItem } from '../../logic/campChest.ts';
import { getObstacleSegments, getProceduralObstacleSegments } from '../../logic/visibility.ts';
import { DEFAULT_LIGHTING } from '../GameMenu.tsx';
import type {
  CampItemState,
  ExtraLightPolygon,
  LevelDefinition,
  LightingSettings,
  PathHistoryPoint,
  Point2D,
  PuzzleData,
  SavePayload
} from '../../types/index.ts';

export interface UseLightingAndVisibilityParams {
  level: LevelDefinition;
  puzzle: PuzzleData | null;
  savedState: SavePayload | null | undefined;
  useIsotropic: boolean;
  debugMode: boolean;
  lightingSettings: LightingSettings;
  sea: SeaConfig | null | undefined;
  seaView: SeaViewConfig | null | undefined;
  inventory: string[];
  unlockedZones: number[];
  defeated: string[];
  campItems: CampItemState[];
  screens: number;
  isTransformed: boolean;
  litBraziers: string[];
  effectiveCampPos: Point2D;
  tempPlayerPos: PathHistoryPoint | null;
  pathHistory: PathHistoryPoint[];
  wildLightSources: Point2D[];
  deepCaveSettings: Record<string, any> | null | undefined;
  targetSteps: number;
  yScale: number;
  /** How long the hero sprite takes to glide to its latest position. */
  moveDurationMs: number;
}

/** The sprite arrives just before this ends, or the next step of the walk replaces the trail. */
const TRAIL_SLACK_MS = 60;
const NO_TRAIL: Point2D[] = [];

/** While the hero glides (caves): points the torch passes on the way to `pos`. Empty at rest. */
function useTorchTrail(pos: Point2D | null, yScale: number, durationMs: number, enabled: boolean): Point2D[] {
  const [glide, setGlide] = useState<{ pos: Point2D | null; trail: Point2D[] }>({ pos, trail: NO_TRAIL });
  if (glide.pos?.x !== pos?.x || glide.pos?.y !== pos?.y) {
    setGlide({
      pos,
      trail: enabled && pos && glide.pos && durationMs > 0 ? glideTrail(glide.pos, pos, yScale) : NO_TRAIL
    });
  }
  useEffect(() => {
    if (glide.trail.length === 0) return;
    const timer = setTimeout(
      () => setGlide(prev => (prev === glide ? { pos: glide.pos, trail: NO_TRAIL } : prev)),
      durationMs + TRAIL_SLACK_MS
    );
    return () => clearTimeout(timer);
  }, [glide, durationMs]);
  return glide.trail;
}

const withAll = (base: Set<string> | null, more: Set<string> | null | undefined): Set<string> | null =>
  base && more && more.size > 0 ? new Set([...base, ...more]) : base;

/**
 * Owns radial lighting polygons, obstacle segments, entity/brazier/item visibility sets,
 * and explored fog-of-war polygon sampling for `GameInstance`.
 */
export function useLightingAndVisibility({
  level,
  puzzle,
  savedState,
  useIsotropic,
  debugMode,
  lightingSettings,
  sea,
  seaView,
  inventory,
  unlockedZones,
  defeated,
  campItems,
  screens,
  isTransformed,
  litBraziers,
  effectiveCampPos,
  tempPlayerPos,
  pathHistory,
  wildLightSources,
  deepCaveSettings,
  targetSteps,
  yScale,
  moveDurationMs
}: UseLightingAndVisibilityParams) {
  const [exploredPolygons, setExploredPolygons] = useState<string[]>(() => savedState?.exploredPolygons || []);
  const [exploredEntityIds, setExploredEntityIds] = useState<string[]>(() => savedState?.exploredEntityIds || []);
  const [exploredBrazierIds, setExploredBrazierIds] = useState<string[]>(() => savedState?.exploredBrazierIds || []);
  const lastExploredSampleRef = useRef<{ x: number; y: number; defLen: number; radius: number } | null>(null);
  const exploredSampleAnchorsRef = useRef<Array<{ x: number; y: number; radius: number; defLen: number }>>([]);
  const needsExploredSeedFromSaveRef = useRef(
    Boolean(savedState && (!savedState.exploredPolygons || savedState.exploredPolygons.length === 0) && (savedState.pathHistory?.length || 0) > 1)
  );

  const activeTorchRadius = useMemo(() => {
    const customTorchRadius =
      puzzle?.settings && typeof puzzle.settings.torchRadius === 'number'
        ? puzzle.settings.torchRadius
        : null;
    if (useIsotropic && !debugMode && customTorchRadius) {
      return customTorchRadius;
    }
    const caveTorchRadius = puzzle && !debugMode
      ? settingsTorchRadius({ levelId: level.id, puzzle }, lightingSettings.radius !== DEFAULT_LIGHTING.radius)
      : null;
    if (caveTorchRadius) {
      return caveTorchRadius;
    }
    if (seaView?.torchRadius && !debugMode) {
      const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
      return seaView.torchRadius(pPos ?? null, inventory);
    }
    return lightingSettings?.radius || lightingSettings?.torchRadius || 50;
  }, [useIsotropic, debugMode, puzzle?.settings, lightingSettings, level.id, seaView, inventory, tempPlayerPos, pathHistory]);

  const caveDarknessMode: CaveDarknessMode = useMemo(() => {
    if (seaView?.fogOfWar) return 'fog';
    if (!level.mechanics.isCaveType || level.mechanics.darknessType !== 'radial') return 'darkness';
    return resolveCaveDarknessMode(
      level.id,
      (puzzle?.settings as Record<string, any> | null) ||
        (deepCaveSettings as Record<string, any> | null) ||
        { targetSteps }
    );
  }, [level.mechanics.isCaveType, level.mechanics.darknessType, level.id, puzzle?.settings, deepCaveSettings, targetSteps]);

  const effectiveLighting = useMemo(() => ({
    ...lightingSettings,
    radius: activeTorchRadius
  }), [lightingSettings, activeTorchRadius]);

  const obstacleSegments = useMemo(() => {
    if (!puzzle) return [];
    if (level.getObstacleSegments) return level.getObstacleSegments(puzzle.puzzleEntities, unlockedZones, defeated, screens, puzzle.geometry, isTransformed);
    if (useIsotropic && puzzle.geometry) return getProceduralObstacleSegments(puzzle.puzzleEntities, puzzle.geometry, defeated);
    return getObstacleSegments(puzzle.puzzleEntities, CAVE_WALL_VERTICES, unlockedZones, defeated, screens);
  }, [puzzle?.puzzleEntities, puzzle?.geometry, unlockedZones, defeated, screens, level, useIsotropic, isTransformed]);

  const obstaclePolygons = useMemo(() => {
    if (level.getObstaclePolygons) return level.getObstaclePolygons(screens, puzzle?.geometry);
    return (useIsotropic && puzzle?.geometry?.obstaclePolygons) ? puzzle.geometry.obstaclePolygons : [];
  }, [level, screens, useIsotropic, puzzle?.geometry]);

  const polyPoints = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial') return null;
    if (activeTorchRadius <= 0) return null;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return null;
    return selectLightPolygon({ from: pPos, segments: obstacleSegments, radius: activeTorchRadius, yScale });
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, tempPlayerPos, pathHistory, obstacleSegments, activeTorchRadius, yScale]);

  /** Ship Wreck v2: the strongroom's guardian (the Marooned Spirit) is satisfied. */
  const isStrongroomGuardianDone = Boolean(sea?.strongroom && defeated.includes(sea.strongroom.guardianId));

  const staticExtraLightSources = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial') return [];
    // The camp fire and lit braziers (engine selector), plus the sea's own lights.
    const sources: LightSource[] = selectCaveLightSources(
      { levelId: level.id, puzzle, levelState: { litBraziers } },
      effectiveCampPos
    );
    if (seaView?.extraLightSources) sources.push(...seaView.extraLightSources(puzzle, isStrongroomGuardianDone));
    return sources;
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, level.id, seaView, effectiveCampPos, litBraziers, isStrongroomGuardianDone]);

  const wildExtraLightSources = useMemo(() => {
    const wild = seaView?.wildLights;
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial' || !wild) {
      return [];
    }
    const sources: Array<{ id: string; x: number; y: number; radius: number; ambientColor?: string }> = [];
    const { bounds } = wild;
    wildLightSources.forEach((wl, idx) => {
      if (wl.x < bounds.minX || wl.x > bounds.maxX || wl.y < bounds.minY || wl.y > bounds.maxY) return;
      sources.push({
        id: `wild_lantern_${idx}`,
        x: wl.x,
        y: wl.y,
        radius: LANTERNFISH_WILD_LIGHT_RADIUS + 12,
        ambientColor: '#67e8f9'
      });
    });
    return sources;
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, seaView, wildLightSources]);

  const extraLightSources = useMemo(
    () => (wildExtraLightSources.length === 0 ? staticExtraLightSources : [...staticExtraLightSources, ...wildExtraLightSources]),
    [staticExtraLightSources, wildExtraLightSources]
  );

  const staticExtraLightPolygons: ExtraLightPolygon[] = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial' || staticExtraLightSources.length === 0) return [];
    return staticExtraLightSources.map(src => ({
      id: src.id,
      x: src.x,
      y: src.y,
      radius: src.radius,
      ambientColor: src.ambientColor,
      polygon: selectLightPolygon({ from: src, segments: obstacleSegments, radius: src.radius, yScale })
    }));
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, staticExtraLightSources, obstacleSegments, yScale]);

  const wildExtraLightPolygons: ExtraLightPolygon[] = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial' || wildExtraLightSources.length === 0) return [];
    return wildExtraLightSources.map(src => ({
      id: src.id,
      x: src.x,
      y: src.y,
      radius: src.radius,
      ambientColor: src.ambientColor,
      polygon: selectLightPolygon({ from: src, segments: obstacleSegments, radius: src.radius, yScale })
    }));
  }, [puzzle, level.mechanics.hasDarkness, level.mechanics.darknessType, wildExtraLightSources, obstacleSegments, yScale]);

  const extraLightPolygons: ExtraLightPolygon[] = useMemo(
    () => (wildExtraLightPolygons.length === 0 ? staticExtraLightPolygons : [...staticExtraLightPolygons, ...wildExtraLightPolygons]),
    [staticExtraLightPolygons, wildExtraLightPolygons]
  );

  const entityDetectRadius = (seaView?.fogOfWar && activeTorchRadius <= 0) ? seaView.fogOfWar.unlitDetectRadius : activeTorchRadius;

  // What the torch and the other lights reach (engine selectors); `null` = no radial darkness on this level.
  const lightQuery = useMemo(() => {
    if (!puzzle || !level.mechanics.hasDarkness || level.mechanics.darknessType !== 'radial') return null;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return null;
    return {
      scene: { levelId: level.id, puzzle },
      query: { from: pPos, segments: obstacleSegments, radius: entityDetectRadius, yScale, extraLightSources }
    };
  }, [puzzle, level.id, level.mechanics.hasDarkness, level.mechanics.darknessType, tempPlayerPos, pathHistory, obstacleSegments, yScale, entityDetectRadius, extraLightSources]);

  const visibleEntitiesSet = useMemo(
    () => (lightQuery ? selectVisibleEntityIds(lightQuery.scene, level, lightQuery.query) : null),
    [lightQuery, level]
  );

  const visibleBraziersSet = useMemo(
    () => (lightQuery ? selectVisibleBrazierIds(lightQuery.scene, level, lightQuery.query) : null),
    [lightQuery, level]
  );

  const visibleCampItemsSet = useMemo(() => {
    if (!lightQuery || campItems.length === 0) return null;
    const worldCampItems = campItems.filter(ci => !isCampChestItem(level.id, ci));
    return selectVisibleWorldItemIds(lightQuery.scene, level, worldCampItems, lightQuery.query);
  }, [lightQuery, campItems, level]);

  // The torch glides with the hero, so what it passes stays on show until the hero arrives.
  const torchTrail = useTorchTrail(
    tempPlayerPos || pathHistory[pathHistory.length - 1] || null,
    yScale,
    moveDurationMs,
    Boolean(level.mechanics.isCaveType)
  );
  const passingLight = useMemo(() => {
    if (!lightQuery || torchTrail.length === 0) return null;
    const entities = new Set<string>();
    const braziers = new Set<string>();
    const items = new Set<string>();
    const worldItems = campItems.filter(ci => !isCampChestItem(level.id, ci));
    for (const from of torchTrail) {
      const query = { ...lightQuery.query, from, extraLightSources: [] };
      selectVisibleEntityIds(lightQuery.scene, level, query)?.forEach(id => entities.add(id));
      selectVisibleBrazierIds(lightQuery.scene, level, query)?.forEach(id => braziers.add(id));
      if (worldItems.length > 0) {
        selectVisibleWorldItemIds(lightQuery.scene, level, worldItems, query)?.forEach(id => items.add(id));
      }
    }
    return { entities, braziers, items };
  }, [lightQuery, torchTrail, campItems, level]);

  useEffect(() => {
    if (!puzzle || caveDarknessMode === 'darkness' || !polyPoints || polyPoints.length < 3) return;
    const pPos = tempPlayerPos || pathHistory[pathHistory.length - 1];
    if (!pPos) return;

    const toPointsStr = (pts: ReadonlyArray<{ x: number; y: number }>) =>
      pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    // Seed explored polygons along saved pathHistory ONLY when hydrating a compact save
    if (needsExploredSeedFromSaveRef.current) {
      needsExploredSeedFromSaveRef.current = false;
      const seededPolys: string[] = [];
      const seededAnchors: Array<{ x: number; y: number; radius: number; defLen: number }> = [];
      const seededEntities = new Set<string>(visibleEntitiesSet ? Array.from(visibleEntitiesSet) : []);
      const seededBraziers = new Set<string>(visibleBraziersSet ? Array.from(visibleBraziersSet) : []);
      let prevPt: Point2D | null = null;
      for (const wp of pathHistory) {
        if (prevPt && Math.hypot(wp.x - prevPt.x, (wp.y - prevPt.y) * yScale) < 6) continue;
        prevPt = wp;
        const wpQuery = { from: wp, segments: obstacleSegments, radius: activeTorchRadius, yScale, extraLightSources };
        const wpPoly = selectLightPolygon(wpQuery);
        if (wpPoly && wpPoly.length >= 3) {
          seededPolys.push(toPointsStr(wpPoly));
          seededAnchors.push({ x: wp.x, y: wp.y, radius: activeTorchRadius, defLen: defeated.length });
        }
        selectVisibleEntityIds({ levelId: level.id, puzzle }, level, wpQuery).forEach(id => seededEntities.add(id));
      }
      const curStr = toPointsStr(polyPoints);
      if (seededPolys[seededPolys.length - 1] !== curStr) {
        seededPolys.push(curStr);
        seededAnchors.push({ x: pPos.x, y: pPos.y, radius: activeTorchRadius, defLen: defeated.length });
      }
      lastExploredSampleRef.current = { x: pPos.x, y: pPos.y, defLen: defeated.length, radius: activeTorchRadius };
      exploredSampleAnchorsRef.current = seededAnchors.slice(-56);
      setExploredPolygons(seededPolys.slice(-56));
      setExploredEntityIds(Array.from(seededEntities));
      setExploredBrazierIds(Array.from(seededBraziers));
      return;
    }

    const last = lastExploredSampleRef.current;
    const minSampleDist = seaView?.fogOfWar?.exploreSampleDist ?? 4.5;
    const distFromLast = last ? Math.hypot(pPos.x - last.x, (pPos.y - last.y) * yScale) : Infinity;
    const shouldSamplePoly =
      exploredPolygons.length === 0 ||
      !last ||
      distFromLast >= minSampleDist ||
      defeated.length !== last.defLen ||
      activeTorchRadius !== last.radius;

    if (shouldSamplePoly) {
      const alreadyCoveredByAnchor =
        exploredPolygons.length > 0 &&
        last &&
        defeated.length === last.defLen &&
        exploredSampleAnchorsRef.current.some(
          (a) =>
            a.defLen === defeated.length &&
            a.radius >= activeTorchRadius &&
            Math.hypot(pPos.x - a.x, (pPos.y - a.y) * yScale) < minSampleDist * 0.85
        );
      lastExploredSampleRef.current = { x: pPos.x, y: pPos.y, defLen: defeated.length, radius: activeTorchRadius };
      if (!alreadyCoveredByAnchor) {
        const nextStr = toPointsStr(polyPoints);
        exploredSampleAnchorsRef.current = [
          ...exploredSampleAnchorsRef.current.slice(-55),
          { x: pPos.x, y: pPos.y, radius: activeTorchRadius, defLen: defeated.length }
        ];
        setExploredPolygons(prev => {
          if (prev[prev.length - 1] === nextStr) return prev;
          const next = [...prev, nextStr];
          return next.length > 56 ? next.slice(next.length - 56) : next;
        });
      }
    }

    if (visibleEntitiesSet && visibleEntitiesSet.size > 0) {
      setExploredEntityIds(prev => {
        const missing: string[] = [];
        visibleEntitiesSet.forEach(id => {
          if (!prev.includes(id)) missing.push(id);
        });
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }

    if (visibleBraziersSet && visibleBraziersSet.size > 0) {
      setExploredBrazierIds(prev => {
        const missing: string[] = [];
        visibleBraziersSet.forEach(id => {
          if (!prev.includes(id)) missing.push(id);
        });
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }
  }, [
    puzzle, caveDarknessMode, polyPoints, tempPlayerPos, pathHistory, defeated.length,
    activeTorchRadius, yScale, obstacleSegments, level.id, level.mechanics.hasPickaxe,
    extraLightSources, visibleEntitiesSet, visibleBraziersSet, exploredPolygons.length
  ]);

  const exploredPolygonPointsList = useMemo(
    () =>
      exploredPolygons.map((polyStr) =>
        polyStr
          .split(' ')
          .map((pair) => {
            const [px, py] = pair.split(',').map(Number);
            return { x: px, y: py };
          })
          .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y))
      ),
    [exploredPolygons]
  );

  const effectiveVisibleEntitiesSet = useMemo(() => {
    if (caveDarknessMode === 'darkness' || !visibleEntitiesSet) return visibleEntitiesSet;
    if (caveDarknessMode === 'revealed' || seaView?.fogOfWar) {
      return new Set([...visibleEntitiesSet, ...exploredEntityIds]);
    }
    const entityById = new Map((puzzle?.puzzleEntities || []).map(e => [e.id, e]));
    const persistentStructuralIds = exploredEntityIds.filter((id) =>
      isFogPersistentCaveStructure(entityById.get(id), Boolean(level.mechanics.hasPickaxe))
    );
    return new Set([...visibleEntitiesSet, ...persistentStructuralIds]);
  }, [caveDarknessMode, seaView, visibleEntitiesSet, exploredEntityIds, puzzle?.puzzleEntities, level.mechanics.hasPickaxe]);

  const effectiveVisibleBraziersSet = useMemo(() => {
    if (caveDarknessMode === 'darkness' || !visibleBraziersSet) return visibleBraziersSet;
    return new Set([...visibleBraziersSet, ...exploredBrazierIds]);
  }, [caveDarknessMode, visibleBraziersSet, exploredBrazierIds]);

  const effectiveVisibleCampItemsSet = useMemo(() => {
    if (caveDarknessMode !== 'revealed' || !visibleCampItemsSet) return visibleCampItemsSet;
    return new Set(campItems.map(ci => String(ci.uid)));
  }, [caveDarknessMode, visibleCampItemsSet, campItems]);

  const shownEntitiesSet = useMemo(
    () => withAll(effectiveVisibleEntitiesSet, passingLight?.entities),
    [effectiveVisibleEntitiesSet, passingLight]
  );
  const shownBraziersSet = useMemo(
    () => withAll(effectiveVisibleBraziersSet, passingLight?.braziers),
    [effectiveVisibleBraziersSet, passingLight]
  );
  const shownCampItemsSet = useMemo(
    () => withAll(effectiveVisibleCampItemsSet, passingLight?.items),
    [effectiveVisibleCampItemsSet, passingLight]
  );

  const debugSegments = useMemo(() => {
    if (!debugMode || !obstacleSegments) return [];
    return obstacleSegments;
  }, [debugMode, obstacleSegments]);

  const wallSegments = useMemo(() => {
    return obstacleSegments.filter(s => !s.isRock);
  }, [obstacleSegments]);

  return {
    exploredPolygons,
    setExploredPolygons,
    exploredEntityIds,
    setExploredEntityIds,
    exploredBrazierIds,
    setExploredBrazierIds,
    lastExploredSampleRef,
    exploredSampleAnchorsRef,
    needsExploredSeedFromSaveRef,
    activeTorchRadius,
    caveDarknessMode,
    effectiveLighting,
    obstacleSegments,
    obstaclePolygons,
    polyPoints,
    isStrongroomGuardianDone,
    staticExtraLightSources,
    extraLightSources,
    extraLightPolygons,
    entityDetectRadius,
    lightQuery,
    visibleEntitiesSet,
    visibleBraziersSet,
    visibleCampItemsSet,
    exploredPolygonPointsList,
    effectiveVisibleEntitiesSet: shownEntitiesSet,
    effectiveVisibleBraziersSet: shownBraziersSet,
    effectiveVisibleCampItemsSet: shownCampItemsSet,
    debugSegments,
    wallSegments
  };
}
