import { describe, it, expect } from 'vitest';
import { buildIsland, cellOf, channelsUnder, walkMap } from '../src/levels/home_island/island/buildIsland.ts';
import { findGridPath, groundAtDrawn, heightAt, nearestLabelled } from '../src/logic/terrain.ts';
import { levelFor, tilesInView, tileSpan } from '../src/components/terrain/groundTiles.ts';
import { campThings, rideCourse } from '../src/levels/home_island/island/raftCourse.ts';
import { createRide, sampleAt, stepRide, tickRide } from '../src/levels/home_island/island/raftRideEngine.ts';
import { createIslandRoutes } from '../src/levels/home_island/island/routes.ts';
import { CAMP_POS, PUZZLE_UNIT, mapNodes } from '../src/levels/home_island/data.ts';
import { LANDINGS, landingOfEntity, mapNodes as riverNodes, shoreSpot } from '../src/levels/river_ride/data.ts';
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
    for (const id of ['lumberjacks', 'harbour', 'pastures', 'fey_woods', 'troll_bridge', 'cold_shelf', 'springs', 'cave']) {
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
    // Right behind the water, and no way out on the other side
    const { places: { hollow }, falls } = island;
    expect(hollow.x).toBeGreaterThan(falls.left + 60);
    expect(hollow.x).toBeLessThan(falls.right - 60);
    expect(open.regions[cellOf(island, hollow)]).toBe(regionAt(open, 'tent'));
  });

  it('makes the walk from the mine to the falls a real one', () => {
    const { cols, cell } = island.grid;
    const at = (id) => nearestLabelled(open.regions, cols, cellOf(island, island.places[id]), regionAt(open, 'tent'));
    expect(findGridPath(open.cost, cols, at('cave'), at('hollow')).length * cell).toBeGreaterThan(1500);
  });

  it('spans every channel with one arch, wide enough for the raft in the middle of the stream', () => {
    const { samples } = island.streams.find((s) => s.plan.id === 'main').course;
    for (const [id, arches] of [['village', 1], ['harbour', 3]]) {
      const deck = island.decks.find((d) => d.plan.id === id);
      const spans = channelsUnder(island, deck).map(([from, to]) => [deck.points[from].x, deck.points[to].x]);
      expect(spans.length, id).toBe(arches);
      const under = samples.reduce((a, b) => {
        const away = (p) => Math.min(...deck.points.map((q) => Math.hypot(q.x - p.x, q.y - q.h + 60 - p.y)));
        return away(b) < away(a) ? b : a;
      });
      expect(spans.some(([from, to]) => from < under.x - 65 && to > under.x + 65), id).toBe(true);
    }
  });

  it('has a pool under the falls that belongs to the river', () => {
    const [pond] = island.ponds;
    const n = island.network;
    const shoreAt = (x, y) => n.shore[Math.round((y - n.y) / n.cell) * n.cols + Math.round((x - n.x) / n.cell)];
    expect(shoreAt(pond.x, pond.y)).toBeGreaterThan(100);
    expect(shoreAt(pond.x + pond.rx * 1.3, pond.y)).toBeLessThan(0);
    const landing = island.streams[0].course.samples.find((p) => p.fallHeight > 300 && p.fallen > 0);
    expect(shoreAt(landing.x, landing.y + 20)).toBeGreaterThan(0);
  });

  it('sends the water down the falls and out of the pool, never up', () => {
    const n = island.network;
    const { samples } = island.streams.find((s) => s.plan.id === 'main').course;
    for (const p of samples) {
      if (p.halfWidth < 25) continue;
      const i = Math.round((p.y - n.y) / n.cell) * n.cols + Math.round((p.x - n.x) / n.cell);
      if (n.sea[i] > 0) continue;
      expect(n.flowX[i] * p.tx + n.flowY[i] * p.ty, `at ${p.x | 0}, ${p.y | 0}`).toBeGreaterThan(0);
    }
    const [pond] = island.ponds;
    for (let y = island.falls.bottom; y < pond.y + pond.ry; y += n.cell) {
      for (let x = pond.x - pond.rx; x < pond.x + pond.rx; x += n.cell) {
        const i = Math.round((y - n.y) / n.cell) * n.cols + Math.round((x - n.x) / n.cell);
        if (n.shore[i] <= 0) continue;
        expect(n.flowY[i], `up at ${x | 0}, ${y | 0}`).toBeGreaterThan(-0.12);
        expect(Math.hypot(n.flowX[i], n.flowY[i])).toBeLessThan(2.5);
      }
    }
  });

  it('lays every brook at the bottom of a gully', () => {
    let [higher, sides] = [0, 0];
    for (const { samples } of island.threads) {
      for (const p of samples.slice(8, -8)) {
        const g = groundAtDrawn(island.grid, p.x, p.y, island.maxHeight);
        const h = heightAt(island.grid, g.x, g.y);
        for (const side of [-75, 75]) {
          sides++;
          if (heightAt(island.grid, g.x + side, g.y) > h) higher++;
        }
      }
    }
    expect(sides).toBeGreaterThan(200);
    expect(higher / sides).toBeGreaterThan(0.75);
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

describe('the raft ride on the island', () => {
  const course = rideCourse();

  /** Rides from a camp; the pilot points at the smooth water ahead, or never steers. Ties take the blows. */
  const ride = (camp, steers) => {
    let state = stepRide({ ...createRide(camp, { built: true }) }, { type: 'launch', camp }, course).state;
    const events = [];
    let ms = 0;
    for (; state.phase === 'riding' && ms < 120000; ms += 16) {
      const next = course.ledges.find((l) => l.s + l.height > state.s);
      const off = steers && next && next.s - state.s < 700 ? (next.gap ?? 0) - state.across : 0;
      const { nx, ny } = sampleAt(course, state.s);
      const way = Math.abs(off) < 0.05 ? 0 : Math.sign(off);
      state = stepRide(state, { type: 'steer', x: nx * way, y: ny * way }, course).state;
      const r = tickRide(state, 16, course);
      state = r.state;
      events.push(...r.events.map((e) => ({ ...e, ms })));
    }
    return { state, events, ms };
  };

  it('has a harmless ledge first, then the falls, then a camp below every ledge', () => {
    expect(course.ledges.map((l) => [l.lesson, l.gap === null, l.camp])).toEqual([
      [true, false, 'yard'], [false, true, 'pool'], [false, false, 'village'], [false, false, 'bend'], [false, false, 'delta']
    ]);
    for (const [i, l] of course.ledges.entries()) if (i > 0) expect(course.launches[l.camp]).toBeGreaterThan(l.s + l.height);
  });

  it('puts everything at the camps where one can walk, on the tent side of the troll', () => {
    const home = regionAt(trollGuards, 'tent');
    for (const { camp, thing, at } of campThings(island)) expect(trollGuards.regions[cellOf(island, at)], `${camp} ${thing}`).toBe(home);
  });

  it('washes one ashore where everything of "Down the River" at that landing is within reach', () => {
    const routes = createIslandRoutes(island);
    const drawn = ({ x, y }) => ({ x: x * PUZZLE_UNIT, y: y * PUZZLE_UNIT });
    LANDINGS.forEach((name, i) => {
      const from = routes.standAt(drawn(shoreSpot(i)));
      expect(Math.hypot(from.x - drawn(shoreSpot(i)).x, from.y - from.h - drawn(shoreSpot(i)).y), name).toBeLessThan(40);
      for (const node of riverNodes.filter((n) => landingOfEntity(n.id) === i)) {
        const path = routes.route(from, drawn(node), { trollOpen: false, stopShort: 0 });
        const end = path?.at(-1);
        expect(end && Math.hypot(end.x - drawn(node).x, end.y - end.h - drawn(node).y), `${name} ${node.id}`).toBeLessThan(200);
      }
    });
  });

  it('can be steered cleanly from the pool to the sea, and crashes at each ledge if left alone', () => {
    const good = ride('pool', true);
    expect(good.state.phase, JSON.stringify(good.events)).toBe('done');
    expect(good.state.crashes).toBe(0);
    for (const [from, to] of [['yard', 'pool'], ['pool', 'village'], ['village', 'bend'], ['bend', 'delta']]) {
      expect(ride(from, false).state.raft.camp).toBe(to);
    }
    expect(ride('delta', false).state.phase).toBe('done');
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

describe('Walking on Home Island', () => {
  const routes = createIslandRoutes(island);
  const puzzleEntities = mapNodes;
  // A quarter of a phone's width: the fishing spot by the harbour lies below a bank
  const NEAR = 200;
  const drawn = ({ x, y }) => ({ x: x * PUZZLE_UNIT, y: y * PUZZLE_UNIT });
  const tent = routes.standAt(drawn(CAMP_POS));
  const gapTo = (path, to) => {
    const end = path[path.length - 1];
    return Math.hypot(end.x - to.x, end.y - end.h - to.y);
  };

  it('leads from the tent to everyone and everything, with the troll in the way of the rest', () => {
    for (const entity of puzzleEntities) {
      const to = drawn(entity);
      const guarded = routes.route(tent, to, { trollOpen: false, stopShort: 105 });
      const open = routes.route(tent, to, { trollOpen: true, stopShort: 105 });
      expect(gapTo(open, to), entity.id).toBeLessThan(NEAR);
      const beyond = entity.zone === 2;
      expect(gapTo(guarded, to) < NEAR, entity.id).toBe(!beyond);
    }
  });

  it('stops at the troll on the way to the mine', () => {
    const troll = drawn(puzzleEntities.find((e) => e.id === 'troll'));
    const miner = drawn(puzzleEntities.find((e) => e.id === 'miner'));
    expect(gapTo(routes.route(tent, miner, { trollOpen: false }), troll)).toBeLessThan(180);
  });

  it('knows the bridges and the place behind the falls from their pictures', () => {
    const { points } = island.decks.find((d) => d.plan.id === 'village');
    const middle = points[points.length >> 1];
    const stand = routes.standAt({ x: middle.x, y: middle.y - middle.h });
    expect(stand.h).toBeCloseTo(middle.h, 0);
    const { falls, places } = island;
    expect(routes.groundSeenAt({ x: (falls.left + falls.right) / 2, y: falls.bottom - 40 })).toEqual(places.hollow);
  });

  it('stays put when it is there already, and never leaves the ground', () => {
    const { x, y } = puzzleEntities.find((e) => e.id === 'forage_apple_0');
    const path = routes.route(tent, drawn({ x, y }), { trollOpen: false, stopShort: 70 });
    expect(routes.route(path[path.length - 1], drawn({ x, y }), { trollOpen: false, stopShort: 95 })).toEqual([]);
    expect(path.every((p) => p.h > 0)).toBe(true);
  });
});
