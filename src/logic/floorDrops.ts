import type { CaveWallVertices, Point2D } from '../types/index.ts';
import { getCorridorBounds } from './geometry.ts';

export interface FloorDropOptions {
  count: number;
  /** Where the hero stands (the loot lands around it). */
  anchor: Point2D & { zone: number };
  /** The entity the loot came from: drops are nudged a little toward it. */
  toward?: Point2D;
  /** Items already lying in the world (new drops avoid stacking on them). */
  existing: readonly Point2D[];
  /** Isotropic (procedural) maps have no fixed 0–100 x band. */
  isotropic: boolean;
  /** Cave corridor walls the drops are kept inside (Underground). */
  corridor?: CaveWallVertices | null;
}

/**
 * Where `count` items that did not fit in the backpack land on the floor next to the hero: fanned out,
 * nudged toward their source, kept off existing drops and inside the corridor walls.
 */
export function computeFloorDropPositions({
  count,
  anchor,
  toward,
  existing,
  isotropic,
  corridor = null
}: FloorDropOptions): Array<Point2D & { zone: number }> {
  const safeCount = Math.max(1, Math.floor(count || 1));
  const baseY = corridor ? Math.max(2, Math.min(98.5, anchor.y)) : anchor.y;
  const baseX = anchor.x;
  const nudgeDx = toward ? Math.max(-2.5, Math.min(2.5, (toward.x - baseX) * 0.25)) : 0;
  const nudgeDy = toward ? Math.max(-1.8, Math.min(1.8, (toward.y - baseY) * 0.25)) : 0;

  const drops: Array<Point2D & { zone: number }> = [];
  for (let i = 0; i < safeCount; i++) {
    const fanX = safeCount > 1 ? (i - (safeCount - 1) / 2) * 4.5 : 0;
    let dropX = baseX + nudgeDx + fanX;
    let dropY = baseY + nudgeDy;

    const allPlaced = [...existing, ...drops];
    if (allPlaced.some(ci => Math.hypot(ci.x - dropX, ci.y - dropY) < 3)) {
      dropX += i % 2 === 0 ? 3.5 : -3.5;
      dropY += 1.2;
    }

    if (corridor) {
      dropY = Math.max(2, Math.min(98.5, dropY));
      const bounds = getCorridorBounds(dropY, corridor, dropX >= 50);
      const minSafe = bounds.xLeft + 3;
      const maxSafe = bounds.xRight - 3;
      dropX = minSafe <= maxSafe ? Math.max(minSafe, Math.min(maxSafe, dropX)) : (bounds.xLeft + bounds.xRight) * 0.5;
    } else if (!isotropic) {
      dropX = Math.max(6, Math.min(94, dropX));
    }

    drops.push({ x: dropX, y: dropY, zone: anchor.zone });
  }
  return drops;
}
