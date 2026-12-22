import { describe, it, expect } from 'vitest';
import { buildRiverCourse, riverPointAt } from '../src/logic/riverCourse.ts';

const straight = (widths, step = 200) => widths.map((width, i) => ({ x: i * step, y: 0, width }));
const at = (course, s) => course.samples.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a));

describe('river course', () => {
  it('passes through every point the map gives, at the width it gives', () => {
    const points = [
      { x: 0, y: 0, width: 40 }, { x: 200, y: 80, width: 90 }, { x: 320, y: 300, width: 60 }, { x: 600, y: 340, width: 120 }
    ];
    const { samples } = buildRiverCourse(points, { spacing: 2 });
    for (const p of points) {
      const near = samples.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a));
      expect(Math.hypot(near.x - p.x, near.y - p.y)).toBeLessThan(2);
      expect(Math.abs(near.halfWidth * 2 - p.width)).toBeLessThan(2);
    }
  });

  it('never strays outside the widths it was given', () => {
    const { samples } = buildRiverCourse(straight([100, 40, 40, 160, 50]));
    for (const p of samples) {
      expect(p.halfWidth).toBeGreaterThanOrEqual(20 - 1e-9);
      expect(p.halfWidth).toBeLessThanOrEqual(80 + 1e-9);
    }
  });

  it('runs faster where the river is narrow and in rapids', () => {
    // Fast water covers a stretch in less time, so drift grows less over the same distance
    const course = buildRiverCourse(straight([120, 120, 60, 60, 120, 120]));
    const driftOver = (c, a, b) => at(c, b).drift - at(c, a).drift;
    expect(driftOver(course, 440, 560)).toBeLessThan(driftOver(course, 40, 160) * 0.6);

    const calm = buildRiverCourse(straight([80, 80, 80]));
    const rough = buildRiverCourse(straight([80, 80, 80]), { rapids: [{ s: 200, reach: 60, strength: 1 }] });
    expect(driftOver(rough, 160, 240)).toBeLessThan(driftOver(calm, 160, 240) * 0.8);
    expect(at(rough, 200).rapid).toBeCloseTo(1, 1);
  });

  it('always flows downstream', () => {
    const { samples } = buildRiverCourse(straight([20, 200, 20, 200]));
    for (let i = 1; i < samples.length; i++) expect(samples[i].drift).toBeGreaterThan(samples[i - 1].drift);
  });

  it('knows which way it bends and which bank is which', () => {
    // East, then south: with y growing downward that is a turn to the right
    const course = buildRiverCourse([
      { x: 0, y: 0, width: 40 }, { x: 200, y: 0, width: 40 }, { x: 300, y: 100, width: 40 }, { x: 300, y: 300, width: 40 }
    ]);
    expect(at(course, course.length / 2).bend).toBeGreaterThan(0.1);
    expect(riverPointAt(course, 40, 1).y).toBeGreaterThan(riverPointAt(course, 40, -1).y);
  });

  describe('drops', () => {
    const points = [
      { x: 0, y: 0, width: 60 }, { x: 40, y: 200, width: 60, drop: 70 }, { x: 80, y: 480, width: 90, drop: 12 }, { x: 90, y: 700, width: 60 }
    ];
    const course = buildRiverCourse(points, { spacing: 6 });
    const { samples } = course;

    it('fall straight down the screen from the lip, by the height asked for', () => {
      const tops = samples.filter((p) => p.onFall && p.fallen === 0);
      const landings = samples.filter((p) => p.onFall && p.fallen > 0);
      expect(tops.map((p) => [p.x, p.y].map(Math.round))).toEqual([[40, 200], [80, 480]]);
      expect(landings.map((p) => [p.x, p.y].map(Math.round))).toEqual([[40, 270], [80, 492]]);
    });

    it('leave the rest of the river where the map drew it', () => {
      const end = samples[samples.length - 1];
      expect([end.x, end.y].map(Math.round)).toEqual([90, 700]);
      expect(end.s).toBeCloseTo(course.length);
      for (let i = 1; i < samples.length; i++) expect(samples[i].s).toBeGreaterThanOrEqual(samples[i - 1].s);
    });

    it('churn the water below them, a tall one more than a ledge', () => {
      const [fall, ledge] = samples.filter((p) => p.onFall && p.fallen > 0);
      expect(fall.plunge).toBeGreaterThan(ledge.plunge);
      expect(at(course, fall.s + 40).plunge).toBeLessThan(fall.plunge);
      expect(at(course, 20).plunge).toBe(0);
    });

    it('can be used to place props half way down', () => {
      const top = samples.find((p) => p.onFall);
      const mid = riverPointAt(course, top.s + 35);
      expect([mid.x, mid.y].map(Math.round)).toEqual([40, 235]);
    });
  });

  it('rejects a river that goes nowhere', () => {
    expect(() => buildRiverCourse([{ x: 0, y: 0, width: 10 }])).toThrow();
  });
});
