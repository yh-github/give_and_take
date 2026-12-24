/** Ways across the island: where a click leads, and how to walk there. No drawing, no clock. */
import { findGridPath, groundAtDrawn, nearestLabelled } from '../../../logic/terrain.ts';
import type { Point2D } from '../../../types/index.ts';
import { cellOf, standingHeight, walkMap, type Island } from './buildIsland.ts';

export interface Footing extends Point2D {
  h: number;
}

export interface RouteOptions {
  /** The troll lets people pass. */
  trollOpen: boolean;
  /** Stop this far from the target, in world units (to talk to whoever stands there). */
  stopShort?: number;
}

export interface IslandRoutes {
  /** The ground (or bridge deck, or the hollow behind the falls) seen at a drawn world point. */
  groundSeenAt(drawn: Point2D): Point2D;
  /** The nearest place to `drawn` where one can stand. */
  standAt(drawn: Point2D): Footing;
  /**
   * The way from a place on the ground to what is seen at `drawn`, without the starting point. It leads as near as
   * one can get; when only the troll is in the way, up to him. `[]`: there already. `null`: no way at all.
   */
  route(from: Point2D, drawn: Point2D, options: RouteOptions): Footing[] | null;
}

export function createIslandRoutes(island: Island): IslandRoutes {
  const { grid: { cols, cell }, falls, places, decks } = island;
  const open = walkMap(island);
  const guarded = walkMap(island, ['troll']);
  const gate = new Set(island.gateCells.troll);
  const centre = (i: number): Point2D => ({ x: (i % cols) * cell, y: Math.floor(i / cols) * cell });
  const footing = (p: Point2D): Footing => ({ x: p.x, y: p.y, h: standingHeight(island, p) });

  /** The cell itself, or the nearest one around it that belongs to a region. */
  const nearestOpen = (regions: Int32Array, from: number): number => {
    if (regions[from]) return from;
    for (let ring = 1; ring < 80; ring++) {
      let best = -1;
      let bestDistance = Infinity;
      for (let r = -ring; r <= ring; r++) {
        for (let c = -ring; c <= ring; c++) {
          if (Math.max(Math.abs(r), Math.abs(c)) !== ring || !(regions[from + r * cols + c] > 0)) continue;
          if (r * r + c * c < bestDistance) [best, bestDistance] = [from + r * cols + c, r * r + c * c];
        }
      }
      if (best >= 0) return best;
    }
    return from;
  };

  const groundSeenAt = (drawn: Point2D): Point2D => {
    for (const { plan, points } of decks) {
      let best = points[0];
      let gap = Infinity;
      for (const p of points) {
        const d = Math.hypot(drawn.x - p.x, drawn.y - (p.y - p.h));
        if (d < gap) [best, gap] = [p, d];
      }
      if (gap <= plan.width / 2) return { x: drawn.x, y: drawn.y + best.h };
    }
    // The falling water stands for the place behind it
    if (drawn.x > falls.left && drawn.x < falls.right && drawn.y > falls.top + 60 && drawn.y < falls.bottom + 25) return places.hollow;
    return groundAtDrawn(island.grid, drawn.x, drawn.y, island.maxHeight);
  };

  const standAt = (drawn: Point2D): Footing => {
    const seen = groundSeenAt(drawn);
    const at = cellOf(island, seen);
    return footing(open.regions[at] ? seen : centre(nearestOpen(open.regions, at)));
  };

  const route = (from: Point2D, drawn: Point2D, { trollOpen, stopShort = 0 }: RouteOptions): Footing[] | null => {
    const walk = trollOpen ? open : guarded;
    const start = nearestOpen(walk.regions, cellOf(island, from));
    const home = walk.regions[start];
    if (!home) return null;
    const target = groundSeenAt(drawn);
    const wanted = cellOf(island, target);
    const beside = nearestOpen(open.regions, wanted);
    const besideIsNear = Math.hypot((beside % cols) - (wanted % cols), Math.floor(beside / cols) - Math.floor(wanted / cols)) < 6;
    const pastTroll = !trollOpen && besideIsNear && open.regions[beside] === open.regions[start] && walk.regions[beside] !== home;
    let cells: number[] | null;
    if (pastTroll) {
      cells = findGridPath(open.cost, cols, start, beside);
      const stop = cells?.findIndex((i) => gate.has(i)) ?? -1;
      if (cells && stop >= 0) cells = cells.slice(0, stop);
    } else {
      const goal = walk.regions[wanted] === home ? wanted : nearestLabelled(walk.regions, cols, wanted, home);
      cells = goal < 0 ? null : findGridPath(walk.cost, cols, start, goal);
    }
    if (!cells) return null;
    const raw = cells.map(centre);
    // Round off the grid's corners
    let path = raw.map((_, i) => {
      const part = raw.slice(Math.max(0, i - 2), i + 3);
      return { x: part.reduce((a, p) => a + p.x, 0) / part.length, y: part.reduce((a, p) => a + p.y, 0) / part.length };
    }).slice(1);
    if (stopShort > 0) {
      const near = path.findIndex((p) => Math.hypot(p.x - target.x, p.y - target.y) < stopShort);
      if (Math.hypot(from.x - target.x, from.y - target.y) < stopShort) path = [];
      else if (near >= 0) path = path.slice(0, near + 1);
    }
    return path.map(footing);
  };

  return { groundSeenAt, standAt, route };
}
