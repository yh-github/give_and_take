/**
 * The ground never changes, so it is painted once into square tiles, like the pictures of an online map, and each
 * frame only lays the tiles out. Only a few tiles are painted per frame; until a tile is ready, a coarser one shows.
 */
import type { ViewSize, WorldBounds, WorldCamera } from '../../logic/worldCamera.ts';

export const TILE_PIXELS = 512;
/** World units per texel at level 0; each level doubles it. */
const FINEST = 0.5;
const PER_FRAME = 2;

export interface TileId {
  level: number;
  col: number;
  row: number;
}

export const texelOf = (level: number): number => FINEST * 2 ** level;
export const tileSpan = (level: number): number => TILE_PIXELS * texelOf(level);
const keyOf = ({ level, col, row }: TileId) => `${level}/${col}/${row}`;

/** The level whose texels are about the size of a screen pixel, given in world units. */
export function levelFor(pixel: number, coarsest: number): number {
  return Math.max(0, Math.min(coarsest, Math.floor(Math.log2(pixel / FINEST) + 0.35)));
}

/** Tiles that cover the view, `margin` more on every side, nearest to the middle first. */
export function tilesInView(camera: WorldCamera, view: ViewSize, land: WorldBounds, level: number, margin = 0): TileId[] {
  const span = tileSpan(level);
  const [halfW, halfH] = [view.width / camera.zoom / 2, view.height / camera.zoom / 2];
  const from = (at: number, lo: number) => Math.floor(Math.max(at, lo) / span) - margin;
  const to = (at: number, hi: number) => Math.floor(Math.min(at, hi) / span) + margin;
  const tiles: TileId[] = [];
  for (let row = from(camera.y - halfH, land.minY); row <= to(camera.y + halfH, land.maxY); row++) {
    for (let col = from(camera.x - halfW, land.minX); col <= to(camera.x + halfW, land.maxX); col++) {
      const outside = (col + 1) * span <= land.minX || col * span >= land.maxX || (row + 1) * span <= land.minY || row * span >= land.maxY;
      if (!outside) tiles.push({ level, col, row });
    }
  }
  const distance = (t: TileId) => Math.hypot((t.col + 0.5) * span - camera.x, (t.row + 0.5) * span - camera.y);
  return tiles.sort((a, b) => distance(a) - distance(b));
}

export interface GroundTiles {
  /** Paints what is missing, within the frame's budget. */
  prepare(camera: WorldCamera, view: ViewSize, pixel: number): void;
  /** Calls `place` for each tile to lay down, bottom one first. */
  lay(place: (tile: TileId, texture: WebGLTexture) => void): void;
  dispose(): void;
}

export function createGroundTiles(
  gl: WebGL2RenderingContext, land: WorldBounds, unit: number, paint: (tile: TileId) => void
): GroundTiles {
  const coarsest = Math.max(0, Math.ceil(Math.log2(Math.max(land.maxX - land.minX, land.maxY - land.minY) / (TILE_PIXELS * 2) / FINEST)));
  const frame = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, TILE_PIXELS, TILE_PIXELS);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // In order of last use, oldest first
  const ready = new Map<string, { tile: TileId; texture: WebGLTexture }>();
  let layers: { tile: TileId; texture: WebGLTexture }[] = [];

  const make = (tile: TileId) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, TILE_PIXELS, TILE_PIXELS);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, TILE_PIXELS, TILE_PIXELS);
    paint(tile);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    ready.set(keyOf(tile), { tile, texture });
  };
  const use = (tile: TileId) => {
    const key = keyOf(tile);
    const found = ready.get(key);
    if (found) {
      ready.delete(key);
      ready.set(key, found);
    }
    return found;
  };

  return {
    prepare(camera, view, pixel) {
      // The coarsest level is always complete, so there is never a hole
      const backdrop = tilesInView({ x: (land.minX + land.maxX) / 2, y: (land.minY + land.maxY) / 2, zoom: 1e-6 }, view, land, coarsest);
      for (const t of backdrop) if (!ready.has(keyOf(t))) make(t);

      const level = levelFor(pixel, coarsest);
      const wanted = tilesInView(camera, view, land, level);
      const missing = wanted.filter((t) => !ready.has(keyOf(t)));
      for (const t of missing.slice(0, PER_FRAME)) make(t);
      // Nothing urgent: get the neighbours ready, one at a time
      if (missing.length === 0) {
        const next = tilesInView(camera, view, land, level, 1).find((t) => !ready.has(keyOf(t)));
        if (next) make(next);
      }

      const under = missing.length > PER_FRAME
        ? Array.from({ length: coarsest - level }, (_, k) => coarsest - k).flatMap((l) => tilesInView(camera, view, land, l))
        : [];
      backdrop.forEach(use);
      layers = [...under, ...wanted].flatMap((t) => use(t) ?? []);

      const keep = Math.max(48, wanted.length * 2 + 24);
      for (const [key, { texture }] of ready) {
        if (ready.size <= keep) break;
        gl.deleteTexture(texture);
        ready.delete(key);
      }
    },
    lay(place) {
      for (const { tile, texture } of layers) place(tile, texture);
    },
    dispose() {
      for (const { texture } of ready.values()) gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
      gl.deleteRenderbuffer(depth);
    }
  };
}
