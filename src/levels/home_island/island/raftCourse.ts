/** What the raft ride needs to know about the island: its river as numbers, and where the camps are. */
import { riverPointAt } from '../../../logic/riverCourse.ts';
import { groundAtDrawn } from '../../../logic/terrain.ts';
import type { Point2D } from '../../../types/index.ts';
import { courseOf, type Island } from './buildIsland.ts';
import { CAMPS, RIVER_ROCKS, STREAMS, LESSON_LAUNCH, SCALE_X, SCALE_Y, SKETCH_TOP, type CampId } from './plan.ts';
import type { RideCourse, RideLedge } from './raftRideEngine.ts';

export type CampThing = 'raft' | 'wood' | 'flower' | 'trader';

export const mainStream = (island: Island) => island.streams.find((s) => s.plan.id === 'main')!;

/** How well one has to steer: the smooth water's half width in half river widths, and the pace before a ledge. */
const PILOTS = {
  easy: { gapHalf: 0.26, aimPace: 0.72 },
  normal: { gapHalf: 0.18, aimPace: 0.8 },
  hard: { gapHalf: 0.15, aimPace: 1 }
};
export type Pilot = keyof typeof PILOTS;

const known = new Map<Pilot, RideCourse>();

/** The ride as numbers. The river never changes, and the land is not needed for it. */
export function rideCourse(pilot: Pilot = 'normal'): RideCourse {
  const course = known.get(pilot) ?? { ...(known.get('normal') ?? measureRide()), ...PILOTS[pilot] };
  known.set(pilot, course);
  return course;
}

function measureRide(): RideCourse {
  const plan = STREAMS.find((s) => s.id === 'main')!;
  const course = courseOf(plan);
  const drops = plan.points.filter((p) => p.drop);
  const lips = course.samples.filter((p) => p.onFall && p.fallen === 0);
  const camps = Object.entries(CAMPS) as [CampId, (typeof CAMPS)[CampId]][];
  const ledges = lips.flatMap((lip, i): RideLedge[] => {
    const { gap } = drops[i];
    if (gap === undefined) return [];
    const lesson = gap !== null && drops.slice(i).some((d) => d.gap === null);
    return [{ s: lip.s, height: lip.fallHeight, gap, lesson, camp: 'yard' }];
  });
  // The lesson comes first and washes nobody ashore; after it, one camp below each ledge
  const washed = camps.filter(([id]) => id !== 'yard');
  ledges.filter((l) => !l.lesson).forEach((ledge, i) => { ledge.camp = washed[i][0]; });
  const launches = Object.fromEntries(ledges.map((l) => [l.camp, l.s + l.height + 60]));
  launches.yard = ledges[0].s - LESSON_LAUNCH;
  const from = launches.pool;
  const goods = [
    [0.1, 0.3, 'flower'], [0.2, -0.35, 'wood'], [0.29, 0.35, 'apple'], [0.38, -0.3, 'flower'], [0.72, 0.3, 'wood'], [0.8, -0.3, 'apple'], [0.93, 0, 'flower']
  ] as const;
  return {
    ...PILOTS.normal,
    rocks: RIVER_ROCKS.map(({ at, across, r }) => ({ s: course.length * at, across, r })),
    samples: course.samples.map((p) => ({ s: p.s, nx: p.nx, ny: p.ny, half: p.halfWidth, bend: p.bend, onFall: p.onFall })),
    ledges,
    launches,
    goods: goods.map(([at, across, item], i) => ({ id: `good_${i}`, s: from + (course.length - from) * at, across, item })),
    end: course.length - 60
  };
}

/** Where the raft is on the ground plan, and how high. */
export function onRiver(island: Island, s: number, across: number): Point2D & { h: number } {
  const { course, levels } = mainStream(island);
  const p = riverPointAt(course, s, across);
  let i = 0;
  while (i < course.samples.length - 1 && course.samples[i].s < s) i++;
  return { x: p.x, y: p.y + levels[i], h: levels[i] };
}

/** Everything one can use at the camps. The plan gives them as seen. */
export function campThings(island: Island): { camp: CampId; thing: CampThing; at: Point2D }[] {
  const spot = ([x, y]: readonly [number, number]) =>
    groundAtDrawn(island.grid, x * SCALE_X, (y - SKETCH_TOP) * SCALE_Y, island.maxHeight);
  return (Object.keys(CAMPS) as CampId[]).flatMap((camp) =>
    (['raft', 'wood', 'flower', 'trader'] as const).map((thing) => ({ camp, thing, at: spot(CAMPS[camp][thing]) })));
}
