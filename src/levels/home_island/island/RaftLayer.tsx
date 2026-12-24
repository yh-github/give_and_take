/** Draws the raft ride on the island and turns clicks into its actions. The rules are in `raftRideEngine.ts`. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Point2D } from '../../../types/index.ts';
import type { Island } from './buildIsland.ts';
import { campThings, onRiver, rideCourseOf, type CampThing } from './raftCourse.ts';
import {
  createRide, sampleAt, stepRide, tickRide, type RideAction, type RideEvent, type RideRejection, type RideState
} from './raftRideEngine.ts';
import { CAMPS, type CampId } from './plan.ts';

export const isCamp = (id: string | null): id is CampId => id !== null && id in CAMPS;

const EMOJI: Record<string, string> = { axe: '🪓', wood: '🪵', rope: '🪢', flower: '🌸', apple: '🍎' };
const TRADERS: Record<CampId, string> = { yard: '👳‍♂️', pool: '🧔', village: '👷', bend: '👩‍🌾', delta: '👴' };

const REFUSALS: Partial<Record<RideRejection, string>> = {
  bag_full: 'My bag is full.',
  needs_axe: 'I need an axe for that.',
  needs_trade_goods: 'Rope for a flower or an apple.',
  needs_wood: 'I need wood to build a raft.',
  needs_rope: 'I need rope to tie it together.',
  raft_full: 'That raft is tied as tight as it gets.'
};

function sayFor(event: RideEvent): string | null {
  switch (event.type) {
    case 'Built': return 'It floats! One more rope would take a blow for me.';
    case 'RopeTied': return 'Tighter. That will take a blow.';
    case 'Launched': return 'Point where I should go!';
    case 'CleanLanding': return 'Smooth!';
    case 'Shaken': return 'Ouch! Keep to the smooth water, away from the rocks.';
    case 'RopeSnapped': return 'A rope snapped! But she holds.';
    case 'Crashed': return 'My things! Quick, grab them!';
    case 'Ashore': return 'Wood and rope, and I can go on from here.';
    case 'Finished': return 'So that is how you leave this island.';
    default: return null;
  }
}

export interface RaftTarget { camp: CampId; thing: CampThing | 'launch'; at: Point2D }

export function useRaftRide(island: Island | null, say: (text: string) => void) {
  const course = useMemo(() => island && rideCourseOf(island), [island]);
  const things = useMemo(() => (island ? campThings(island) : []), [island]);
  const state = useRef<RideState>(createRide('yard'));
  const [shown, setShown] = useState<RideState>(state.current);

  const take = useCallback((next: RideState, events: readonly RideEvent[]) => {
    state.current = next;
    for (const event of events) {
      const text = sayFor(event);
      if (text) say(text);
    }
  }, [say]);

  const act = useCallback((action: RideAction) => {
    if (!course) return;
    const { state: next, events, rejected } = stepRide(state.current, action, course);
    if (rejected) {
      const text = REFUSALS[rejected];
      if (text) say(text);
      return;
    }
    take(next, events);
    if (action.type !== 'steer') setShown(next);
  }, [course, say, take]);

  /** Called on every frame. */
  const frame = useCallback((dt: number) => {
    if (!course || state.current.phase === 'ashore' || state.current.phase === 'done') return;
    const { state: next, events } = tickRide(state.current, dt * 1000, course);
    take(next, events);
    if (events.length > 0) setShown(next);
  }, [course, take]);

  const startAt = useCallback((camp: CampId) => {
    state.current = createRide(camp);
    setShown(state.current);
  }, []);

  const use = useCallback(({ camp, thing }: RaftTarget) => {
    if (thing === 'launch') act({ type: 'launch', camp });
    else if (thing === 'raft') act({ type: 'mend', camp });
    else if (thing === 'trader') act({ type: 'trade', camp });
    else act({ type: 'gather', camp, item: thing });
  }, [act]);

  useEffect(() => {
    const held = new Set<string>();
    const steer = () => act({
      type: 'steer', x: Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft')), y: Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'))
    });
    const onKey = (e: KeyboardEvent) => {
      if (!e.key.startsWith('Arrow') || state.current.phase !== 'riding') return;
      e.preventDefault();
      if (e.type === 'keydown') held.add(e.key);
      else held.delete(e.key);
      steer();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [act]);

  return { course, things, state, shown, act, frame, startAt, use };
}

export type Raft = ReturnType<typeof useRaftRide>;

/** Where the raft, or the swimming hero, is; and which way the river goes there, to look ahead. */
export function rideSpot(island: Island, { course, state }: Raft): { at: Point2D & { h: number }; ahead: Point2D } | null {
  const { phase, s, across } = state.current;
  if (!course || (phase !== 'riding' && phase !== 'crashed')) return null;
  const { nx, ny } = sampleAt(course, s);
  return { at: onRiver(island, s, across), ahead: phase === 'riding' ? { x: ny, y: -nx } : { x: 0, y: 0 } };
}

/** What floats away after a crash: where each thing is now, and how much of its time is left. */
export function floating(island: Island, { state }: Raft): { id: number; at: Point2D & { h: number }; left: number }[] {
  const { phase, s, spilled } = state.current;
  if (phase !== 'crashed') return [];
  return spilled.map(({ id, leftMs, totalMs }) => {
    const left = leftMs / totalMs;
    const across = [-0.5, 0.5, 0, -0.75, 0.75][id % 5];
    return { id, left, at: onRiver(island, s + 40 + (id % 3) * 45 + (1 - left) * 300, across) };
  });
}

interface FigureProps {
  raft: Raft;
  register: (id: string) => (el: HTMLElement | null) => void;
  className: string;
  picture: (name: 'raft' | 'logs') => string;
}

const bubble = 'absolute left-0 -translate-x-1/2 flex items-center gap-0.5 whitespace-nowrap px-2 py-1 rounded-xl bg-white/95 border-2 border-stone-800 text-stone-900 text-xl leading-none shadow-lg';
const Item: React.FC<{ id: string; size?: number }> = ({ id, size = 22 }) => <span role="img" aria-label={id} className="leading-none" style={{ fontSize: size }}>{EMOJI[id]}</span>;

/** The camps' things, and what floats in the water. The frame loop puts them in place. */
export const RaftFigures: React.FC<FigureProps> = ({ raft: { course, things, shown }, register, className, picture }) => (
  <>
    {things.map(({ camp, thing }) => {
      if (thing === 'raft' && (shown.raft.camp !== camp || shown.phase !== 'ashore')) return null;
      const { built, ties } = shown.raft;
      return (
        <div key={`${camp}-${thing}`} ref={register(`${camp}-${thing}`)} data-testid={`camp-${camp}-${thing}`} className={className} style={{ zIndex: 9 }}>
          {thing === 'raft' && <>
            <img src={picture(built ? 'raft' : 'logs')} alt={built ? 'raft' : 'broken raft'} draggable={false} className="absolute max-w-none w-[120px] h-[120px] -left-[60px] -top-[80px]" />
            <div className={bubble} style={{ bottom: 62 }}>
              {built ? <>{Array.from({ length: ties }, (_, i) => <Item key={i} id="rope" />)}<b className="text-sm">{ties < 2 ? '+' : '✓'}</b>{ties < 2 && <Item id="rope" />}</> : <><Item id="wood" /><b className="text-sm">+</b><Item id="rope" /></>}
            </div>
          </>}
          {thing === 'wood' && <img src={picture('logs')} alt="wood" draggable={false} className="absolute max-w-none w-[84px] h-[84px] -left-[42px] -top-[58px]" />}
          {thing === 'flower' && <div className="absolute -left-[22px] -top-[40px] text-[42px] leading-none drop-shadow-md">🌸</div>}
          {thing === 'trader' && <>
            <span className="absolute -left-[32px] -top-[66px] text-[52px] leading-none drop-shadow-md">{TRADERS[camp]}</span>
            <div className={bubble} style={{ bottom: 70 }}><Item id="flower" /><span className="text-sm">/</span><Item id="apple" /><b className="text-sm">→</b><Item id="rope" /></div>
          </>}
        </div>
      );
    })}
    {course?.goods.filter((good) => !shown.picked.includes(good.id)).map(({ id, item }) => (
      <div key={id} ref={register(id)} data-testid={id} className={className} style={{ zIndex: 12 }}>
        <div className="absolute -left-[26px] -top-[26px] w-[52px] h-[52px] rounded-full border-2 border-white/70 bg-sky-200/30 flex items-center justify-center"><Item id={item} size={32} /></div>
      </div>
    ))}
    {shown.spilled.map(({ id, item }) => (
      <div key={`spilled-${id}`} ref={register(`spilled-${id}`)} data-testid={`spilled-${item}`} className={className} style={{ zIndex: 25 }}>
        <div className="absolute -left-[32px] -top-[32px] w-16 h-16 rounded-full border-4 border-white/80 bg-sky-300/40 flex items-center justify-center animate-pulse"><Item id={item} size={36} /></div>
      </div>
    ))}
  </>
);

/** The ropes that hold the raft together, under the hero. */
export const RaftTies: React.FC<{ raft: Raft }> = ({ raft: { shown } }) => (shown.raft.ties > 0
  ? <div className="absolute left-[34px] -top-[22px] flex">{Array.from({ length: shown.raft.ties }, (_, i) => <Item key={i} id="rope" size={24} />)}</div>
  : null);

export const RaftBar: React.FC<{ raft: Raft; onLaunch: () => void; onStart: (camp: CampId) => void }> = ({ raft: { shown }, onLaunch, onStart }) => {
  const kinds = [...new Set(shown.bag)];
  return (
    <div data-hud className="absolute z-50 bottom-3 inset-x-0 flex flex-col items-center gap-2 pointer-events-none [&>*]:pointer-events-auto cursor-default">
      {shown.phase === 'done' && (
        <div className="px-4 py-3 rounded-2xl bg-amber-50 border-2 border-stone-800 text-stone-900 text-center shadow-xl">
          <div className="font-bold">Out to sea! {shown.crashes ? `Crashes: ${shown.crashes}` : 'And not one crash!'}</div>
          <div className="mt-2 flex gap-2 justify-center text-sm font-bold">
            {(['yard', 'pool'] as const).map((id) => <button key={id} type="button" className="px-3 py-1.5 rounded-lg bg-amber-600 text-white cursor-pointer" onClick={() => onStart(id)}>Again from: {CAMPS[id].name}</button>)}
          </div>
        </div>
      )}
      {shown.phase === 'ashore' && shown.raft.built && (
        <button type="button" data-testid="raft-launch" onClick={onLaunch} className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 border-b-4 border-amber-800 text-white text-lg font-bold shadow-lg cursor-pointer">Push off</button>
      )}
      <div data-testid="raft-bag" className="flex gap-1.5 p-1.5 rounded-2xl bg-stone-900/80 border border-stone-600">
        {Array.from({ length: 4 }, (_, i) => {
          const count = shown.bag.filter((item) => item === kinds[i]).length;
          return (
            <div key={i} className="relative w-12 h-12 rounded-xl bg-stone-700/80 flex items-center justify-center">
              {kinds[i] && <Item id={kinds[i]} size={30} />}
              {count > 1 && <span className="absolute right-0.5 bottom-0 text-xs font-bold text-white">×{count}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
};
