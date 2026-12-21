// Math behind the Ship Wreck rendering optimisations. What they render is covered by shipwreck_perf.full.test.jsx.
import { describe, it, expect } from 'vitest';
import {
  SHIPWRECK_V2_INTERIOR_CLIP_POLYGON,
  canLightReachShipwreckV2Hull
} from '../src/levels/shipwreck_v2/geometry.ts';
import { getSchoolFishPosition, sampleSchoolFishPath } from '../src/logic/underwater.ts';

const T0 = 1_700_000_000_000;
const FISH = {
  id: 'f1',
  type: 'blowfish',
  y: 285,
  startX: -8,
  endX: -8,
  turnaroundX: 60,
  startY: 285,
  endY: 285,
  isRight: true,
  speed: 12,
  spawnTime: T0
};

describe('Ship Wreck rendering math', () => {
  it('samples swim paths that match the game position at every moment', () => {
    for (const fish of [FISH, { ...FISH, isSpooked: true, spookedAt: T0, speed: 2, dodgeFromY: 270 }]) {
      const from = T0 + 300;
      const { durationMs, points } = sampleSchoolFishPath(fish, from);
      expect(durationMs).toBe(fish.speed * 1000 - 300);
      expect(points[0].offset).toBe(0);
      expect(points.at(-1).offset).toBe(1);
      let worst = 0;
      for (let i = 0; i <= 2000; i++) {
        const f = (i / 2000) * (points.length - 1);
        const a = points[Math.floor(f)];
        const b = points[Math.min(points.length - 1, Math.floor(f) + 1)];
        const k = f - Math.floor(f);
        const real = getSchoolFishPosition(fish, from + (durationMs * i) / 2000);
        worst = Math.max(worst, Math.hypot(a.x + (b.x - a.x) * k - real.x, a.y + (b.y - a.y) * k - real.y));
      }
      expect(worst).toBeLessThan(0.5);
    }
    expect(sampleSchoolFishPath(FISH, T0 + 60_000).points).toEqual([]);
    expect(sampleSchoolFishPath({ ...FISH, spawnTime: undefined }, T0).points).toEqual([]);
  });

  it('only drops lights that cannot touch the hull interior', () => {
    const xs = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON.map((p) => p.x);
    const ys = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON.map((p) => p.y);
    const left = SHIPWRECK_V2_INTERIOR_CLIP_POLYGON[xs.indexOf(Math.min(...xs))];
    const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    expect(canLightReachShipwreckV2Hull({ ...mid, radius: 1 })).toBe(true);
    expect(canLightReachShipwreckV2Hull({ x: left.x - 30, y: left.y, radius: 32 })).toBe(true);
    expect(canLightReachShipwreckV2Hull({ x: left.x - 40, y: left.y, radius: 32 })).toBe(false);
    expect(canLightReachShipwreckV2Hull({ x: left.x - 40, y: left.y, radius: 32 }, 10)).toBe(true);
  });
});
