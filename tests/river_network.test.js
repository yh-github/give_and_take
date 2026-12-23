import { describe, it, expect } from 'vitest';
import { buildRiverCourse } from '../src/logic/riverCourse.ts';
import { buildRiverNetwork } from '../src/logic/riverNetwork.ts';

const course = (points) => buildRiverCourse(points.map(([x, y, width]) => ({ x, y, width })));
const at = (net, x, y) => Math.round((y - net.y) / net.cell) * net.cols + Math.round((x - net.x) / net.cell);
/** Water passing the horizontal line at y between two columns. */
const passing = (net, y, x0, x1) => {
  let sum = 0;
  for (let x = x0; x <= x1; x += net.cell) if (net.shore[at(net, x, y)] > 0) sum += net.flowY[at(net, x, y)] * net.cell;
  return sum;
};

// Flows south into a sea that starts at y = 1500; parts around an island and closes again
const trunk = course([[0, 0, 120], [0, 400, 120], [-120, 700, 120], [0, 1050, 120], [0, 1700, 120]]);
const side = course([[10, 330, 60], [60, 430, 60], [130, 700, 60], [40, 980, 60], [5, 1080, 60]]);
const net = buildRiverNetwork([trunk, side], { sea: (_x, y) => y - 1500 });

describe('river network', () => {
  it('is one water: no bank between arms where they part and meet, and an island between them', () => {
    for (const y of [200, 380, 1060, 1300]) expect(net.shore[at(net, 0, y)], `y ${y}`).toBeGreaterThan(20);
    expect(net.shore[at(net, 0, 700)]).toBeLessThan(0);
    expect(net.shore[at(net, -120, 700)]).toBeGreaterThan(40);
    expect(net.shore[at(net, 130, 700)]).toBeGreaterThan(20);
  });

  it('loses no water around an island, and sends more down the wider side', () => {
    const above = passing(net, 250, -200, 200);
    const wide = passing(net, 700, -240, -20);
    const narrow = passing(net, 700, 20, 240);
    const below = passing(net, 1250, -200, 200);
    expect(above).toBeGreaterThan(90);
    expect(Math.abs((wide + narrow) / above - 1)).toBeLessThan(0.08);
    expect(Math.abs(below / above - 1)).toBeLessThan(0.03);
    expect(wide).toBeGreaterThan(narrow);
    expect(narrow).toBeGreaterThan(0);
  });

  it('runs along the arms, never backwards', () => {
    for (const { samples } of [trunk, side]) {
      for (const p of samples.filter((q) => q.y < 1500)) {
        const i = at(net, p.x, p.y);
        expect(net.flowX[i] * p.tx + net.flowY[i] * p.ty, `${p.x}, ${p.y}`).toBeGreaterThan(0);
      }
    }
  });
});
