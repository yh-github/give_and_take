/** Draws a {@link RiverCourse} with WebGL2, under any camera. `RiverWater` and the island map share it. */
import type { RiverCourse } from '../../logic/riverCourse.ts';
import type { Pond, RiverNetwork } from '../../logic/riverNetwork.ts';
import type { NoiseTexture } from './noiseTexture.ts';
import { compileProgram } from './compileProgram.ts';
import {
  BANK_REACH, MAX_ROCKS, RIBBON_COLUMNS, RIVER_FRAGMENT_SHADER, RIVER_NETWORK_FRAGMENT_SHADER, RIVER_VERTEX_SHADER
} from './riverShader.ts';

export interface RiverRock {
  x: number;
  y: number;
  r: number;
}

/** World to clip space: clip = world * (sx, sy) + (tx, ty). */
export type ClipTransform = readonly [sx: number, sy: number, tx: number, ty: number];

export interface RiverRenderer {
  /**
   * Draws into the current framebuffer. The ribbon sorts out its own folds, so the caller clears depth first.
   * `part` leaves out the water or the banks.
   */
  draw(toClip: ClipTransform, time: number, part?: 'all' | 'banks' | 'water'): void;
  dispose(): void;
}

/** World units per second in a stretch of average width. */
const BASE_PACE = 78;
const FLOATS_PER_VERTEX = 16;
/** How far upstream and downstream a lip's ragged shape is felt. Must exceed the largest offset in lipShape. */
const LIP_REACH = 44;

/** Drops are never ruler-straight: the edge bows upstream in the middle and is a little broken. */
const lipShape = (d: number, halfWidth: number, lipS: number) => {
  const v = Math.min(1, Math.abs(d) / halfWidth);
  return (v * v - 0.6) * halfWidth * 0.26 + Math.sin(d * 0.17 + lipS) * 2.6 + Math.sin(d * 0.39 + lipS * 2) * 1.5;
};

interface Mesh { vertices: Float32Array; indices: Uint32Array }

function buildRibbon({ samples }: RiverCourse): Mesh {
  const vertices = new Float32Array(samples.length * RIBBON_COLUMNS * FLOATS_PER_VERTEX);
  const faces = samples.filter((p) => p.onFall && p.fallen === 0);
  let o = 0;
  for (const p of samples) {
    // Distances with the drops closed up, so lip and landing move together
    const flatS = p.s - p.descent;
    const lips = faces
      .map((f) => ({ s: f.s - f.descent, near: 1 - Math.abs(flatS - f.s + f.descent) / LIP_REACH }))
      .filter((l) => l.near > 0);
    for (let c = 0; c < RIBBON_COLUMNS; c++) {
      const d = ((c / (RIBBON_COLUMNS - 1)) * 2 - 1) * (p.halfWidth + Math.min(BANK_REACH, 24 + p.halfWidth * 1.6));
      const along = lips.reduce((sum, l) => sum + (l.near * lipShape(d, p.halfWidth, l.s)) / lips.length, 0);
      vertices.set([
        p.x + p.nx * d + p.tx * along, p.y + p.ny * d + p.ty * along,
        d, p.halfWidth, p.drift, p.s,
        p.tx, p.ty, p.bend, p.rapid,
        p.onFall ? 1 : 0, p.fallen, p.fallHeight, p.descent,
        p.lip, p.plunge
      ], o);
      o += FLOATS_PER_VERTEX;
    }
  }
  const indices: number[] = [];
  for (let i = 0; i < samples.length - 1; i++) {
    for (let c = 0; c < RIBBON_COLUMNS - 1; c++) {
      const a = i * RIBBON_COLUMNS + c;
      const b = a + RIBBON_COLUMNS;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { vertices, indices: new Uint32Array(indices) };
}

/**
 * The rest of a pond, beside the river that runs through it. Placed as far from any centre line as can be, it never
 * covers the river and shows only what the network knows.
 */
function buildPatch({ x, y, rx, ry }: Pond): Mesh {
  const [w, h] = [rx * 1.2 + BANK_REACH, ry * 1.2 + BANK_REACH];
  const corner = (px: number, py: number) => [px, py, 399, 100, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0];
  // At the back only the bank: the edges of a fall that comes down there are its own
  const back = y - ry * 1.08 - 40;
  return {
    vertices: new Float32Array([[x - w, back], [x + w, back], [x - w, y + h], [x + w, y + h]].flatMap(([px, py]) => corner(px, py))),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3])
  };
}

function joinMeshes(meshes: readonly Mesh[]): Mesh {
  const vertices = new Float32Array(meshes.reduce((n, m) => n + m.vertices.length, 0));
  const indices = new Uint32Array(meshes.reduce((n, m) => n + m.indices.length, 0));
  let [v, i] = [0, 0];
  for (const m of meshes) {
    vertices.set(m.vertices, v);
    indices.set(m.indices.map((at) => at + v / FLOATS_PER_VERTEX), i);
    v += m.vertices.length;
    i += m.indices.length;
  }
  return { vertices, indices };
}

export interface NetworkTextures {
  /** `course` is the arm to be drawn; leave it out for brooks and ponds, which never reach the sea. */
  attach(program: WebGLProgram, course?: RiverCourse): void;
  dispose(): void;
}

/** Texture units of the network. */
const [WATER_UNIT, PLACE_UNIT] = [5, 6];

/** Puts a {@link RiverNetwork} on the GPU. `main` is the arm whose level the others are measured against. */
export function createNetworkTextures(gl: WebGL2RenderingContext, net: RiverNetwork, main: RiverCourse): NetworkTextures {
  const { cols, rows, cell } = net;
  const load = (unit: number, layers: readonly Float32Array[]) => {
    const data = new Float32Array(cols * rows * 4);
    layers.forEach((layer, n) => { for (let i = 0; i < layer.length; i++) data[i * 4 + n] = layer[i]; });
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cols, rows, 0, gl.RGBA, gl.FLOAT, data);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    return texture;
  };
  const textures = [load(WATER_UNIT, [net.shore, net.flowX, net.flowY, net.half]), load(PLACE_UNIT, [net.sea, net.rapid, net.lean, net.churn])];
  return {
    attach(program, course) {
      const at = (name: string) => gl.getUniformLocation(program, name);
      gl.uniform1i(at('uWater'), WATER_UNIT);
      gl.uniform1i(at('uPlace'), PLACE_UNIT);
      gl.uniform4f(at('uField'), net.x - cell / 2, net.y - cell / 2, cols * cell, rows * cell);
      gl.uniform1f(at('uLength'), course?.length ?? 1e6);
      if (!course) return;
      // Ledges passed so far shift the pattern of the banks; arms that touch have to agree on it
      const { samples } = course;
      const meets = (p: { x: number; y: number }) => main.samples.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a));
      const [first, last] = [samples[0], samples[samples.length - 1]];
      const [head, foot] = [meets(first), meets(last)];
      const leaves = Math.hypot(head.x - first.x, head.y - first.y) < head.halfWidth;
      gl.uniform1f(at('uDatum'), leaves ? head.descent - first.descent : foot.descent - last.descent);
    },
    dispose: () => textures.forEach((t) => gl.deleteTexture(t))
  };
}

/** Draws one river, or many brooks at once. Returns null if the shader cannot be built (or the context is lost). */
export function createRiverRenderer(
  gl: WebGL2RenderingContext,
  course: RiverCourse | readonly RiverCourse[],
  noise: NoiseTexture,
  { rocks = [], network, ponds = [] }: {
    rocks?: readonly RiverRock[];
    /** The water this river is an arm of. */
    network?: NetworkTextures;
    /** Pools of that water to fill in as well. */
    ponds?: readonly Pond[];
  } = {}
): RiverRenderer | null {
  const program = compileProgram(gl, RIVER_VERTEX_SHADER, network ? RIVER_NETWORK_FRAGMENT_SHADER : RIVER_FRAGMENT_SHADER, 'River');
  if (!program) return null;

  const single = 'samples' in course ? course : null;
  const courses = 'samples' in course ? [course] : course;
  const { vertices, indices } = joinMeshes([...courses.map(buildRibbon), ...ponds.map(buildPatch)]);
  const vao = gl.createVertexArray();
  const vertexBuffer = gl.createBuffer();
  const indexBuffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  let offset = 0;
  for (const [name, size] of [['aPos', 2], ['aFlow', 4], ['aShape', 4], ['aFall', 4], ['aNear', 2]] as const) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, FLOATS_PER_VERTEX * 4, offset * 4);
    offset += size;
  }
  gl.bindVertexArray(null);

  gl.useProgram(program);
  noise.attach(program);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const shownRocks = rocks.slice(0, MAX_ROCKS);
  gl.uniform1f(uniform('uPace'), BASE_PACE);
  gl.uniform1f(uniform('uMeanHalf'), single?.meanHalfWidth ?? 20);
  network?.attach(program, single ?? undefined);
  gl.uniform1i(uniform('uRockCount'), shownRocks.length);
  if (shownRocks.length > 0) {
    gl.uniform3fv(uniform('uRocks'), shownRocks.flatMap((k) => [k.x, k.y, k.r]));
  }
  const uTime = uniform('uTime');
  const uToClip = uniform('uToClip');
  const uPart = uniform('uPart');

  return {
    draw(toClip, time, part = 'all') {
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform4f(uToClip, ...toClip);
      gl.uniform1f(uTime, time);
      gl.uniform1i(uPart, part === 'all' ? 0 : part === 'banks' ? 1 : 2);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    }
  };
}
