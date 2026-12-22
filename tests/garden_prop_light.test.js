import { describe, it, expect } from 'vitest';
import {
  GARDEN_BRAZIERS,
  GARDEN_SCREENS,
  HIDING_SPOTS,
  getNinjaGardenObstacleSegments
} from '../src/levels/ninja_garden/data.ts';
import { computeBrazierLightPolygons } from '../src/levels/ninja_garden/logic.ts';
import { LIGHT_BLOCKING_PROPS, drawnBrazier, lightOnProp } from '../src/levels/ninja_garden/propLight.ts';
import { isPointInPolygon } from '../src/logic/geometry.ts';
import { getVisibilityPolygon } from '../src/logic/visibility.ts';

const FALLOFF = [[0, 1], [1, 0.4]];
const segments = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
const allLit = computeBrazierLightPolygons(GARDEN_BRAZIERS.map(b => b.id), segments, GARDEN_SCREENS);

/** Light on a lone prop from a lantern `dx`, `dy` away. */
const litFrom = (prop, dx, dy, radius = 34) => {
  const { points, center } = prop.blocker;
  const own = points.map((a, i) => ({ a, b: points[(i + 1) % points.length] }));
  const at = { x: center.x + dx, y: center.y + dy };
  return lightOnProp(prop, { ...at, radius, polygon: getVisibilityPolygon(at, own, radius, 1) }, FALLOFF);
};

/** Is the point inside any of the path's areas? */
const onPath = (path, point) => path.split('Z').filter(Boolean).some(area =>
  isPointInPolygon(point, area.slice(1).split('L').map(p => {
    const [x, y] = p.split(' ').map(Number);
    return { x, y };
  })));

describe('light on garden props', () => {
  it('covers every prop that blocks light, within its blocking box', () => {
    expect(new Set(LIGHT_BLOCKING_PROPS.map(p => p.id))).toEqual(new Set(segments.map(s => s.rockId)));
    for (const prop of LIGHT_BLOCKING_PROPS) {
      const own = segments.filter(s => s.rockId === prop.id);
      for (const axis of ['x', 'y']) {
        const ends = own.flatMap(s => [s.a[axis], s.b[axis]]);
        const outline = prop.blocker.points.map(p => p[axis]);
        expect(Math.min(...outline)).toBeCloseTo(Math.min(...ends), 5);
        expect(Math.max(...outline)).toBeCloseTo(Math.max(...ends), 5);
      }
    }
  });

  it('lights the side the lantern is on', () => {
    for (const prop of LIGHT_BLOCKING_PROPS) {
      const fromLeft = litFrom(prop, -18, 0);
      const fromRight = litFrom(prop, 18, 0);
      expect(fromLeft.left).toBeGreaterThan(fromLeft.right);
      expect(fromRight.right).toBeGreaterThan(fromRight.left);
      const front = litFrom(prop, 0, 18);
      expect(front.left).toBeGreaterThan(litFrom(prop, 0, -18).left);
      expect(front.left).toBeCloseTo(front.right);
    }
  });

  it('leaves almost no darkness on a prop with lanterns all around it', () => {
    for (const prop of LIGHT_BLOCKING_PROPS) {
      const lights = [[-18, 0], [18, 0], [0, 18], [0, -18]].map(([dx, dy]) => litFrom(prop, dx, dy));
      for (const edge of ['left', 'right']) {
        expect(lights.reduce((dark, l) => dark * (1 - l[edge]), 1)).toBeLessThan(0.15);
      }
    }
  });

  it('keeps props dark that no lantern reaches', () => {
    expect(litFrom(LIGHT_BLOCKING_PROPS[0], 60, 0)).toBeNull();
    const lit = LIGHT_BLOCKING_PROPS.filter(p => lightOnProp(p, drawnBrazier(allLit[0]), FALLOFF));
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThan(LIGHT_BLOCKING_PROPS.length);
  });

  it('lights the ground under a prop it reaches, and still casts a shadow behind it', () => {
    let shadows = 0;
    for (const light of allLit.map(drawnBrazier)) {
      for (const prop of LIGHT_BLOCKING_PROPS) {
        const { center } = prop.blocker;
        const dist = Math.hypot(center.x - light.x, center.y - light.y);
        if ((lightOnProp(prop, light, [[0, 1], [1, 1]])?.left ?? 0) < 0.35 || dist > light.radius - 12) continue;
        expect(onPath(light.path, center), prop.id).toBe(true);
        const k = (dist + 10) / dist;
        const behind = { x: light.x + (center.x - light.x) * k, y: light.y + (center.y - light.y) * k };
        expect(onPath(light.path, behind), prop.id).toBe(false);
        shadows++;
      }
    }
    expect(shadows).toBeGreaterThan(3);
  });

  it('draws hiding spots as lit or dark the way the rules see them', () => {
    for (const spot of HIDING_SPOTS) {
      const at = { x: spot.x, y: spot.y * GARDEN_SCREENS };
      for (const rule of allLit) {
        expect(isPointInPolygon(at, drawnBrazier(rule).polygon), `${spot.id} from ${rule.id}`)
          .toBe(isPointInPolygon(at, rule.points));
      }
    }
  });
});
