/**
 * River Island as one large map to walk and zoom around in, at `?preview=island`. A tryout of the map, the camera
 * and the drawing, and of the raft ride: there is no puzzle yet and nothing is saved. `&start=pool` (or another camp)
 * begins there. See `docs/RIVER_ISLAND_WORLD_BIBLE.md`.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createTerrainRenderer, type TerrainRenderer } from '../../../components/terrain/terrainRenderer.ts';
import { findGridPath, groundAtDrawn, nearestLabelled } from '../../../logic/terrain.ts';
import {
  clampCamera, creatureScale, fitZoom, screenToWorld, zoomCameraAt, type ViewSize, type WorldBounds, type WorldCamera
} from '../../../logic/worldCamera.ts';
import type { Point2D } from '../../../types/index.ts';
import { buildIsland, cellOf, standingHeight, walkMap, type BlockReason, type Island } from './buildIsland.ts';
import { layOutSprites, paintAtlas, type Atlas, type SceneSprite } from './islandSprites.tsx';
import { HORIZON, PLACES, SCALE_X, SCALE_Y, SKETCH_BOTTOM, SKETCH_TOP, SKETCH_WIDTH, CAMPS, type CampId, type PlaceId } from './plan.ts';
import { onRiver } from './raftCourse.ts';
import { floating, isCamp, RaftBar, RaftFigures, RaftTies, rideSpot, useRaftRide, type RaftTarget } from './RaftLayer.tsx';

const BOUNDS: WorldBounds = {
  minX: 0, minY: -760, maxX: SKETCH_WIDTH * SCALE_X, maxY: (SKETCH_BOTTOM - SKETCH_TOP) * SCALE_Y
};
const SNOW_LINE = 215 * SCALE_Y;
const WALK_SPEED = 480;
/** Near enough to see faces, far enough to see a whole camp, also on a phone. */
const playZoom = () => (window.innerWidth < 700 ? 0.48 : 0.8);
const HERO_SIZE = 84;
/** Half the box the hero is drawn in. */
const BODY_HALF = 40;
/** Sharpness steps, in canvas pixels per screen pixel. Drops when frames take too long. */
const SHARPNESS = [2, 1.5, 1.25, 1, 0.75, 0.55];

const REASONS: Record<BlockReason | 'troll' | 'far' | 'hollow', string> = {
  sea: "I can't swim in that surf.",
  river: 'The current would carry me off.',
  steep: 'Too steep to climb.',
  thicket: 'Those brambles are wilder than I am.',
  hollow: 'There is a way in behind the water!',
  thing: 'Something is in the way.',
  troll: "There's a troll on the bridge. A big one.",
  far: "I can't get there from here."
};

const FOLK: readonly { id: string; img?: string; emoji?: string; place: PlaceId; dx: number; dy: number }[] = [
  { id: 'toolmaker', img: 'village_toolmaker.png', place: 'lumberjacks', dx: -120, dy: 10 },
  { id: 'woodcutter', emoji: '🧔', place: 'lumberjacks', dx: -190, dy: -300 },
  { id: 'fisherman', img: 'village_fisherman.png', place: 'harbour', dx: 90, dy: 20 },
  { id: 'baker', img: 'village_baker.png', place: 'harbour', dx: 55, dy: -165 },
  { id: 'farmer', img: 'village_farmer.png', place: 'pastures', dx: 60, dy: 10 },
  { id: 'fairy', emoji: '🧚‍♀️', place: 'fey_woods', dx: 0, dy: 0 },
  { id: 'prospector', emoji: '👷', place: 'cave', dx: -110, dy: 40 }
];

interface Hero extends Point2D {
  h: number;
  path: Point2D[];
  /** On the raft, or in the water after losing it. */
  afloat: boolean;
  /** What to do on arrival. */
  wants: RaftTarget | null;
}

/** Everything the frame loop reads and writes without going through React. */
interface Live {
  camera: WorldCamera;
  view: ViewSize;
  hero: Hero;
  follow: boolean;
  glide: WorldCamera | null;
  sharpness: number;
}

function useIslandScene() {
  const [scene, setScene] = useState<{ island: Island; atlas: Atlas; sprites: SceneSprite[]; buildMs: number } | null>(null);
  useEffect(() => {
    let gone = false;
    const start = performance.now();
    const island = buildIsland();
    const buildMs = performance.now() - start;
    void paintAtlas(island).then((atlas) => {
      if (!gone) setScene({ island, atlas, sprites: layOutSprites(island, atlas), buildMs });
    });
    return () => { gone = true; };
  }, []);
  return scene;
}

/** Bridges the raft is about to pass under, or is under now. */
function bridgesOver(sprites: readonly SceneSprite[], raft: Point2D & { h: number }): SceneSprite[] {
  const at = raft.y - raft.h;
  return sprites.filter((s) => (s.name === 'troll_bridge' || s.name.startsWith('deck_'))
    && raft.x > s.left - 60 && raft.x < s.left + s.width + 60 && at > s.top - 60 && at < s.top + s.height * 0.6);
}

/** Pictures in front of a standing figure. They are drawn again over it, see-through, so it is never lost in the woods. */
function spritesInFront(sprites: readonly SceneSprite[], p: Point2D & { h: number }, half: number, tall: number): SceneSprite[] {
  const feet = p.y - p.h;
  return sprites.filter((s) =>
    s.ground > p.y && s.top < feet && s.top + s.height > feet - tall
    && s.left + s.width * 0.8 > p.x - half && s.left + s.width * 0.2 < p.x + half);
}

export const IslandPreview: React.FC = () => {
  const scene = useIslandScene();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const figureRefs = useRef(new Map<string, HTMLElement>());
  const statsRef = useRef<HTMLSpanElement | null>(null);
  const live = useRef<Live>({
    camera: { x: 0, y: 0, zoom: 0.8 }, view: { width: 1, height: 1 }, hero: { x: 0, y: 0, h: 0, path: [], afloat: false, wants: null },
    follow: true, glide: null, sharpness: 0
  });
  const pointers = useRef(new Map<number, Point2D>());
  const gesture = useRef({ moved: 0, pinch: 0 });
  const [trollOpen, setTrollOpen] = useState(false);
  const [labels, setLabels] = useState(true);
  const [tools, setTools] = useState(() => window.innerWidth > 700);
  const [says, setSays] = useState<string | null>(null);
  const raft = useRaftRide(scene?.island ?? null, setSays);
  const rafting = raft.shown.phase === 'riding' || raft.shown.phase === 'crashed';
  const [cover, setCover] = useState<SceneSprite[]>([]);
  const [unsupported, setUnsupported] = useState(false);
  const [contextGeneration, setContextGeneration] = useState(0);

  const walk = useMemo(() => scene && walkMap(scene.island, trollOpen ? [] : ['troll']), [scene, trollOpen]);
  const folk = useMemo(() => scene && FOLK.map((f) => {
    const at = scene.island.places[f.place];
    const p = { x: at.x + f.dx, y: at.y + f.dy };
    return { ...f, ...p, h: standingHeight(scene.island, p) };
  }), [scene]);

  useEffect(() => {
    if (!scene) return;
    const start = new URLSearchParams(window.location.search).get('start');
    const tent = isCamp(start) ? standAt(scene.island, start) : scene.island.places.tent;
    if (isCamp(start)) raft.startAt(start);
    live.current.hero = { x: tent.x, y: tent.y, h: standingHeight(scene.island, tent), path: [], afloat: false, wants: null };
    live.current.camera = { x: tent.x, y: tent.y - live.current.hero.h, zoom: playZoom() };
  }, [scene, raft.startAt]);

  // --- Frame loop ---
  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!scene || !folk || !canvas || !root) return;
    const { island, atlas, sprites } = scene;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, powerPreference: 'high-performance' });
    const renderer: TerrainRenderer | null = gl && createTerrainRenderer(gl, {
      ...island, sprites, atlas: atlas.canvas, horizon: (HORIZON - SKETCH_TOP) * SCALE_Y, snowLine: SNOW_LINE
    });
    if (!renderer) {
      if (!gl?.isContextLost()) setUnsupported(true);
    }
    const onLost = (e: Event) => e.preventDefault();
    const onRestored = () => setContextGeneration((n) => n + 1);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    const state = live.current;
    const resize = () => {
      state.view = { width: root.clientWidth, height: root.clientHeight };
      const best = window.devicePixelRatio || 1;
      const steps = [Math.min(2, best), ...SHARPNESS.filter((s) => s < best)];
      state.sharpness = Math.min(state.sharpness, steps.length - 1);
      const scale = steps[state.sharpness];
      canvas.width = Math.round(state.view.width * scale);
      canvas.height = Math.round(state.view.height * scale);
      canvas.dataset.sharpness = String(scale);
      return steps.length;
    };
    let steps = resize();
    const observer = new ResizeObserver(() => { steps = resize(); });
    observer.observe(root);

    const things = raft.things.map((t) => ({ ...t, at: { ...t.at, h: standingHeight(island, t.at) } }));
    const goods = (raft.course?.goods ?? []).map((g) => ({ id: g.id, at: onRiver(island, g.s, g.across) }));
    const lead = { x: 0, y: 0 };
    let raf = 0;
    let last = 0;
    let shown = '';
    const recent: number[] = [];
    let sinceStats = 0;
    // Loading the island is slow in itself and says nothing about the device
    const settled = performance.now() + 1500;
    let fastSince = settled;
    let mayRetry = true;

    const place = (el: HTMLElement | null | undefined, p: Point2D & { h: number }, size: number) => {
      if (!el) return;
      const { camera, view } = state;
      const x = (p.x - camera.x) * camera.zoom + view.width / 2;
      const y = (p.y - p.h - camera.y) * camera.zoom + view.height / 2;
      const away = x < -150 || y < -150 || x > view.width + 150 || y > view.height + 250;
      el.style.visibility = away ? 'hidden' : 'visible';
      if (!away) el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${size.toFixed(3)})`;
    };

    const moveHero = (dt: number) => {
      const { hero } = state;
      raft.frame(dt);
      const spot = rideSpot(island, raft);
      const reach = 260 / state.camera.zoom;
      for (const k of ['x', 'y'] as const) lead[k] += ((spot ? spot.ahead[k] * reach : 0) - lead[k]) * Math.min(1, dt * 1.5);
      if (spot) {
        Object.assign(hero, spot.at, { afloat: true });
        if (raft.state.current.phase === 'riding') steerAt(holding.current);
        return;
      }
      if (hero.afloat) {
        // Out of the water: on the bank by the wreck, or at the end of the ride
        const { phase, raft: { camp } } = raft.state.current;
        const bank = phase === 'done' ? island.places.harbour : standAt(island, camp as CampId);
        Object.assign(hero, { x: bank.x, y: bank.y, h: standingHeight(island, bank), path: [], afloat: false, wants: null });
        return;
      }
      let left = WALK_SPEED * dt;
      while (left > 0 && hero.path.length > 0) {
        const next = hero.path[0];
        const gap = Math.hypot(next.x - hero.x, next.y - hero.y);
        if (gap <= left) {
          Object.assign(hero, next);
          hero.path.shift();
          if (!hero.path.length && hero.wants) {
            raft.use(hero.wants);
            hero.wants = null;
          }
          const { hollow } = island.places;
          if (!hero.path.length && Math.hypot(hero.x - hollow.x, hero.y - hollow.y) < 110) setSays(REASONS.hollow);
        } else {
          hero.x += ((next.x - hero.x) / gap) * left;
          hero.y += ((next.y - hero.y) / gap) * left;
        }
        left -= gap;
      }
      hero.h += (standingHeight(island, hero) - hero.h) * Math.min(1, dt * 14);
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const frame = last ? now - last : 16;
      last = now;
      const dt = Math.min(0.05, frame / 1000);
      const began = performance.now();
      moveHero(dt);
      const { hero } = state;
      const ease = 1 - Math.exp(-dt * 5);
      if (state.glide) {
        const to = clampCamera(state.glide, state.view, BOUNDS);
        const { camera } = state;
        const zoom = camera.zoom * Math.pow(to.zoom / camera.zoom, ease);
        state.camera = clampCamera({ x: camera.x + (to.x - camera.x) * ease, y: camera.y + (to.y - camera.y) * ease, zoom }, state.view, BOUNDS);
        if (Math.abs(to.zoom / zoom - 1) < 0.004 && Math.hypot(to.x - camera.x, to.y - camera.y) * zoom < 2) state.glide = null;
      } else if (state.follow) {
        const { camera } = state;
        state.camera = clampCamera({
          x: camera.x + (hero.x + lead.x - camera.x) * ease, y: camera.y + (hero.y - hero.h + lead.y - camera.y) * ease, zoom: camera.zoom
        }, state.view, BOUNDS);
      } else {
        state.camera = clampCamera(state.camera, state.view, BOUNDS);
      }
      renderer?.draw(state.camera, state.view, (now / 1000) % 3600);

      const { zoom } = state.camera;
      const size = creatureScale(zoom);
      root.style.setProperty('--zoom', zoom.toFixed(4));
      root.style.setProperty('--label', String(Math.max(0, Math.min(1, (0.62 - zoom) * 6))));
      place(heroRef.current, hero, size);
      const { falls } = island;
      const behind = !hero.afloat && hero.x > falls.left - 60 && hero.x < falls.right + 60 && Math.abs(hero.y - hero.h - falls.bottom) < 70;
      veil(bodyRef.current, behind ? ((falls.left - hero.x) * zoom) / size + BODY_HALF : null);
      for (const f of folk) place(figureRefs.current.get(f.id), f, size);
      for (const t of things) place(figureRefs.current.get(`${t.camp}-${t.thing}`), t.at, size);
      for (const g of goods) place(figureRefs.current.get(g.id), g.at, size);
      for (const { id, at, left } of floating(island, raft)) {
        const el = figureRefs.current.get(`spilled-${id}`);
        place(el, at, Math.max(0.8, size));
        if (el) el.style.opacity = String(Math.min(1, left * 3));
      }
      for (const [id, p] of Object.entries(island.places)) place(figureRefs.current.get(`label-${id}`), { ...p, h: standingHeight(island, p) }, 1);

      const half = (HERO_SIZE * 0.3 * size) / zoom;
      const front = hero.afloat ? bridgesOver(sprites, hero) : spritesInFront(sprites, hero, half, half * 3);
      const key = front.map((s) => `${s.left}|${s.top}`).join();
      if (key !== shown) {
        shown = key;
        setCover(front);
      }
      front.forEach((s) => place(figureRefs.current.get(`cover-${s.left}|${s.top}`), { x: s.left, y: s.top, h: 0 }, zoom));

      recent.push(frame);
      if (recent.length > 90) recent.shift();
      sinceStats += frame;
      if (sinceStats > 500 && recent.length > 30) {
        sinceStats = 0;
        const sorted = [...recent].sort((a, b) => a - b);
        const typical = sorted[Math.floor(sorted.length / 2)];
        if (statsRef.current) {
          statsRef.current.textContent = `${Math.round(1000 / typical)} fps · script ${(performance.now() - began).toFixed(1)} ms · sharpness ${canvas.dataset.sharpness} · zoom ${Math.round(zoom * 100)}%`;
        }
        // Too slow for this device: draw fewer pixels rather than fewer frames
        if (now > settled && typical > 24 && state.sharpness < steps - 1 && recent.length >= 90) {
          state.sharpness++;
          recent.length = 0;
          fastSince = now;
          resize();
        } else if (typical > 18) fastSince = now;
        else if (mayRetry && state.sharpness > 0 && now - fastSince > 6000) {
          // Perhaps it was only a busy moment; try once
          mayRetry = false;
          state.sharpness--;
          recent.length = 0;
          resize();
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      renderer?.dispose();
    };
  }, [scene, folk, contextGeneration, raft.course, raft.things, raft.frame, raft.use]);

  // --- Controls ---
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const state = live.current;
      const dy = Math.max(-200, Math.min(200, e.deltaY * (e.deltaMode === 1 ? 16 : 1)));
      const box = root.getBoundingClientRect();
      state.glide = null;
      state.camera = zoomCameraAt(state.camera, Math.exp(-dy * 0.0018), e.clientX - box.left, e.clientY - box.top, state.view, BOUNDS);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    if (!says) return;
    const timer = setTimeout(() => setSays(null), 2600);
    return () => clearTimeout(timer);
  }, [says]);

  /** The raft goes towards the finger. */
  const holding = useRef<Point2D | null>(null);
  const steerAt = (p: Point2D | null) => {
    const { camera, view, hero } = live.current;
    const dx = p ? p.x - ((hero.x - camera.x) * camera.zoom + view.width / 2) : 0;
    const dy = p ? p.y - ((hero.y - hero.h - camera.y) * camera.zoom + view.height / 2) : 0;
    const far = Math.hypot(dx, dy);
    if (p) raft.act({ type: 'steer', x: far < 20 ? 0 : dx / far, y: far < 20 ? 0 : dy / far });
  };

  /** Something of the raft ride under the click, drawn at `at`. */
  const hit = (sx: number, sy: number, at: Point2D & { h: number }, up: number) => {
    const { camera, view } = live.current;
    const x = (at.x - camera.x) * camera.zoom + view.width / 2;
    const y = (at.y - at.h - camera.y) * camera.zoom + view.height / 2;
    return Math.hypot(sx - x, sy - (y - up * creatureScale(camera.zoom))) < 46;
  };
  const walkToThing = (target: RaftTarget) => {
    const seen = { x: target.at.x, y: target.at.y - standingHeight(scene!.island, target.at) };
    const { camera, view, hero } = live.current;
    walkTo((seen.x - camera.x) * camera.zoom + view.width / 2, (seen.y - camera.y) * camera.zoom + view.height / 2, target);
    if (!hero.path.length && hero.wants) {
      hero.wants = null;
      raft.use(target);
    }
  };
  const click = (sx: number, sy: number) => {
    if (!scene) return;
    if (raft.state.current.phase === 'crashed') {
      const thing = floating(scene.island, raft).find((f) => hit(sx, sy, f.at, 0));
      if (thing) raft.act({ type: 'grab', id: thing.id });
      return;
    }
    const { camp } = raft.state.current.raft;
    const target = raft.things.find((t) => (t.thing !== 'raft' || t.camp === camp) && hit(sx, sy, { ...t.at, h: standingHeight(scene.island, t.at) }, 26));
    if (target) walkToThing(target);
    else walkTo(sx, sy);
  };

  const walkTo = (sx: number, sy: number, wants: RaftTarget | null = null) => {
    if (!scene || !walk) return;
    const { island } = scene;
    const { hero, camera, view } = live.current;
    if (hero.afloat) return;
    const { cols } = island.grid;
    const seen = screenToWorld(camera, sx, sy, view);
    const { falls, places } = island;
    // A click on the falling water means the place behind it
    const intoFalls = seen.x > falls.left && seen.x < falls.right && seen.y > falls.top + 60 && seen.y < falls.bottom + 25;
    const target = intoFalls ? places.hollow : groundAtDrawn(island.grid, seen.x, seen.y, island.maxHeight);
    const from = cellOf(island, hero);
    const start = walk.regions[from] ? from : nearestOpen(walk.regions, cols, from);
    const wanted = cellOf(island, target);
    const home = walk.regions[start];
    const reachable = walk.regions[wanted] === home;
    const goal = reachable ? wanted : nearestLabelled(walk.regions, cols, wanted, home);
    const cells = goal < 0 ? null : findGridPath(walk.cost, cols, start, goal);
    if (!cells) return;
    const { cell } = island.grid;
    const raw = cells.map((i) => ({ x: (i % cols) * cell, y: Math.floor(i / cols) * cell }));
    // Round off the grid's corners
    const path = raw.map((_, i) => {
      const part = raw.slice(Math.max(0, i - 2), i + 3);
      return { x: part.reduce((a, p) => a + p.x, 0) / part.length, y: part.reduce((a, p) => a + p.y, 0) / part.length };
    });
    hero.path = path.slice(1);
    hero.wants = wants;
    live.current.follow = true;
    live.current.glide = null;
    if (reachable) setSays(null);
    else if (Math.hypot((wanted % cols) - (goal % cols), (wanted - goal) / cols) > 3) {
      const why = island.blocked[wanted];
      setSays(REASONS[why && why !== 'thing' ? why : !trollOpen && walkMapReaches(island, wanted, home, walk.regions) ? 'troll' : 'far']);
    }
  };

  const local = (e: React.PointerEvent) => {
    const box = rootRef.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-hud]')) return;
    rootRef.current?.setPointerCapture(e.pointerId);
    if (pointers.current.size === 0) gesture.current.moved = 0;
    pointers.current.set(e.pointerId, local(e));
    gesture.current.pinch = 0;
    holding.current = local(e);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = local(e);
    const state = live.current;
    pointers.current.set(e.pointerId, now);
    holding.current = now;
    if (live.current.hero.afloat) return;
    gesture.current.moved += Math.hypot(now.x - before.x, now.y - before.y);
    if (gesture.current.moved < 8) return;
    state.follow = false;
    state.glide = null;
    const all = [...pointers.current.values()];
    const share = 1 / all.length;
    state.camera = clampCamera({
      ...state.camera,
      x: state.camera.x - ((now.x - before.x) * share) / state.camera.zoom,
      y: state.camera.y - ((now.y - before.y) * share) / state.camera.zoom
    }, state.view, BOUNDS);
    if (all.length === 2) {
      const dist = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y);
      if (gesture.current.pinch) {
        state.camera = zoomCameraAt(state.camera, dist / gesture.current.pinch, (all[0].x + all[1].x) / 2, (all[0].y + all[1].y) / 2, state.view, BOUNDS);
      }
      gesture.current.pinch = dist;
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (pointers.current.size === 0) {
      holding.current = null;
      if (raft.state.current.phase === 'riding') {
        raft.act({ type: 'steer', x: 0, y: 0 });
        return;
      }
    }
    gesture.current.pinch = 0;
    if (e.type === 'pointerup' && pointers.current.size === 0 && gesture.current.moved < 8) {
      const p = local(e);
      click(p.x, p.y);
    }
  };

  const lookAt = (id: PlaceId | 'all' | 'hero') => {
    const state = live.current;
    state.follow = id === 'hero';
    if (id === 'all') state.glide = { x: (BOUNDS.minX + BOUNDS.maxX) / 2, y: 0, zoom: fitZoom(state.view, BOUNDS) };
    else if (id === 'hero') state.glide = { x: state.hero.x, y: state.hero.y - state.hero.h, zoom: 0.85 };
    else if (scene) {
      const p = scene.island.places[id];
      state.glide = { x: p.x, y: p.y - standingHeight(scene.island, p), zoom: 0.8 };
    }
  };
  const startAt = (camp: CampId) => {
    if (!scene) return;
    const state = live.current;
    const at = standAt(scene.island, camp);
    raft.startAt(camp);
    state.hero = { x: at.x, y: at.y, h: standingHeight(scene.island, at), path: [], afloat: false, wants: null };
    state.follow = true;
    state.glide = null;
    state.camera = { x: at.x, y: at.y - state.hero.h, zoom: playZoom() };
  };
  const launch = () => {
    if (!scene) return;
    const { camp } = raft.state.current.raft;
    const at = raft.things.find((t) => t.camp === camp && t.thing === 'raft')?.at;
    if (at) walkToThing({ camp: camp as CampId, thing: 'launch', at });
    live.current.camera = { ...live.current.camera, zoom: Math.max(playZoom(), Math.min(1, live.current.camera.zoom)) };
  };

  const register = (id: string) => (el: HTMLElement | null) => {
    if (el) figureRefs.current.set(id, el);
    else figureRefs.current.delete(id);
  };
  const button = 'px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 cursor-pointer';
  const figure = 'absolute left-0 top-0 w-0 h-0 pointer-events-none will-change-transform';

  return (
    <div
      ref={rootRef}
      data-testid="island-preview"
      className="relative w-screen h-[100dvh] overflow-hidden bg-sky-900 select-none touch-none cursor-pointer font-sans"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {folk?.map((f) => (
        <div key={f.id} ref={register(f.id)} className={figure} style={{ zIndex: 10 }}>
          {f.img
            ? <img src={`./sprites/${f.img}`} alt={f.id} draggable={false} className="absolute max-w-none w-[92px] h-[92px] -left-[46px] -top-[84px]" />
            : <span className="absolute -left-[32px] -top-[66px] text-[52px] leading-none drop-shadow-md">{f.emoji}</span>}
        </div>
      ))}

      {scene && <RaftFigures raft={raft} register={register} className={figure} picture={(name) => scene.atlas.url(name)} />}

      {/* The hero; scenery in front is drawn over again, see-through */}
      <div ref={heroRef} data-testid="island-hero" className={figure} style={{ zIndex: 20 }}>
        <div ref={bodyRef} className="absolute -left-[40px] -top-[76px] w-[80px] h-[90px]">
          {!rafting && <div className="absolute left-[14px] top-[68px] w-[52px] h-[16px] rounded-[50%] bg-black/35" />}
          {!rafting && <div className="absolute left-[10px] top-[12px] w-[60px] h-[60px] rounded-full bg-blue-600 border-[3px] border-white flex items-center justify-center text-[38px] shadow-lg">🤠</div>}
        </div>
        {raft.shown.phase === 'riding' && scene && <img src={scene.atlas.url('raft')} alt="" className="absolute max-w-none w-[130px] h-[130px] -left-[65px] -top-[88px]" />}
        {rafting && <div className="absolute -left-[30px] -top-[64px] w-[60px] h-[60px] rounded-full bg-blue-600 border-[3px] border-white flex items-center justify-center text-[38px] shadow-lg" style={raft.shown.phase === 'crashed' ? { clipPath: 'inset(0 0 38% 0)' } : undefined}>🤠</div>}
        {rafting && <RaftTies raft={raft} />}
        {says && (
          <div className="absolute bottom-[78px] left-0 -translate-x-1/2 w-max max-w-[260px] px-3 py-1.5 rounded-2xl bg-white border-2 border-stone-800 text-stone-900 text-base font-bold shadow-xl">{says}</div>
        )}
      </div>
      {scene && cover.map((s) => {
        const id = `${s.left}|${s.top}`;
        return (
          <div key={id} ref={register(`cover-${id}`)} className={figure} style={{ zIndex: 30, opacity: rafting ? 1 : 1 - Math.pow(0.5, 1 / cover.length) }}>
            <img src={scene.atlas.url(s.name)} alt="" draggable={false} className="absolute left-0 top-0 max-w-none" style={{ width: s.width, height: s.height, transform: s.flip ? 'scaleX(-1)' : undefined }} />
          </div>
        );
      })}

      {scene && labels && (Object.keys(PLACES) as PlaceId[]).filter((id) => id !== 'hollow').map((id) => (
        <div key={id} ref={register(`label-${id}`)} className={figure} style={{ zIndex: 40, opacity: 'var(--label)' }}>
          <div className="absolute bottom-[34px] left-0 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-md bg-amber-50/90 border border-stone-700 text-stone-900 text-xs font-bold shadow">{PLACES[id].name}</div>
        </div>
      ))}

      <div data-hud className="absolute z-50 top-2 left-2 right-2 flex flex-wrap items-center gap-1.5 text-xs text-stone-100 cursor-default pointer-events-none [&>*]:pointer-events-auto">
        <a href="?" className={button}>← Game</a>
        <button type="button" className={button} aria-expanded={tools} onClick={() => setTools((v) => !v)}>{tools ? '✕' : '☰ Places'}</button>
        {tools && <>
        <button type="button" className={button} onClick={() => lookAt('all')}>Whole island</button>
        <button type="button" className={button} onClick={() => lookAt('hero')}>Hero</button>
        {(['falls', 'cave', 'lumberjacks', 'harbour', 'cold_shelf', 'springs'] as const).map((id) => (
          <button key={id} type="button" className={button} onClick={() => lookAt(id)}>{PLACES[id].name}</button>
        ))}
        <button type="button" className={button} onClick={() => setTrollOpen((v) => !v)}>Troll: {trollOpen ? 'lets you pass' : 'blocks the bridge'}</button>
        {(Object.keys(CAMPS) as CampId[]).map((id) => (
          <button key={id} type="button" className={`${button} !bg-amber-900`} onClick={() => startAt(id)}>Start: {CAMPS[id].name}</button>
        ))}
        <button type="button" className={button} onClick={() => setLabels((v) => !v)}>Names: {labels ? 'on' : 'off'}</button>
        </>}
        <span ref={statsRef} data-testid="island-stats" className="px-2 py-1 rounded-lg bg-black/60 tabular-nums" />
      </div>
      {scene && <RaftBar raft={raft} onLaunch={launch} onStart={startAt} />}
      {!scene && <div className="absolute inset-0 z-50 flex items-center justify-center text-stone-100 text-lg font-bold">Raising the island…</div>}
      {unsupported && <div className="absolute inset-0 z-50 flex items-center justify-center bg-stone-900 text-stone-100 text-lg font-bold">This map needs WebGL2.</div>}
    </div>
  );
};

/** Beside the raft at a camp. */
function standAt(island: Island, camp: CampId): Point2D {
  const { raft, trader } = CAMPS[camp];
  const at = [raft[0] + (trader[0] - raft[0]) * 0.12, raft[1] + (trader[1] - raft[1]) * 0.12];
  return groundAtDrawn(island.grid, at[0] * SCALE_X, (at[1] - SKETCH_TOP) * SCALE_Y, island.maxHeight);
}

/** Lets a figure show through falling water: whole up to `edge` (in its own pixels), then only between the streaks. */
function veil(el: HTMLElement | null, edge: number | null) {
  if (!el) return;
  const mask = edge === null ? '' : [
    `linear-gradient(90deg, #000 ${edge.toFixed(0)}px, transparent ${(edge + 5).toFixed(0)}px)`,
    'repeating-linear-gradient(91deg, rgb(0 0 0 / 0.55) 0 4px, rgb(0 0 0 / 0.14) 7px 12px, rgb(0 0 0 / 0.4) 14px 16px, rgb(0 0 0 / 0.1) 19px 23px)'
  ].join(', ');
  if (el.dataset.veil === mask) return;
  el.dataset.veil = mask;
  el.style.maskImage = mask;
}

/** Any walkable cell close by, for a hero who stands a hair off the walkable ground. */
function nearestOpen(regions: Int32Array, cols: number, from: number): number {
  for (let ring = 1; ring < 40; ring++) {
    for (let r = -ring; r <= ring; r++) {
      for (let c = -ring; c <= ring; c++) if (regions[from + r * cols + c] > 0) return from + r * cols + c;
    }
  }
  return from;
}

/** Whether the cell could be reached if every gate were open. */
function walkMapReaches(island: Island, wanted: number, home: number, closedRegions: Int32Array): boolean {
  const { regions } = walkMap(island);
  return regions[wanted] > 0 && regions[wanted] === regions[closedRegions.indexOf(home)];
}
