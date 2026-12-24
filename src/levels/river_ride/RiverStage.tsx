/** Draws the raft ride on the island's map and turns fingers and arrow keys into its actions (`rules.ts` decides). */
import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { WorldStageProps } from '../../components/game/worldStage.ts';
import { SpriteIcon } from '../../components/sprites/SpriteIcon.tsx';
import { IslandStage, type RideOnMap } from '../home_island/island/IslandStage.tsx';
import { rideCourse } from '../home_island/island/raftCourse.ts';
import { items } from './data.ts';
import { rideOf } from './rules.ts';

/** Nearer to the raft than this, a finger means "straight on"; from the second distance on it steers fully. In pixels. */
const [DEAD, FULL] = [18, 80];

const Thing = ({ id, size }: { id: string; size: string }) => {
  const item = items.find((i) => i.id === id);
  return <SpriteIcon id={id} emoji={item?.emoji} className="leading-none" style={{ fontSize: size }} sizeClassName="w-[1em] h-[1em]" />;
};

/** Held arrow keys, or a finger, as a direction on the screen. */
function useSteering(isRiding: boolean, dispatch: WorldStageProps['dispatchAction']) {
  const send = useRef(dispatch);
  send.current = dispatch;
  const last = useRef('0,0');
  const steer = (x: number, y: number) => {
    const [a, b] = [Math.round(x * 5) / 5, Math.round(y * 5) / 5];
    if (last.current === `${a},${b}`) return;
    last.current = `${a},${b}`;
    send.current({ type: 'steer', x: a, y: b });
  };
  useEffect(() => {
    last.current = '0,0';
    if (!isRiding) return;
    const held = new Set<string>();
    const onKey = (e: KeyboardEvent) => {
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      if (e.type === 'keydown') held.add(e.key);
      else held.delete(e.key);
      const pull = (more: string, less: string) => Number(held.has(more)) - Number(held.has(less));
      steer(pull('ArrowRight', 'ArrowLeft'), pull('ArrowDown', 'ArrowUp'));
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [isRiding]);
  return steer;
}

export function RiverStage(props: WorldStageProps) {
  const { engineState, dispatchAction, isDemonstrating } = props;
  const ride = engineState && rideOf(engineState);
  const isRiding = ride?.phase === 'riding';
  const isCrashed = ride?.phase === 'crashed';
  const steer = useSteering(isRiding && !isDemonstrating, dispatchAction);
  const raftAt = useRef({ x: 0, y: 0 });
  const isHeld = useRef(false);

  const course = rideCourse();
  const picked = ride?.picked.join();
  const goods = useMemo(() => course.goods.filter(({ id }) => !picked?.split(',').includes(id)), [course, picked]);
  const onMap: RideOnMap | null = ride && {
    phase: ride.phase,
    s: ride.s,
    across: ride.across,
    raftAt,
    things: [
      ...goods.map(({ id, s, across }) => ({ key: id, s, across })),
      ...(isCrashed ? ride.spilled.map(({ id, leftMs, totalMs }) => ({
        key: `spilled-${id}`,
        s: ride.s + 40 + (id % 3) * 60 + (1 - leftMs / totalMs) * 260,
        across: [-0.45, 0.45, 0, -0.75, 0.75][id % 5]
      })) : [])
    ]
  };

  const point = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left - raftAt.current.x, e.clientY - box.top - raftAt.current.y];
    const away = Math.hypot(x, y);
    const pull = away < DEAD ? 0 : Math.min(1, away / FULL) / away;
    steer(x * pull, y * pull);
  };
  const letGo = () => {
    isHeld.current = false;
    if (isRiding) steer(0, 0);
  };

  return (
    <IslandStage
      {...props}
      ride={onMap}
      renderRide={ride ? (register) => (
        <>
          {goods.map(({ id, item }) => (
            <div key={id} ref={register(id)} data-testid={id} className="absolute left-0 top-0 z-[112] pointer-events-none">
              <div className="-translate-x-1/2 -translate-y-1/2 w-[13cqw] h-[13cqw] rounded-full border-2 border-white/70 bg-sky-200/30 flex items-center justify-center animate-bob"><Thing id={item} size="8cqw" /></div>
            </div>
          ))}
          <div
            data-testid="ride-pad"
            className="absolute inset-0 z-[120] touch-none"
            onPointerDown={(e) => { e.stopPropagation(); if (!isRiding || isDemonstrating) return; isHeld.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); point(e); }}
            onPointerMove={(e) => { e.stopPropagation(); if (isRiding && isHeld.current) point(e); }}
            onPointerUp={(e) => { e.stopPropagation(); letGo(); }}
            onPointerCancel={letGo}
            onClick={(e) => e.stopPropagation()}
          />
          {isCrashed && ride.spilled.map(({ id, item, leftMs, totalMs }) => (
            <div key={`spilled-${id}`} ref={register(`spilled-${id}`)} className="absolute left-0 top-0 z-[125]">
              <button
                type="button"
                data-testid={`spilled-${id}`}
                aria-label={item}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); if (!isDemonstrating) dispatchAction({ type: 'grab', id }); }}
                className="-translate-x-1/2 -translate-y-1/2 w-[19cqw] h-[19cqw] rounded-full border-4 border-white/85 bg-sky-300/45 flex items-center justify-center cursor-pointer shadow-lg"
                style={{ opacity: 0.35 + 0.65 * Math.min(1, (leftMs / totalMs) * 2), filter: ride.busyMs > 0 ? 'saturate(0.4)' : undefined }}
              >
                <Thing id={item} size="11cqw" />
              </button>
            </div>
          ))}
          {ride.phase !== 'done' && !isDemonstrating && (
            <button
              type="button"
              data-testid="ride-skip"
              aria-label="⏭"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); dispatchAction({ type: 'skipRide' }); }}
              className="absolute right-[3cqw] top-[24cqw] z-[126] w-[13cqw] h-[13cqw] rounded-full bg-stone-900/65 border-2 border-white/60 text-[6cqw] leading-none flex items-center justify-center cursor-pointer"
            >⏭️</button>
          )}
          {/* The ropes that will take a blow */}
          {isRiding && ride.raft.ties > 0 && (
            <div ref={register('ties')} className="absolute left-0 top-0 z-[113] pointer-events-none">
              <div data-testid="ride-ties" className="flex translate-x-[7cqw] -translate-y-[2cqw]">
                {Array.from({ length: ride.raft.ties }, (_, i) => <Thing key={i} id="rope" size="7cqw" />)}
              </div>
            </div>
          )}
        </>
      ) : undefined}
    />
  );
}
