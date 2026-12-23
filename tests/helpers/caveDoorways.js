import { expect } from 'vitest';
import {
  DEEP_CAVE_CORRIDOR_MIN_WIDTH,
  DEEP_CAVE_HERO_RADIUS,
  DEEP_CAVE_SLOT_COLS
} from '../../src/constants.js';
import {
  buildTestSlotLayout,
  getSlotCenter,
  getWorldDimensions,
  rasterizeSlotGrid
} from '../../src/levels/deep_cave/slotGrid.js';
import { findGlobalPath } from '../../src/logic/pathfinding.js';
import { createRNG } from '../../src/logic/rng.js';
import { getProceduralObstacleSegments } from '../../src/logic/visibility.js';

/** Deep Cave: doorway collars have no gaps and are wide enough, and every active slot can be reached, in 3 to 6 rows. */
export function expectOpenDoorways(seeds) {
  for (let rows = 3; rows <= 6; rows++) {
    for (const s of seeds) {
      const rng = createRNG(`phase2-${rows}-${s}`);
      const slots = buildTestSlotLayout(rows, rng);
      const geo = rasterizeSlotGrid(slots, rows, {}, rng);
      const dims = getWorldDimensions(rows);

      const wallSegments = getProceduralObstacleSegments([], geo, []);

      for (const collar of Object.values(geo.doorways)) {
        const cb = collar.collarBounds;
        if (collar.orientation === 'horizontal') {
          expect(cb.xRight - cb.xLeft).toBeGreaterThanOrEqual(DEEP_CAVE_CORRIDOR_MIN_WIDTH - 1e-4);
          // Both left and right collar walls must touch cb.xLeft and cb.xRight with vertical wall segments across cb.yTop..cb.yBottom
          const touchesLeft = wallSegments.some(seg =>
            Math.abs(seg.a.x - cb.xLeft) < 1e-3 &&
            Math.abs(seg.b.x - cb.xLeft) < 1e-3 &&
            Math.min(seg.a.y, seg.b.y) <= cb.yTop + 1e-3 &&
            Math.max(seg.a.y, seg.b.y) >= cb.yBottom - 1e-3
          );
          const touchesRight = wallSegments.some(seg =>
            Math.abs(seg.a.x - cb.xRight) < 1e-3 &&
            Math.abs(seg.b.x - cb.xRight) < 1e-3 &&
            Math.min(seg.a.y, seg.b.y) <= cb.yTop + 1e-3 &&
            Math.max(seg.a.y, seg.b.y) >= cb.yBottom - 1e-3
          );
          expect(touchesLeft).toBe(true);
          expect(touchesRight).toBe(true);
        } else {
          expect(cb.yBottom - cb.yTop).toBeGreaterThanOrEqual(DEEP_CAVE_CORRIDOR_MIN_WIDTH - 1e-4);
          const touchesTop = wallSegments.some(seg =>
            Math.abs(seg.a.y - cb.yTop) < 1e-3 &&
            Math.abs(seg.b.y - cb.yTop) < 1e-3 &&
            Math.min(seg.a.x, seg.b.x) <= cb.xLeft + 1e-3 &&
            Math.max(seg.a.x, seg.b.x) >= cb.xRight - 1e-3
          );
          const touchesBottom = wallSegments.some(seg =>
            Math.abs(seg.a.y - cb.yBottom) < 1e-3 &&
            Math.abs(seg.b.y - cb.yBottom) < 1e-3 &&
            Math.min(seg.a.x, seg.b.x) <= cb.xLeft + 1e-3 &&
            Math.max(seg.a.x, seg.b.x) >= cb.xRight - 1e-3
          );
          expect(touchesTop).toBe(true);
          expect(touchesBottom).toBe(true);
        }
      }

      // Verify A* navigability from camp to every active slot center at r_hero = 3.0
      const activeCenters = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < DEEP_CAVE_SLOT_COLS; c++) {
          if (slots[r][c].active) {
            activeCenters.push({ ...getSlotCenter(c, r, dims), c, r });
          }
        }
      }
      const start = activeCenters[0];
      for (let i = 1; i < activeCenters.length; i++) {
        const target = activeCenters[i];
        const path = findGlobalPath(
          start,
          target,
          wallSegments,
          { width: geo.worldWidth, height: geo.worldHeight },
          geo.obstaclePolygons,
          3,
          { radius: DEEP_CAVE_HERO_RADIUS, maxIters: 4000 }
        );
        expect(path.length).toBeGreaterThan(0);
      }
    }
  }
}
