/**
 * Draws a large outdoor map with WebGL2: sea, ground with height, rivers, and thousands of standing sprites.
 * The canvas is the size of the screen, never of the map, so the cost follows the screen and not the island.
 */
import type { HeightGrid } from '../../logic/terrain.ts';
import type { RiverCourse } from '../../logic/riverCourse.ts';
import type { Pond, RiverNetwork } from '../../logic/riverNetwork.ts';
import type { ViewSize, WorldCamera } from '../../logic/worldCamera.ts';
import { createGroundTiles, texelOf, tileSpan } from './groundTiles.ts';
import { compileProgram } from '../river/compileProgram.ts';
import { createNoiseTexture } from '../river/noiseTexture.ts';
import { createNetworkTextures, createRiverRenderer, type ClipTransform, type RiverRock } from '../river/riverRenderer.ts';
import {
  SEA_FRAGMENT_SHADER, SEA_VERTEX_SHADER, SPRITE_FRAGMENT_SHADER, SPRITE_VERTEX_SHADER,
  TERRAIN_FRAGMENT_SHADER, TERRAIN_VERTEX_SHADER, TILE_FRAGMENT_SHADER, TILE_VERTEX_SHADER
} from './terrainShader.ts';

/** A picture standing in the world, drawn from an atlas. Given in drawing order. */
export interface PlacedSprite {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Atlas rectangle, 0..1. */
  source: readonly [u: number, v: number, w: number, h: number];
  flip: boolean;
}

export interface TerrainScene {
  grid: HeightGrid;
  /** Per grid point. See `Island`. */
  coast: Float32Array;
  road: Float32Array;
  sand: Float32Array;
  wood: Float32Array;
  pasture: Float32Array;
  bare: Float32Array;
  streams: readonly { course: RiverCourse; rocks: readonly RiverRock[] }[];
  network: RiverNetwork;
  ponds: readonly Pond[];
  threads: readonly RiverCourse[];
  sprites: readonly PlacedSprite[];
  atlas: HTMLCanvasElement;
  /** Drawn y above which there is sky. */
  horizon: number;
  snowLine: number;
}

export interface TerrainRenderer {
  draw(camera: WorldCamera, view: ViewSize, time: number): void;
  dispose(): void;
}

/** Grid cells along the side of a chunk; a ground tile only draws the chunks it shows. */
const CHUNK = 46;

const FLOAT_SIZE = 4;
const GROUND_UNIT = 3;

export function createTerrainRenderer(gl: WebGL2RenderingContext, scene: TerrainScene): TerrainRenderer | null {
  const { grid, coast, road, atlas } = scene;
  const { cell, cols, rows, heights } = grid;
  const sea = compileProgram(gl, SEA_VERTEX_SHADER, SEA_FRAGMENT_SHADER, 'Sea');
  const land = compileProgram(gl, TERRAIN_VERTEX_SHADER, TERRAIN_FRAGMENT_SHADER, 'Terrain');
  const sprite = compileProgram(gl, SPRITE_VERTEX_SHADER, SPRITE_FRAGMENT_SHADER, 'Sprite');
  const tileProgram = compileProgram(gl, TILE_VERTEX_SHADER, TILE_FRAGMENT_SHADER, 'Ground tile');
  if (!sea || !land || !sprite || !tileProgram) return null;
  const noise = createNoiseTexture(gl);
  const buffers: WebGLBuffer[] = [];
  const arrays: WebGLVertexArrayObject[] = [];
  const textures: WebGLTexture[] = [];

  const vertexArray = () => {
    const vao = gl.createVertexArray();
    arrays.push(vao);
    gl.bindVertexArray(vao);
    return vao;
  };
  const upload = (target: number, data: BufferSource) => {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
  };
  const attribute = (program: WebGLProgram, name: string, size: number, stride = 0, offset = 0, divisor = 0) => {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * FLOAT_SIZE, offset * FLOAT_SIZE);
    gl.vertexAttribDivisor(at, divisor);
  };
  const texture = (unit: number, mipmaps: boolean, load: () => void) => {
    const tex = gl.createTexture();
    textures.push(tex);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    load();
    if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
  };

  // --- Textures: the shape of the land, what covers it, the sprites ---
  const size = cols * rows;
  const shape = new Float32Array(size * 4);
  const cover = new Uint8Array(size * 4);
  const near = (v: number) => Math.max(-2000, Math.min(2000, v));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const [l, rt] = [c > 0 ? i - 1 : i, c < cols - 1 ? i + 1 : i];
      const [u, d] = [r > 0 ? i - cols : i, r < rows - 1 ? i + cols : i];
      shape.set([(heights[rt] - heights[l]) / (2 * cell), (heights[d] - heights[u]) / (2 * cell), near(coast[i]), near(road[i])], i * 4);
      cover.set([scene.sand[i], scene.wood[i], scene.pasture[i], scene.bare[i]].map((v) => Math.round(v * 255)), i * 4);
    }
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  texture(0, false, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cols, rows, 0, gl.RGBA, gl.FLOAT, shape));
  texture(1, false, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cover));
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  texture(2, true, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas));
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

  // --- Meshes ---
  const seaArray = vertexArray();
  upload(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]));
  attribute(sea, 'aCorner', 2);

  const tileArray = vertexArray();
  upload(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  attribute(tileProgram, 'aCorner', 2);

  const landArray = vertexArray();
  const ground = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) ground.set([(i % cols) * cell, Math.floor(i / cols) * cell, heights[i]], i * 3);
  upload(gl.ARRAY_BUFFER, ground);
  attribute(land, 'aGround', 3);
  const indices: number[] = [];
  const chunks: { first: number; count: number; left: number; right: number; top: number; bottom: number }[] = [];
  for (let r0 = 0; r0 < rows - 1; r0 += CHUNK) {
    for (let c0 = 0; c0 < cols - 1; c0 += CHUNK) {
      const first = indices.length;
      const [r1, c1] = [Math.min(rows - 1, r0 + CHUNK), Math.min(cols - 1, c0 + CHUNK)];
      let [top, bottom] = [Infinity, -Infinity];
      for (let r = r0; r < r1; r++) {
        for (let c = c0; c < c1; c++) {
          const a = r * cols + c;
          const b = a + cols;
          if (Math.max(coast[a], coast[a + 1], coast[b], coast[b + 1]) < -2) continue;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
          for (const [i, y] of [[a, r], [a + 1, r], [b, r + 1], [b + 1, r + 1]]) {
            top = Math.min(top, y * cell - heights[i]);
            bottom = Math.max(bottom, y * cell - heights[i]);
          }
        }
      }
      if (indices.length > first) {
        chunks.push({ first, count: indices.length - first, left: c0 * cell, right: c1 * cell, top, bottom });
      }
    }
  }
  upload(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices));

  const spriteArray = vertexArray();
  upload(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  attribute(sprite, 'aCorner', 2);
  const placed = new Float32Array(scene.sprites.length * 8);
  scene.sprites.forEach((s, i) => {
    const [u, v, w, h] = s.source;
    placed.set([s.left, s.top, s.width, s.height, s.flip ? u + w : u, v, s.flip ? -w : w, h], i * 8);
  });
  upload(gl.ARRAY_BUFFER, placed);
  attribute(sprite, 'aPlace', 4, 8, 0, 1);
  attribute(sprite, 'aSource', 4, 8, 4, 1);
  gl.bindVertexArray(null);

  const network = createNetworkTextures(gl, scene.network, scene.streams[0].course);
  const rocks = scene.streams.flatMap((s) => s.rocks);
  const rivers = scene.streams.map(({ course }, i) => createRiverRenderer(gl, course, noise, { rocks, network, ponds: i ? [] : scene.ponds }));
  const threads = [createRiverRenderer(gl, scene.threads, noise, { network })];

  // --- Settings that never change, and handles to those that do ---
  const handles = (program: WebGLProgram) => {
    const at = (name: string) => gl.getUniformLocation(program, name);
    gl.useProgram(program);
    noise.attach(program);
    gl.uniform1i(at('uShape'), 0);
    gl.uniform1i(at('uCover'), 1);
    gl.uniform1i(at('uAtlas'), 2);
    gl.uniform1i(at('uGround'), GROUND_UNIT);
    gl.uniform2f(at('uGrid'), (cols - 1) * cell, (rows - 1) * cell);
    gl.uniform1f(at('uHorizon'), scene.horizon);
    gl.uniform1f(at('uSnowLine'), scene.snowLine);
    return { toClip: at('uToClip'), pixel: at('uPixel'), time: at('uTime'), tile: at('uTile') };
  };
  const [seaAt, landAt, spriteAt, tileAt] = [handles(sea), handles(land), handles(sprite), handles(tileProgram)];

  const bounds = {
    minX: 0, maxX: (cols - 1) * cell, minY: Math.min(...chunks.map((c) => c.top)), maxY: Math.max(...chunks.map((c) => c.bottom))
  };
  const tiles = createGroundTiles(gl, bounds, GROUND_UNIT, ({ level, col, row }) => {
    const span = tileSpan(level);
    const [left, top] = [col * span, row * span];
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(land);
    gl.uniform4f(landAt.toClip, 2 / span, -2 / span, -1 - (2 * left) / span, 1 + (2 * top) / span);
    gl.uniform1f(landAt.pixel, texelOf(level));
    gl.bindVertexArray(landArray);
    // South first: what is in front hides the rest before it is shaded
    for (let k = chunks.length - 1; k >= 0; k--) {
      const c = chunks[k];
      if (c.right < left || c.left > left + span || c.bottom < top || c.top > top + span) continue;
      gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, c.first * 4);
    }
  });

  return {
    draw(camera, view, time) {
      const { width, height } = gl.canvas;
      const [halfW, halfH] = [view.width / camera.zoom / 2, view.height / camera.zoom / 2];
      const toClip: ClipTransform = [1 / halfW, -1 / halfH, -camera.x / halfW, camera.y / halfH];
      const pixel = (halfW * 2) / width;
      tiles.prepare(camera, view, pixel);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);

      gl.useProgram(sea);
      gl.uniform4f(seaAt.toClip, ...toClip);
      gl.uniform1f(seaAt.pixel, pixel);
      gl.uniform1f(seaAt.time, time);
      gl.bindVertexArray(seaArray);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(tileProgram);
      gl.uniform4f(tileAt.toClip, ...toClip);
      gl.uniform1f(tileAt.time, time);
      gl.bindVertexArray(tileArray);
      gl.activeTexture(gl.TEXTURE0 + GROUND_UNIT);
      tiles.lay(({ level, col, row }, ground) => {
        const span = tileSpan(level);
        gl.bindTexture(gl.TEXTURE_2D, ground);
        gl.uniform3f(tileAt.tile, col * span, row * span, span);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });

      gl.enable(gl.DEPTH_TEST);
      // Banks of the brooks, the rivers, then the brooks' water, so that nothing is fenced off from what it feeds
      const lay = (list: typeof rivers, part: 'all' | 'banks' | 'water') => {
        // Arms agree on what they share, so whichever is drawn first will do
        gl.clear(gl.DEPTH_BUFFER_BIT);
        for (const river of list) river?.draw(toClip, time, part);
      };
      const nearEnough = pixel < 5;
      if (nearEnough) lay(threads, 'banks');
      lay(rivers, 'all');
      if (nearEnough) lay(threads, 'water');

      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(sprite);
      gl.uniform4f(spriteAt.toClip, ...toClip);
      gl.bindVertexArray(spriteArray);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.sprites.length);
      gl.bindVertexArray(null);
    },
    dispose() {
      [...rivers, ...threads].forEach((river) => river?.dispose());
      network.dispose();
      tiles.dispose();
      noise.dispose();
      textures.forEach((t) => gl.deleteTexture(t));
      buffers.forEach((b) => gl.deleteBuffer(b));
      arrays.forEach((a) => gl.deleteVertexArray(a));
      [sea, land, sprite, tileProgram].forEach((p) => gl.deleteProgram(p));
    }
  };
}
