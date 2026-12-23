import { describe, expect, it } from 'vitest';
import { GARDEN_BRAZIERS, GARDEN_SCREENS, HIDING_SPOTS, getNinjaGardenObstacleSegments } from '../src/levels/ninja_garden/data.ts';
import { computeBrazierLightPolygons, scatterHiddenNinjas } from '../src/levels/ninja_garden/logic.ts';
import { buildHaloMaskImage, shadeStepEaseOut } from '../src/levels/ninja_garden/LightingLayers.tsx';

describe('Ninja Stone Garden scatter', () => {
  it('never puts two ninjas on the same spot, whichever lanterns are lit', () => {
    const segs = getNinjaGardenObstacleSegments(GARDEN_SCREENS);
    const rows = [];
    // The light of a lantern does not depend on the others, so it is computed once and not for every combination.
    const allPolys = computeBrazierLightPolygons(GARDEN_BRAZIERS.map(b => b.id), segs, GARDEN_SCREENS);
    const some = GARDEN_BRAZIERS.filter((_, i) => i % 2 === 0).map(b => b.id);
    expect(computeBrazierLightPolygons(some, segs, GARDEN_SCREENS)).toEqual(allPolys.filter(p => some.includes(p.id)));
    for (let mask = 0; mask < 2 ** GARDEN_BRAZIERS.length; mask++) {
      const lit = GARDEN_BRAZIERS.filter((_, i) => mask & (1 << i)).map(b => b.id);
      const polys = allPolys.filter(p => lit.includes(p.id));
      for (const terrace of [1, 2, 3]) {
        const spots = HIDING_SPOTS.filter(s => s.terrace === terrace);
        for (let shift = 0; shift < spots.length; shift++) {
          const ids = ['ninja_1', 'ninja_2', 'ninja_3'].slice(0, Math.min(3, spots.length));
          const slots = Object.fromEntries(ids.map((id, i) => [id, spots[(shift + i) % spots.length].id]));
          const { nextSlotMap } = scatterHiddenNinjas(ids, slots, polys, `${mask}_${terrace}_${shift}`);
          if (new Set(ids.map(id => nextSlotMap[id])).size !== ids.length) rows.push({ lit, slots, nextSlotMap });
        }
      }
    }
    expect(rows).toEqual([]);
  });

  it('keeps ninjas apart when every other spot on the terrace is excluded', () => {
    const [a, b, ...rest] = HIDING_SPOTS.filter(s => s.terrace === 1);
    const { nextSlotMap } = scatterHiddenNinjas(
      ['ninja_1', 'ninja_2'],
      { ninja_1: b.id, ninja_2: a.id },
      [],
      'crowded',
      [b.id, ...rest.map(s => s.id)]
    );
    expect(nextSlotMap.ninja_1).not.toBe(nextSlotMap.ninja_2);
  });
});

describe('Ninja Stone Garden darkness layers', () => {
  it('cuts the same darkness from the moving halo mask as the stacked SVG circles', () => {
    const close = { radius: 22, opacity: 1, stops: [[0, 1], [0.48, 0.88], [0.82, 0.45], [1, 0]] };
    const night = { radius: 44, opacity: 0.95, stops: [[0, 0.86], [0.55, 0.5], [1, 0]] };
    const mask = buildHaloMaskImage([close, night]);
    const alphas = [...mask.matchAll(/rgba\(0,0,0,([\d.]+)\) ([\d.]+)%/g)].map(m => [Number(m[2]) / 100, Number(m[1])]);
    expect(alphas[0]).toEqual([0, 0]);
    expect(alphas.at(-1)).toEqual([1, 1]);
    // 24.2 units out: past the close halo, at the night-vision gradient's 55% stop.
    const at55 = alphas.find(([t]) => Math.abs(t - 0.55) < 1e-6)[1];
    expect(at55).toBeCloseTo(1 - 0.5 * 0.95, 3);
    // 11 units out both circles apply, so what they leave multiplies.
    const at25 = alphas.find(([t]) => Math.abs(t - 0.25) < 1e-6)[1];
    const closeAlpha = 0.88 + (0.45 - 0.88) * ((0.5 - 0.48) / 0.34);
    const nightAlpha = (0.86 + (0.5 - 0.86) * (0.25 / 0.55)) * 0.95;
    expect(at25).toBeCloseTo((1 - closeAlpha) * (1 - nightAlpha), 3);
    expect(buildHaloMaskImage([{ ...night, radius: 0 }])).toBe('none');
  });

  it('fades the veil within one shade of a smooth ease-out', () => {
    const easeOut = (t) => {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i++) {
        const s = (lo + hi) / 2;
        if (3 * (1 - s) * s * s * 0.58 + s ** 3 < t) lo = s;
        else hi = s;
      }
      return 3 * (1 - lo) * lo * lo + lo ** 3;
    };
    for (const delta of [0.02, 0.08, 0.19]) {
      const parts = [...shadeStepEaseOut(delta).matchAll(/([\d.]+) ([\d.]+)% ([\d.]+)%/g)].map(m => m.slice(1).map(Number));
      expect(parts[0].slice(0, 2)).toEqual([0, 0]);
      expect([parts.at(-1)[0], parts.at(-1)[2]]).toEqual([1, 100]);
      for (const [value, from, to] of parts) {
        for (const t of [from, (from + to) / 2, to]) {
          expect(Math.abs(value - easeOut(t / 100)) * delta * 255).toBeLessThan(1);
        }
      }
    }
    expect(shadeStepEaseOut(0.6)).toBe('ease-out');
  });
});
