import { createRNG, shuffle } from '../../logic/rng.ts';
import type { Point2D } from '../../types/index.ts';
import {
  CRITTER_PERCHES,
  GARDEN_BRAZIERS,
  HIDING_SPOTS,
  type CritterPerchSpec,
  type HidingSpotSpec
} from './data.ts';

export interface NinjaCritterState {
  id: string;
  kind: 'frog' | 'owl';
  perchId: string;
}

export interface NinjaScatterArc {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  isShadow: boolean;
  startedAt?: number;
}

export const HERO_LANTERN_SCOUT_RADIUS = 26;
export const HERO_LANTERN_SPOOK_RADIUS = 18;

/**
 * Returns true if `(x, y)` lies inside any lit brazier's warm illumination pool
 * or inside the hero's handheld lantern pool when `lanternOn` is true.
 */
export function isPointLitByGardenLight(
  point: Point2D,
  heroPos: Point2D,
  lanternOn: boolean,
  litBraziers: readonly string[]
): boolean {
  if (lanternOn) {
    const dHero = Math.hypot(point.x - heroPos.x, point.y - heroPos.y);
    if (dHero <= HERO_LANTERN_SPOOK_RADIUS) return true;
  }
  for (const b of GARDEN_BRAZIERS) {
    if (!litBraziers.includes(b.id)) continue;
    if (Math.hypot(point.x - b.x, point.y - b.y) <= b.radius) {
      return true;
    }
  }
  return false;
}

/**
 * Computes whether a hidden ninja at `spot` is currently catchable by clicking:
 * - Handheld lantern must be OFF (darkness stalking) AND player's eyes must be dark-adapted.
 * - A `shadow` ninja inside a lit brazier pool is flushed out (cannot stay hidden in light).
 * - A `behind` ninja stays physically occluded regardless of distant light, and can be
 *   caught once the player is dark-adapted with Lantern OFF.
 */
export function isNinjaCatchableAtSpot(
  spot: HidingSpotSpec,
  lanternOn: boolean,
  adaptationMoves: number,
  requiredAdaptMoves: number,
  litBraziers: readonly string[]
): boolean {
  if (lanternOn) return false;
  if (adaptationMoves < requiredAdaptMoves) return false;
  if (spot.kind === 'shadow') {
    for (const b of GARDEN_BRAZIERS) {
      if (litBraziers.includes(b.id) && Math.hypot(spot.x - b.x, spot.y - b.y) <= b.radius) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Computes whether a hidden ninja's eyes should be able to glint right now:
 * - In handheld Lantern ON mode: distant eyes glint within scouting band (`18..56` units) so the
 *   player can spot suspicious eyes from afar, while close-range eyes clamp shut (`<= 18`).
 * - In Lantern OFF mode: dark-adapted eyes perceive glints clearly; dazzled eyes (`0` adaptation)
 *   suppress faint glints.
 */
export function getNinjaEyeGlintStrength(
  spot: HidingSpotSpec,
  heroPos: Point2D,
  lanternOn: boolean,
  adaptationMoves: number,
  requiredAdaptMoves: number,
  litBraziers: readonly string[]
): number {
  const dist = Math.hypot(spot.x - heroPos.x, spot.y - heroPos.y);
  const nearLitBrazier = GARDEN_BRAZIERS.some(
    b => litBraziers.includes(b.id) && Math.hypot(spot.x - b.x, spot.y - b.y) <= b.radius
  );

  // A shadow-hidden ninja exposed by a lit brazier cannot comfortably stay hidden there
  if (spot.kind === 'shadow' && nearLitBrazier) return 0;

  if (lanternOn) {
    // Close approach with lantern ON spooks ninjas into clamping eyes shut
    if (dist <= HERO_LANTERN_SPOOK_RADIUS) return 0;
    // Medium/long range lantern light catches distant reflective eyes
    return dist <= 58 ? 0.72 : 0.25;
  }

  const ratio = requiredAdaptMoves <= 0 ? 1 : Math.min(1, adaptationMoves / requiredAdaptMoves);
  if (ratio <= 0) return 0.14;
  return 0.35 + 0.65 * ratio;
}

/**
 * Reassigns all still-undiscovered ninjas to unused hiding spots (excluding `excludeSpotIds`
 * and optionally shadow spots inside lit braziers) and returns the new slot map + leap arcs.
 */
export function scatterHiddenNinjas(
  unfoundNinjaIds: readonly string[],
  currentSlotMap: Record<string, string>,
  litBraziers: readonly string[],
  seedKey: string | number,
  excludeSpotIds: readonly string[] = []
): { nextSlotMap: Record<string, string>; arcs: NinjaScatterArc[] } {
  const rng = createRNG(seedKey);
  const excluded = new Set(excludeSpotIds);
  const nextSlotMap: Record<string, string> = { ...currentSlotMap };
  const arcs: NinjaScatterArc[] = [];

  const validSpots = HIDING_SPOTS.filter(spot => {
    if (excluded.has(spot.id)) return false;
    if (spot.kind === 'shadow') {
      const litByBrazier = GARDEN_BRAZIERS.some(
        b => litBraziers.includes(b.id) && Math.hypot(spot.x - b.x, spot.y - b.y) <= b.radius
      );
      if (litByBrazier) return false;
    }
    return true;
  });

  const pool = shuffle(validSpots.length >= unfoundNinjaIds.length ? validSpots : [...HIDING_SPOTS], rng);
  const taken = new Set<string>();

  for (const ninjaId of unfoundNinjaIds) {
    const oldSpotId = currentSlotMap[ninjaId];
    const oldSpot = HIDING_SPOTS.find(s => s.id === oldSpotId);
    const candidate =
      pool.find(s => !taken.has(s.id) && s.id !== oldSpotId) ||
      pool.find(s => !taken.has(s.id)) ||
      oldSpot;
    if (!candidate) continue;
    taken.add(candidate.id);
    nextSlotMap[ninjaId] = candidate.id;
    if (oldSpot && oldSpot.id !== candidate.id) {
      arcs.push({
        id: ninjaId,
        fromX: oldSpot.x,
        fromY: oldSpot.y,
        toX: candidate.x,
        toY: candidate.y,
        isShadow: candidate.kind === 'shadow',
        startedAt: Date.now()
      });
    }
  }

  return { nextSlotMap, arcs };
}

export function createInitialCritters(count: number, seedKey: string | number): NinjaCritterState[] {
  if (count <= 0) return [];
  const rng = createRNG(`${seedKey}_critters`);
  const shuffledPerches = shuffle([...CRITTER_PERCHES], rng);
  return shuffledPerches.slice(0, Math.min(count, shuffledPerches.length)).map((perch, idx) => ({
    id: `critter_${idx + 1}`,
    kind: perch.kind,
    perchId: perch.id
  }));
}

export function hopCritters(
  critters: readonly NinjaCritterState[],
  seedKey: string | number,
  onlyCritterId?: string
): NinjaCritterState[] {
  if (critters.length === 0) return [];
  const rng = createRNG(seedKey);
  const occupied = new Set(critters.map(c => c.perchId));
  return critters.map(c => {
    if (onlyCritterId && c.id !== onlyCritterId) return c;
    const sameKindPerches = shuffle(
      CRITTER_PERCHES.filter((p: CritterPerchSpec) => p.kind === c.kind && p.id !== c.perchId && !occupied.has(p.id)),
      rng
    );
    const fallback = shuffle(
      CRITTER_PERCHES.filter((p: CritterPerchSpec) => p.id !== c.perchId && !occupied.has(p.id)),
      rng
    );
    const target = sameKindPerches[0] || fallback[0];
    if (!target) return c;
    occupied.delete(c.perchId);
    occupied.add(target.id);
    return { ...c, perchId: target.id, kind: target.kind };
  });
}
