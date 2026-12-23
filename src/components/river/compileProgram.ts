/** Compiles and links a shader pair; null (with the reason in the console) if the browser refuses it. */
export function compileProgram(
  gl: WebGL2RenderingContext, vertex: string, fragment: string, name: string
): WebGLProgram | null {
  const program = gl.createProgram();
  const parts: [number, string][] = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]];
  for (const [type, source] of parts) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      console.error(`${name} shader failed to compile:`, gl.getShaderInfoLog(shader));
    }
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}
