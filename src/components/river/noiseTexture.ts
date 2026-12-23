/**
 * Smooth value noise from a small table of random values. The shaders ask for noise twenty times per pixel, and one
 * filtered texture read is several times cheaper than mixing four hashes. The pattern repeats every 256 cells.
 */
const SIZE = 256;
/** Texture unit kept for the table. */
const UNIT = 7;

export const NOISE_GLSL = `
uniform sampler2D uNoise;
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise, (i + f + 0.5) / ${SIZE}.0, 0.0).r;
}`;

export interface NoiseTexture {
  /** Points the program's `uNoise` at the table. The program must be in use. */
  attach(program: WebGLProgram): void;
  dispose(): void;
}

export function createNoiseTexture(gl: WebGL2RenderingContext): NoiseTexture {
  const values = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let n = Math.imul(Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801), 1597334673);
      n ^= n >>> 15;
      values[y * SIZE + x] = Math.imul(n, 2246822519) >>> 24;
    }
  }
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + UNIT);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SIZE, SIZE, 0, gl.RED, gl.UNSIGNED_BYTE, values);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.REPEAT);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
  return {
    attach: (program) => gl.uniform1i(gl.getUniformLocation(program, 'uNoise'), UNIT),
    dispose: () => gl.deleteTexture(texture)
  };
}
