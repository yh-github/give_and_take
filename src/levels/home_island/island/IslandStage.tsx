/**
 * The island under the game (`LevelDefinition.WorldStageComponent`): draws the land on a canvas, walks the hero along
 * its paths and keeps the camera, while the people, items and hero on top are the ones of every other level.
 */
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import type { WorldStageProps } from '../../../components/game/worldStage.ts';
import { clampCamera, creatureScale, zoomCameraAt, type ViewSize, type WorldCamera } from '../../../logic/worldCamera.ts';
import type { Point2D } from '../../../types/index.ts';
import { PUZZLE_UNIT } from '../data.ts';
import { createIslandRoutes, type Footing } from './routes.ts';
import { onRiver, rideCourse } from './raftCourse.ts';
import { sampleAt } from './raftRideEngine.ts';
import type { SceneSprite } from './islandSprites.tsx';
import {
  BOUNDS, createIslandCanvas, isBehindFalls, spritesInFront, useIsland, useIslandPictures, veil, type CanvasState
} from './islandView.tsx';

/** At playing distance a screen is 100 puzzle units wide, whatever its size. */
const playZoom = (view: ViewSize) => view.width / (100 * PUZZLE_UNIT);
/** How near one goes to somebody, in world units. */
const TALKING_DISTANCE = 105;
/** World units a second: a stroll nearby, a run across the island. */
const paceFor = (distance: number) => Math.min(1100, Math.max(520, distance / 6));
const DEMO_HASTE = 2.5;
const DRAG_PX = 8;
/** The raft: world units a second, and its size in world units. */
const RAFT_PACE = 620;
const RAFT_SIZE = 190;

/**
 * Creatures stand with their feet on their spot, and shrink less than the land when the camera pulls back. The tent
 * belongs to the land; its click area shrinks with it.
 */
const STAGE_CSS = `
.island-stage [data-testid^="entity-"] { scale: var(--creature); translate: -50% calc(-50% - 4.5cqw * var(--creature)); }
.island-stage [data-testid="hero-sprite"] { scale: var(--creature); translate: 0 calc(-4.5cqw * var(--creature)); }
.island-stage div:has(> .relative > [data-island-tent]) { translate: calc(-50% + 181px * var(--zoom)) calc(-50% - 120px * var(--zoom)); }
`;

/** A ride the game is playing: the stage shows it, and glides between what the game's clock says. */
export interface RideOnMap {
  phase: 'ashore' | 'riding' | 'crashed' | 'done';
  s: number;
  across: number;
  /** What floats on the river; drawn by `renderRide` under the same key. A thing called "ties" stays with the raft. */
  things: readonly { key: string; s: number; across: number }[];
  /** Told in every frame: where the raft is on the stage, in pixels. */
  raftAt: RefObject<Point2D>;
}
interface IslandStageProps extends WorldStageProps {
  ride?: RideOnMap | null;
  renderRide?: (register: (key: string) => (el: HTMLElement | null) => void) => ReactNode;
}
/** How quickly the picture catches up with the clock (per second), and how far ahead of the raft one looks (world units). */
const [CATCH_UP, LOOK_AHEAD] = [12, 170];

/** Where the pieces of a broken raft lie around the hero, along and across the river. */
const WRECK = [{ along: -70, across: -0.35 }, { along: -40, across: 0.4 }, { along: 70, across: 0.3 }] as const;

interface Ride {
  s: number;
  end: number;
  done: () => void;
}

interface Walk {
  path: Footing[];
  pace: number;
  done: (arrived: boolean) => void;
}

/** Everything the frame loop reads and writes without going through React. */
interface Live extends CanvasState {
  camera: WorldCamera;
  hero: Footing;
  walk: Walk | null;
  /** On the raft, down the river. */
  ride: Ride | null;
  follow: boolean;
  /** Where the game has the hero, as far as the stage knows. */
  settled: Point2D | null;
}

const drawnAt = (p: Footing): Point2D => ({ x: p.x, y: p.y - p.h });
const toWorld = (p: Point2D): Point2D => ({ x: p.x * PUZZLE_UNIT, y: p.y * PUZZLE_UNIT });
const toPuzzle = (p: Footing): Point2D => ({ x: p.x / PUZZLE_UNIT, y: (p.y - p.h) / PUZZLE_UNIT });
const samePlace = (a: Point2D, b: Point2D) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;

export function IslandStage({
  stageRef, innerMapRef, heroPos, isGateOpen, isBusy, isDemonstrating, worldWidth, worldHeight, children, ride = null, renderRide
}: IslandStageProps) {
  const rideRef = useRef(ride);
  rideRef.current = ride;
  const isRiding = Boolean(ride);
  const rideRefs = useRef(new Map<string, HTMLElement>());
  /** Where on the river everything is shown now. */
  const afloat = useRef(new Map<string, { s: number; across: number }>());
  const registerRide = useCallback((key: string) => (el: HTMLElement | null) => {
    if (el) rideRefs.current.set(key, el);
    else rideRefs.current.delete(key);
  }, []);
  const island = useIsland();
  const pictures = useIslandPictures(island);
  const routes = useMemo(() => island && createIslandRoutes(island), [island]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const raftRef = useRef<HTMLImageElement | null>(null);
  const coverRefs = useRef(new Map<string, HTMLElement>());
  const [cover, setCover] = useState<SceneSprite[]>([]);
  const [unsupported, setUnsupported] = useState(false);
  const [contextGeneration, setContextGeneration] = useState(0);
  const live = useRef<Live>({
    camera: { x: 0, y: 0, zoom: 1 }, view: { width: 1, height: 1 }, sharpness: 0,
    hero: { x: 0, y: 0, h: 0 }, walk: null, ride: null, follow: true, settled: null
  });
  /** The last way that was asked for, so that walking it does not search again. */
  const planned = useRef<{ end: Point2D; path: Footing[] } | null>(null);

  const endWalk = useCallback((arrived: boolean) => {
    const state = live.current;
    const { walk } = state;
    if (!walk) return;
    state.walk = null;
    state.settled = toPuzzle(state.hero);
    walk.done(arrived);
  }, []);

  const placeAt = useCallback((target: Point2D) => {
    if (!routes) return;
    endWalk(false);
    const state = live.current;
    state.ride?.done();
    state.ride = null;
    const isFirst = !state.settled;
    state.settled = { x: target.x, y: target.y };
    state.hero = routes.standAt(toWorld(target));
    state.follow = true;
    const { x, y } = drawnAt(state.hero);
    if (isFirst || Math.hypot(x - state.camera.x, y - state.camera.y) > 2500) state.camera = { ...state.camera, x, y };
  }, [routes, endWalk]);

  useImperativeHandle(stageRef, () => {
    const plan = (target: Point2D, isInteract: boolean) => {
      const { hero } = live.current;
      const path = routes?.route(hero, toWorld(target), { trollOpen: isGateOpen, stopShort: isInteract ? TALKING_DISTANCE : 0 });
      if (!path) return null;
      planned.current = { path, end: toPuzzle(path[path.length - 1] ?? hero) };
      return planned.current;
    };
    return {
      routeTo: (target, isInteract) => plan(target, isInteract)?.end ?? null,
      walkTo: (target) => new Promise<boolean>((resolve) => {
        endWalk(false);
        const state = live.current;
        const known = planned.current && samePlace(planned.current.end, target) ? planned.current : plan(target, false);
        planned.current = null;
        if (!known) return resolve(false);
        let length = 0;
        known.path.reduce((a: Footing, b) => { length += Math.hypot(b.x - a.x, b.y - a.y); return b; }, state.hero);
        state.follow = true;
        state.walk = { path: [...known.path], pace: paceFor(length) * (isDemonstrating ? DEMO_HASTE : 1), done: resolve };
        if (known.path.length === 0) endWalk(true);
      }),
      stop: () => endWalk(false),
      playEnding: (outcome) => new Promise<void>((resolve) => {
        if (outcome !== 'sea' || !island) return resolve();
        endWalk(false);
        const { launches } = rideCourse();
        // From the raft yard over the falls, and across the pool
        Object.assign(live.current, { follow: true, ride: { s: launches.yard, end: launches.pool + 160, done: resolve } });
      }),
      placeAt,
      position: () => toPuzzle(live.current.hero)
    };
  }, [island, routes, isGateOpen, isDemonstrating, endWalk, placeAt]);

  useEffect(() => () => {
    endWalk(false);
    live.current.ride?.done();
  }, [endWalk]);

  // The game moved the hero by itself: a new game, a loaded one, an undone step.
  useEffect(() => {
    const state = live.current;
    if (!routes || state.walk || state.ride || rideRef.current || isBusy || (state.settled && samePlace(state.settled, heroPos))) return;
    placeAt(heroPos);
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const state = live.current;
    state.view = { width: root.clientWidth || 1, height: root.clientHeight || 1 };
    state.camera = { ...state.camera, zoom: playZoom(state.view) };
  }, []);

  useEffect(() => {
    afloat.current.clear();
    if (!isRiding) return;
    endWalk(false);
    live.current.follow = true;
    // Afterwards the hero is put where the game has them
    return () => { live.current.settled = null; };
  }, [isRiding, endWalk]);

  const isCrashed = ride?.phase === 'crashed';
  useEffect(() => {
    if (!isCrashed) return;
    const jolt = [0, 14, -12, 9, -6, 3, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? -x / 2 : x / 2}px)` }));
    rootRef.current?.animate?.(jolt, { duration: 480, easing: 'ease-out' });
  }, [isCrashed]);

  // --- Frame loop ---
  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!island || !routes || !canvas || !root) return;
    const state = live.current;
    const screen = pictures && createIslandCanvas(root, canvas, state, island, pictures, () => setContextGeneration((n) => n + 1));
    setUnsupported(Boolean(screen && !screen.supported));
    let raf = 0;
    let last = 0;
    let shown = '';

    const moveHero = (dt: number) => {
      const { hero, walk, ride } = state;
      const played = rideRef.current;
      if (played) {
        const spots = afloat.current;
        for (const { key, s, across } of [{ key: 'raft', s: played.s, across: played.across }, ...played.things]) {
          const from = spots.get(key);
          const share = from ? 1 - Math.exp(-dt * CATCH_UP) : 1;
          spots.set(key, from ? { s: from.s + (s - from.s) * share, across: from.across + (across - from.across) * share } : { s, across });
        }
        const { s, across } = spots.get('raft')!;
        state.hero = onRiver(island, s, across);
        return;
      }
      if (ride) {
        ride.s = Math.min(ride.end, ride.s + RAFT_PACE * dt);
        state.hero = onRiver(island, ride.s, 0);
        // Afterwards the raft lies there, with the hero on it
        if (ride.s === ride.end) ride.done();
        return;
      }
      if (!walk) return;
      let left = walk.pace * dt;
      while (left > 0 && walk.path.length > 0) {
        const next = walk.path[0];
        const gap = Math.hypot(next.x - hero.x, next.y - hero.y);
        const share = gap <= left ? 1 : left / gap;
        for (const k of ['x', 'y', 'h'] as const) hero[k] += (next[k] - hero[k]) * share;
        if (share === 1) walk.path.shift();
        left -= gap;
      }
      if (walk.path.length === 0) endWalk(true);
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const frame = last ? now - last : 16;
      last = now;
      const dt = Math.min(0.05, frame / 1000);
      moveHero(dt);
      const { hero, view } = state;
      const at = drawnAt(hero);
      const played = rideRef.current;
      const goal = { ...at };
      if (played?.phase === 'riding') {
        const { nx, ny } = sampleAt(rideCourse(), played.s);
        goal.x += ny * LOOK_AHEAD;
        goal.y -= nx * LOOK_AHEAD;
      }
      const ease = state.follow ? 1 - Math.exp(-dt * 5) : 0;
      const { camera: before } = state;
      state.camera = clampCamera({
        ...before, x: before.x + (goal.x - before.x) * ease, y: before.y + (goal.y - before.y) * ease
      }, view, BOUNDS);
      const { camera } = state;
      screen?.draw(camera, now);

      const { zoom } = camera;
      const size = creatureScale(zoom) / creatureScale(playZoom(view));
      root.style.setProperty('--creature', size.toFixed(4));
      root.style.setProperty('--zoom', zoom.toFixed(4));
      const left = view.width / 2 - camera.x * zoom;
      const top = view.height / 2 - camera.y * zoom;
      const map = innerMapRef.current;
      if (map) {
        // The game's own map scrolls with CSS transitions; here every frame is placed.
        map.style.transitionProperty = 'none';
        map.style.width = `${(worldWidth * PUZZLE_UNIT * zoom).toFixed(1)}px`;
        map.style.height = `${(worldHeight * PUZZLE_UNIT * zoom).toFixed(1)}px`;
        map.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
      }
      const figure = map?.querySelector<HTMLElement>('[data-testid="hero-sprite"]') ?? null;
      if (figure) {
        figure.style.transitionProperty = 'none';
        figure.style.left = `${(at.x * zoom).toFixed(1)}px`;
        figure.style.top = `${(at.y * zoom).toFixed(1)}px`;
        veil(figure, isBehindFalls(island, hero) ? ((island.falls.left - hero.x) * zoom) / size + figure.offsetWidth / 2 : null);
      }

      const raft = raftRef.current;
      if (raft) {
        raft.style.visibility = state.ride || (played && played.phase !== 'crashed') ? 'visible' : 'hidden';
        const wide = RAFT_SIZE * zoom;
        raft.style.width = `${wide.toFixed(1)}px`;
        raft.style.transform = `translate3d(${(left + at.x * zoom - wide / 2).toFixed(1)}px, ${(top + at.y * zoom - wide * 0.72).toFixed(1)}px, 0)`;
      }

      if (played) {
        const place = (el: HTMLElement | undefined, p: Point2D) => {
          if (el) el.style.transform = `translate3d(${(left + p.x * zoom).toFixed(1)}px, ${(top + p.y * zoom).toFixed(1)}px, 0)`;
        };
        played.raftAt.current = { x: left + at.x * zoom, y: top + at.y * zoom };
        place(rideRefs.current.get('ties'), at);
        for (const { key } of played.things) {
          const spot = afloat.current.get(key);
          if (spot) place(rideRefs.current.get(key), drawnAt(onRiver(island, spot.s, spot.across)));
        }
        WRECK.forEach(({ along, across: off }, i) => {
          const spot = afloat.current.get('raft');
          if (spot) place(rideRefs.current.get(`wreck-${i}`), drawnAt(onRiver(island, spot.s + along, Math.max(-0.8, Math.min(0.8, spot.across + off)))));
        });
      }

      if (!pictures) return;
      const half = (view.width * 0.05 * size) / zoom;
      const front = state.ride || played ? [] : spritesInFront(pictures.sprites, hero, half, half * 2.4);
      const key = front.map((s) => `${s.left}|${s.top}`).join();
      if (key !== shown) {
        shown = key;
        setCover(front);
      }
      for (const s of front) {
        const el = coverRefs.current.get(`${s.left}|${s.top}`);
        if (el) el.style.transform = `translate3d(${(left + s.left * zoom).toFixed(1)}px, ${(top + s.top * zoom).toFixed(1)}px, 0) scale(${zoom.toFixed(4)})${s.flip ? ` translateX(${s.width}px) scaleX(-1)` : ''}`;
      }
      screen?.measure(now, frame);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      screen?.dispose();
    };
  }, [island, routes, pictures, contextGeneration, endWalk, innerMapRef, worldWidth, worldHeight]);

  // --- Looking around ---
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const state = live.current;
      const dy = Math.max(-200, Math.min(200, e.deltaY * (e.deltaMode === 1 ? 16 : 1)));
      const box = root.getBoundingClientRect();
      state.camera = zoomCameraAt(state.camera, Math.exp(-dy * 0.0018), e.clientX - box.left, e.clientY - box.top, state.view, BOUNDS);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, []);

  const pointers = useRef(new Map<number, Point2D>());
  const gesture = useRef({ moved: 0, pinch: 0 });
  const local = (e: ReactPointerEvent): Point2D => {
    const box = rootRef.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const onPointerDown = (e: ReactPointerEvent) => {
    if (pointers.current.size === 0) gesture.current.moved = 0;
    pointers.current.set(e.pointerId, local(e));
    gesture.current.pinch = 0;
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = local(e);
    const state = live.current;
    const { current: g } = gesture;
    pointers.current.set(e.pointerId, now);
    g.moved += Math.hypot(now.x - before.x, now.y - before.y);
    if (g.moved < DRAG_PX) return;
    // Only now: a captured pointer clicks the stage instead of what is under it
    if (rootRef.current && !rootRef.current.hasPointerCapture(e.pointerId)) rootRef.current.setPointerCapture(e.pointerId);
    const all = [...pointers.current.values()];
    const [dx, dy] = [(now.x - before.x) / all.length, (now.y - before.y) / all.length];
    state.follow = false;
    state.camera = clampCamera({
      ...state.camera, x: state.camera.x - dx / state.camera.zoom, y: state.camera.y - dy / state.camera.zoom
    }, state.view, BOUNDS);
    if (all.length !== 2) return;
    const [a, b] = all;
    const apart = Math.hypot(a.x - b.x, a.y - b.y);
    if (g.pinch) state.camera = zoomCameraAt(state.camera, apart / g.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2, state.view, BOUNDS);
    g.pinch = apart;
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    gesture.current.pinch = 0;
  };

  // A click on the way: the hero stops, and the click counts from there.
  const waiting = useRef<{ target: EventTarget; x: number; y: number } | null>(null);
  const onClickCapture = (e: MouseEvent) => {
    if (gesture.current.moved >= DRAG_PX) {
      gesture.current.moved = 0;
      e.stopPropagation();
      return;
    }
    if (!live.current.walk || isDemonstrating) return;
    e.stopPropagation();
    waiting.current = { target: e.target, x: e.clientX, y: e.clientY };
    endWalk(false);
  };
  useEffect(() => {
    const click = waiting.current;
    if (isBusy || !click) return;
    waiting.current = null;
    click.target.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, clientX: click.x, clientY: click.y }));
  }, [isBusy]);

  return (
    <div
      ref={rootRef}
      data-testid="island-stage"
      className="island-stage absolute inset-0 overflow-hidden bg-sky-900 select-none touch-none"
      style={{ containerType: 'inline-size' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={onClickCapture}
    >
      <style>{STAGE_CSS}</style>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      {pictures && <img ref={raftRef} src={pictures.atlas.url('raft')} alt="" draggable={false} className="absolute left-0 top-0 max-w-none pointer-events-none" style={{ visibility: 'hidden' }} />}
      {children}
      {isCrashed && pictures && WRECK.map((_, i) => (
        <div key={i} ref={registerRide(`wreck-${i}`)} data-testid="raft-wreck" className="absolute left-0 top-0 z-[111] pointer-events-none">
          <img src={pictures.atlas.url('logs')} alt="" draggable={false} className="max-w-none w-[17cqw] -translate-x-1/2 -translate-y-1/2 animate-bob" style={{ rotate: `${[-35, 20, 75][i]}deg` }} />
        </div>
      ))}
      {renderRide?.(registerRide)}
      {/* Scenery in front of the hero, drawn over once more, see-through */}
      {pictures && cover.map((s) => {
        const id = `${s.left}|${s.top}`;
        return (
          <img
            key={id}
            ref={(el) => { if (el) coverRefs.current.set(id, el); else coverRefs.current.delete(id); }}
            src={pictures.atlas.url(s.name)}
            alt=""
            draggable={false}
            className="absolute left-0 top-0 max-w-none origin-top-left pointer-events-none"
            style={{ width: s.width, height: s.height, opacity: 1 - Math.pow(0.5, 1 / cover.length) }}
          />
        );
      })}
      {(!pictures || unsupported) && (
        <div data-testid="island-loading" className="absolute inset-0 z-[130] flex items-center justify-center bg-sky-900 text-[22cqw] pointer-events-none">
          <span className={unsupported ? 'grayscale' : 'animate-bob'}>🏝️</span>
          {unsupported && <span className="absolute text-[12cqw]">🚫</span>}
        </div>
      )}
    </div>
  );
}
