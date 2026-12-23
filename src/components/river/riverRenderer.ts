/** Draws a {@link RiverCourse} with WebGL2, under any camera. `RiverWater` and the island map share it. */
import type { RiverCourse } from '../../logic/riverCourse.ts';
import type { NoiseTexture } from './noiseTexture.ts';
import { compileProgram } from './compileProgram.ts';
import {
  BANK_REACH, MAX_ROCKS, RIBBON_COLUMNS, RIVER_FRAGMENT_SHADER, RIVER_VERTEX_SHADER
} from './riverShader.ts';

export interface RiverRock {
  x: number;
  y: number;
  r: number;
}

/** World to clip space: clip = world * (sx, sy) + (tx, ty). */
export type ClipTransform = readonly [sx: number, sy: number, tx: number, ty: number];

export interface RiverRenderer {
  /** Draws into the current framebuffer. The ribbon sorts out its own folds, so the caller clears depth first. */
  draw(toClip: ClipTransform, time: number): void;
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

function buildRibbon({ samples }: RiverCourse) {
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
      const d = ((c / (RIBBON_COLUMNS - 1)) * 2 - 1) * (p.halfWidth + BANK_REACH);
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

/** Returns null if the shader cannot be built (or the context is lost). */
export function createRiverRenderer(
  gl: WebGL2RenderingContext,
  course: RiverCourse,
  noise: NoiseTexture,
  { rocks = [], fadeIn = 0, fadeOut = 0 }: {
    rocks?: readonly RiverRock[];
    /** World units over which the river appears and disappears at its ends, to blend into other water. */
    fadeIn?: number;
    fadeOut?: number;
  } = {}
): RiverRenderer | null {
  const program = compileProgram(gl, RIVER_VERTEX_SHADER, RIVER_FRAGMENT_SHADER, 'River');
  if (!program) return null;

  const { vertices, indices } = buildRibbon(course);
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
  gl.uniform1f(uniform('uMeanHalf'), course.meanHalfWidth);
  gl.uniform3f(uniform('uEnds'), fadeIn, fadeOut, course.length);
  gl.uniform1i(uniform('uRockCount'), shownRocks.length);
  if (shownRocks.length > 0) {
    gl.uniform3fv(uniform('uRocks'), shownRocks.flatMap((k) => [k.x, k.y, k.r]));
  }
  const uTime = uniform('uTime');
  const uToClip = uniform('uToClip');

  return {
    draw(toClip, time) {
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform4f(uToClip, ...toClip);
      gl.uniform1f(uTime, time);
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
