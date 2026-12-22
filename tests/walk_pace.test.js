import { describe, it, expect } from 'vitest';
import { planWalk, walkEaseCss, walkProgress } from '../src/logic/walkPace.ts';

const start = { x: 10, y: 10 };
const path = [{ x: 14, y: 10 }, { x: 14, y: 20 }, { x: 40, y: 20 }, { x: 40, y: 28 }, { x: 43, y: 28 }];
const lengths = [4, 10, 26, 8, 3];
const totalMs = steps => steps.reduce((sum, s) => sum + s.durationMs, 0);

describe('walk pace', () => {
  it('starts and ends at rest', () => {
    for (const waypoints of [path, path.slice(0, 1), path.slice(0, 2)]) {
      const steps = planWalk(start, waypoints, 1);
      expect(steps[0].startSlope).toBeCloseTo(0);
      expect(steps.at(-1).endSlope).toBeCloseTo(0);
    }
  });

  it('keeps its speed through corners', () => {
    const steps = planWalk(start, path, 1);
    for (let i = 1; i < steps.length; i++) {
      const before = (steps[i - 1].endSlope * lengths[i - 1]) / steps[i - 1].durationMs;
      const after = (steps[i].startSlope * lengths[i]) / steps[i].durationMs;
      expect(before).toBeGreaterThan(0);
      expect(after / before).toBeGreaterThan(0.95);
      expect(after / before).toBeLessThan(1.05);
    }
  });

  it('takes the same time however the path is cut into steps', () => {
    const whole = planWalk({ x: 0, y: 0 }, [{ x: 60, y: 0 }], 1);
    const cut = planWalk({ x: 0, y: 0 }, [5, 20, 33, 60].map(x => ({ x, y: 0 })), 1);
    expect(Math.abs(totalMs(whole) - totalMs(cut))).toBeLessThanOrEqual(4);
  });

  it('is never instantaneous and never endless', () => {
    expect(totalMs(planWalk(start, [{ x: 10.5, y: 10 }], 1))).toBeGreaterThanOrEqual(250);
    expect(totalMs(planWalk(start, [{ x: 10, y: 900 }], 1))).toBeLessThanOrEqual(2400);
    expect(planWalk(start, [start], 1)).toEqual([{ durationMs: 0, startSlope: 1, endSlope: 1 }]);
  });

  it('moves forward all the way and gives CSS a valid easing', () => {
    for (const step of planWalk(start, path, 2)) {
      let last = 0;
      for (let t = 0; t <= 1.0001; t += 0.05) {
        const p = walkProgress(step, t);
        expect(p).toBeGreaterThanOrEqual(last - 1e-9);
        expect(p).toBeLessThanOrEqual(1);
        last = p;
      }
      expect(walkEaseCss(step)).toMatch(/^cubic-bezier\(0\.3333, \d\.\d{4}, 0\.6667, \d\.\d{4}\)$/);
    }
  });
});
