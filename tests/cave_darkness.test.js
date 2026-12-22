import { describe, it, expect } from 'vitest';
import {
  easeOut,
  glidePosition,
  glideTrail,
  lightOnBoulder,
  placeBoulder
} from '../src/levels/cave_shared/darkness.ts';
import { getCaveRockSilhouettes } from '../src/levels/cave_shared/components.tsx';
import { getProceduralObstacleSegments, getVisibilityPolygon } from '../src/logic/visibility.ts';

const geometry = {
  worldWidth: 100,
  worldHeight: 200,
  wallPolylines: [{ closed: true, points: [{ x: 40, y: 10 }, { x: 60, y: 10 }, { x: 60, y: 190 }, { x: 40, y: 190 }] }]
};
const segmentedRock = {
  id: 'rock_1', x: 50, y: 100, zone: 1, isGatekeeper: true, gateType: 'rock', requires: [], reqType: 'AND', reward: null,
  rockSegments: [0, 1, 2, 3].map(index => ({ index, reward: null })),
  collarBounds: { orientation: 'horizontal', xLeft: 40, xRight: 60, yTop: 97, yBottom: 103 }
};
const lightAt = (x, y, rocks = [segmentedRock], radius = 50) => ({
  x, y, radius, polygon: getVisibilityPolygon({ x, y }, getProceduralObstacleSegments(rocks, geometry), radius, 1)
});
const placedRocks = (rock = segmentedRock, defeated = []) =>
  getCaveRockSilhouettes(rock, defeated, geometry, null).map(b => placeBoulder(b, 1, 1));

describe('light on boulders', () => {
  it('lights every rock of a barrier from the side the torch is on, whichever side that is', () => {
    const boulders = placedRocks();
    expect(boulders).toHaveLength(4);
    for (const y of [85, 115]) {
      for (const boulder of boulders) {
        const fall = lightOnBoulder(boulder, lightAt(50, y));
        expect(fall?.strength).toBeGreaterThan(0.4);
        expect(fall.far).toBeGreaterThan(fall.near);
      }
    }
  });

  it('leaves rocks dark that the light cannot reach', () => {
    const [boulder] = placedRocks();
    expect(lightOnBoulder(boulder, lightAt(50, 30))).toBeNull();
    const nearer = {
      ...segmentedRock, id: 'rock_0', y: 90,
      collarBounds: { orientation: 'horizontal', xLeft: 40, xRight: 60, yTop: 87, yBottom: 93 }
    };
    expect(lightOnBoulder(boulder, lightAt(50, 80, [segmentedRock, nearer]))).toBeNull();
    expect(lightOnBoulder(boulder, { x: 50, y: 90, radius: 0, polygon: [] })).toBeNull();
  });

  it('dims with distance', () => {
    const [, boulder] = placedRocks();
    expect(lightOnBoulder(boulder, lightAt(50, 90)).strength)
      .toBeGreaterThan(lightOnBoulder(boulder, lightAt(50, 65)).strength);
  });

  it('draws outlines where the rocks are drawn, for both orientations', () => {
    const vertical = {
      ...segmentedRock, x: 50, y: 100,
      collarBounds: { orientation: 'vertical', xLeft: 47, xRight: 53, yTop: 90, yBottom: 110 }
    };
    for (const [rock, long, wide] of [[segmentedRock, 'x', 'y'], [vertical, 'y', 'x']]) {
      const points = placedRocks(rock).flatMap(b => b.points);
      const span = axis => [Math.min(...points.map(p => p[axis])), Math.max(...points.map(p => p[axis]))];
      const centre = { x: 50, y: 100 };
      expect(span(long)[0]).toBeCloseTo(centre[long] - 10, -0.5);
      expect(span(long)[1]).toBeCloseTo(centre[long] + 10, -0.5);
      expect(span(wide)[1] - span(wide)[0]).toBeLessThan(9);
    }
  });

  it('drops broken rocks and barriers that let light through', () => {
    expect(placedRocks(segmentedRock, ['rock_1#s1']).map(b => b.id).sort())
      .toEqual(['rock_1:seg_b_0', 'rock_1:seg_b_2', 'rock_1:seg_b_3']);
    const solid = { ...segmentedRock, rockSegments: undefined };
    expect(placedRocks(solid).length).toBeGreaterThan(0);
    expect(placedRocks(solid, ['rock_1'])).toEqual([]);
    expect(placedRocks({ ...solid, peekable: true })).toEqual([]);
  });
});

describe('gliding torch', () => {
  it('starts and ends with the hero and never runs backwards', () => {
    const glide = { from: { x: 10, y: 0 }, to: { x: 30, y: 40 }, startMs: 1000, durationMs: 500, ease: null };
    expect(glidePosition(glide, 1000)).toEqual({ x: 10, y: 0 });
    expect(glidePosition(glide, 1500)).toEqual({ x: 30, y: 40 });
    let last = 10;
    for (let t = 1000; t <= 1500; t += 25) {
      const { x } = glidePosition(glide, t);
      expect(x).toBeGreaterThanOrEqual(last);
      last = x;
    }
    const middle = glidePosition({ ...glide, ease: { startSlope: 1, endSlope: 1 } }, 1250);
    expect(middle.x).toBeCloseTo(20);
    expect(middle.y).toBeCloseTo(20);
    expect(glidePosition({ ...glide, durationMs: 0 }, 1000)).toEqual({ x: 30, y: 40 });
  });

  it('matches cubic-bezier(0, 0, 0.2, 1)', () => {
    // s = 0.5 on that curve: x = 0.2, y = 0.5 + ... = 0.5
    expect(easeOut(3 * 0.5 * 0.25 * 0.2 + 0.125)).toBeCloseTo(0.5, 4);
  });

  it('samples the way there but not the destination', () => {
    const trail = glideTrail({ x: 0, y: 0 }, { x: 30, y: 0 }, 1);
    expect(trail[0]).toEqual({ x: 0, y: 0 });
    expect(trail).toHaveLength(3);
    expect(glideTrail({ x: 5, y: 5 }, { x: 5, y: 5 }, 1)).toEqual([]);
  });
});
