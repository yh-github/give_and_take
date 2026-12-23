import { describe, it, expect } from 'vitest';
import { buildIsland, cellOf, walkMap } from '../src/levels/home_village/island/buildIsland.ts';
import { findGridPath, groundAtDrawn, heightAt, nearestLabelled } from '../src/logic/terrain.ts';
import { levelFor, tilesInView, tileSpan } from '../src/components/terrain/groundTiles.ts';
import { clampCamera, creatureScale, fitZoom, screenToWorld, zoomCameraAt } from '../src/logic/worldCamera.ts';

const island = buildIsland();
const open = walkMap(island);
const trollGuards = walkMap(island, ['troll']);

/** Region of the walkable ground at a place, looking a few steps around it. */
const regionAt = ({ regions }, id) => {
  const { cols } = island.grid;
  const from = cellOf(island, island.places[id]);
  for (let ring = 0; ring < 6; ring++) {
    for (let r = -ring; r <= ring; r++) for (let c = -ring; c <= ring; c++) if (regions[from + r * cols + c]) return regions[from + r * cols + c];
  }
  return 0;
};

describe('River Island', () => {
  it('lets the hero walk from the tent to every open part of the island', () => {
    const home = regionAt(open, 'tent');
    expect(home).toBeGreaterThan(0);
    for (const id of ['lumberjacks', 'harbour', 'pastures', 'fey_woods', 'troll_bridge', 'cold_shelf', 'cave']) {
      expect(regionAt(open, id), id).toBe(home);
    }
  });

  it('keeps the mine behind the Troll Bridge, by water and rock alone', () => {
    expect(regionAt(trollGuards, 'cave')).toBeGreaterThan(0);
    expect(regionAt(trollGuards, 'cave')).not.toBe(regionAt(trollGuards, 'tent'));
    expect(regionAt(trollGuards, 'cold_shelf')).toBe(regionAt(trollGuards, 'tent'));
  });

  it('has a path from the mine to the hollow behind the falls, and none past the troll', () => {
    expect(regionAt(open, 'hollow')).toBe(regionAt(open, 'tent'));
    expect(regionAt(trollGuards, 'hollow')).toBe(regionAt(trollGuards, 'cave'));
    expect(regionAt(trollGuards, 'hollow')).not.toBe(regionAt(trollGuards, 'tent'));
    const falls = island.streams[0].course.samples.find((p) => p.fallen > 300);
    const { hollow } = island.places;
    expect(hollow.x).toBeLessThan(falls.x);
    expect(falls.x - falls.halfWidth - hollow.x).toBeLessThan(120);
  });

  it('feeds every brook into a stream or another brook', () => {
    const waters = [...island.streams.map((s) => s.course), ...island.threads];
    for (const brook of island.threads) {
      const end = brook.samples[brook.samples.length - 1];
      const gap = Math.min(...waters.filter((w) => w !== brook).flatMap((w) => w.samples.map((p) => Math.hypot(p.x - end.x, p.y - end.y) - p.halfWidth)));
      expect(gap, `${end.x}, ${end.y}`).toBeLessThan(0);
    }
  });

  it('closes the western wilds and the far side of the mountain with growth', () => {
    expect(regionAt(open, 'west_wilds')).not.toBe(regionAt(open, 'tent'));
    expect(regionAt(open, 'north_shore')).not.toBe(regionAt(open, 'tent'));
    expect(island.blocked[cellOf(island, island.places.west_wilds)]).toBe('thicket');
  });

  it('has water that only runs down, from the raft yard over the falls to the sea', () => {
    for (const { plan, levels } of island.streams) {
      for (let i = 1; i < levels.length; i++) expect(levels[i], `${plan.id} ${i}`).toBeLessThanOrEqual(levels[i - 1] + 1e-3);
      expect(levels[levels.length - 1]).toBeGreaterThanOrEqual(0);
    }
    const main = island.streams.find((s) => s.plan.id === 'main');
    const shelf = island.places.cold_shelf;
    const beside = main.course.samples.findIndex((p, i) => Math.hypot(p.x - shelf.x, p.y + main.levels[i] - shelf.y) < 420);
    const falls = main.course.samples.findIndex((p) => p.fallHeight > 200);
    expect(beside).toBeGreaterThanOrEqual(0);
    expect(beside).toBeLessThan(falls);
  });

  it('grows no tree in water or on a road', () => {
    expect(island.trees.length).toBeGreaterThan(1500);
    for (const t of island.trees) {
      const i = cellOf(island, t);
      expect(island.water[i]).toBeGreaterThan(0);
      expect(island.road[i]).toBeGreaterThan(20);
      expect(island.coast[i]).toBeGreaterThan(0);
    }
  });

  it('finds the ground under a drawn point', () => {
    for (const p of Object.values(island.places)) {
      const seen = p.y - heightAt(island.grid, p.x, p.y);
      const q = groundAtDrawn(island.grid, p.x, seen, island.maxHeight);
      expect(Math.abs(q.y - heightAt(island.grid, q.x, q.y) - seen)).toBeLessThan(2);
    }
  });

  it('finds a way across the island that stays on walkable ground', () => {
    const at = (id) => nearestLabelled(open.regions, island.grid.cols, cellOf(island, island.places[id]), regionAt(open, 'tent'));
    const path = findGridPath(open.cost, island.grid.cols, at('tent'), at('cold_shelf'));
    expect(path.length).toBeGreaterThan(100);
    expect(path.every((i) => open.cost[i] > 0)).toBe(true);
  });
});

describe('world camera', () => {
  const bounds = { minX: 0, minY: -500, maxX: 5800, maxY: 7360 };
  const view = { width: 1600, height: 900 };

  it('zooms out to the whole world and no further', () => {
    const cam = clampCamera({ x: 100, y: 100, zoom: 0.001 }, view, bounds);
    expect(cam.zoom).toBe(fitZoom(view, bounds));
    expect(cam.x).toBe(2900);
  });

  it('keeps the point under the cursor still while zooming', () => {
    const cam = { x: 3000, y: 3000, zoom: 0.8 };
    const next = zoomCameraAt(cam, 1.3, 1200, 200, view, bounds);
    const [a, b] = [screenToWorld(cam, 1200, 200, view), screenToWorld(next, 1200, 200, view)];
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
  });

  it('needs about the same number of ground tiles at every zoom', () => {
    const land = { minX: 0, minY: 0, maxX: 5800, maxY: 7360 };
    for (let zoom = fitZoom(view, bounds); zoom <= 2; zoom *= 1.1) {
      const camera = clampCamera({ x: 2900, y: 3700, zoom }, view, bounds);
      const level = levelFor(1 / zoom, 4);
      const tiles = tilesInView(camera, view, land, level);
      expect(tiles.length).toBeGreaterThan(0);
      expect(tiles.length, `zoom ${zoom}`).toBeLessThanOrEqual(30);
      const span = tileSpan(level);
      const middle = tiles.some((t) => t.col * span <= camera.x && (t.col + 1) * span > camera.x && t.row * span <= camera.y && (t.row + 1) * span > camera.y);
      expect(middle).toBe(true);
    }
  });

  it('shrinks creatures less than the world when zooming out', () => {
    expect(creatureScale(1)).toBe(1);
    expect(creatureScale(1.5)).toBe(1.5);
    expect(creatureScale(0.2)).toBeGreaterThan(0.2 * 1.8);
    expect(creatureScale(0.2)).toBeLessThan(1);
  });
});
