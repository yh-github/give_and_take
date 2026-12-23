import { NOISE_GLSL } from '../river/noiseTexture.ts';

const NOISE = `${NOISE_GLSL}
float hash(ivec2 p) {
  uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  n ^= n >> 15;
  n *= 2246822519u;
  return float(n >> 8) / 16777215.0;
}
float edge(float at, float v) {
  float w = max(fwidth(v), 1e-4);
  return smoothstep(at - w, at + w, v);
}`;

export const SEA_VERTEX_SHADER = `#version 300 es
in vec2 aCorner;
uniform vec4 uToClip;
out vec2 vPos;
void main() {
  vPos = (aCorner - uToClip.zw) / uToClip.xy;
  gl_Position = vec4(aCorner, 1.0, 1.0);
}`;

export const SEA_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
in vec2 vPos;
uniform sampler2D uShape;
uniform vec2 uGrid;    // world size of the map
uniform float uHorizon;
uniform float uTime;
uniform float uPixel;  // world units per screen pixel
out vec4 outColor;
${NOISE}
void main() {
  if (vPos.y < uHorizon) {
    float up = (uHorizon - vPos.y) / 1400.0;
    vec3 sky = mix(vec3(0.93, 0.96, 0.90), vec3(0.55, 0.79, 0.89), smoothstep(0.0, 0.5, up));
    vec2 q = vPos * vec2(0.0016, 0.0042) + vec2(uTime * 0.004, 0.0);
    float puff = noise(q) * 0.6 + noise(q * 2.7 + 5.0) * 0.28 + noise(q * 7.0 + 9.0) * 0.12;
    float body = edge(0.56 + abs(up - 0.18) * 0.5, puff);
    sky = mix(sky, mix(vec3(0.82, 0.86, 0.90), vec3(0.99, 0.98, 0.94), edge(0.62 + abs(up - 0.18) * 0.5, puff)), body * 0.85);
    outColor = vec4(sky, 1.0);
    return;
  }
  vec2 past = max(max(-vPos, vPos - uGrid), 0.0);
  float d = -texture(uShape, vPos / uGrid).b + length(past);
  float detail = 1.0 - smoothstep(2.5, 7.0, uPixel);
  float wander = noise(vPos * 0.006 + uTime * 0.05) - 0.5;
  float swell = noise(vPos * vec2(0.0035, 0.009) + vec2(uTime * 0.05, uTime * 0.02));

  float depth = d + wander * 130.0 + (swell - 0.5) * 120.0;
  vec3 col = vec3(0.45, 0.80, 0.74);
  col = mix(col, vec3(0.24, 0.66, 0.67), edge(42.0, depth));
  col = mix(col, vec3(0.14, 0.52, 0.59), edge(135.0, depth));
  col = mix(col, vec3(0.10, 0.41, 0.52), edge(290.0, depth));
  col = mix(col, vec3(0.08, 0.33, 0.46), edge(520.0, depth));

  // Swell lines wrap around the shore and fade out to sea
  float ring = d + wander * 60.0 + uTime * 9.0;
  float line = 1.0 - abs(2.0 * fract(ring / 74.0) - 1.0);
  float broken = noise(vPos * 0.014 + 20.0);
  float near = 1.0 - smoothstep(60.0, 380.0, d);
  col = mix(col, vec3(0.74, 0.93, 0.89), smoothstep(0.90, 0.95, line) * edge(0.52, broken) * near * 0.75);
  // Short strokes on open water
  float stroke = 1.0 - abs(2.0 * noise(vPos * vec2(0.012, 0.055) + vec2(uTime * 0.10, 0.0)) - 1.0);
  col = mix(col, vec3(0.42, 0.71, 0.76), edge(0.95, stroke) * edge(0.62, swell) * detail * 0.6);
  // Surf
  float surf = 15.0 + 8.0 * sin(uTime * 1.1 + noise(vPos * 0.012) * 9.0) + (noise(vPos * 0.07 + uTime * 0.2) - 0.5) * 16.0;
  col = mix(col, vec3(0.95, 0.985, 0.97), 1.0 - edge(surf, d));
  // Haze toward the horizon
  col = mix(col, vec3(0.62, 0.82, 0.86), (1.0 - smoothstep(0.0, 1300.0, vPos.y - uHorizon)) * 0.55);
  outColor = vec4(col, 1.0);
}`;

export const TERRAIN_VERTEX_SHADER = `#version 300 es
in vec3 aGround; // ground x, y, height
uniform vec4 uToClip;
uniform vec2 uGrid;
out vec3 vGround;
void main() {
  vGround = aGround;
  // Ground further south is nearer to the viewer
  float depth = 1.0 - aGround.y / uGrid.y;
  gl_Position = vec4(vec2(aGround.x, aGround.y - aGround.z) * uToClip.xy + uToClip.zw, depth * 1.8 - 0.9, 1.0);
}`;

export const TERRAIN_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
in vec3 vGround;
uniform sampler2D uShape;  // slope x, slope y, distance inland, distance to road
uniform sampler2D uCover;  // sand, wood, pasture, bare earth
uniform vec2 uGrid;
uniform float uSnowLine;
uniform float uPixel;
out vec4 outColor;
${NOISE}
void main() {
  vec2 p = vGround.xy;
  float h = vGround.z;
  vec4 shape = texture(uShape, p / uGrid);
  vec4 cover = texture(uCover, p / uGrid);
  float inland = shape.b;
  if (inland < -2.0) discard;
  vec2 grad = shape.xy;
  float slope = length(grad);
  float detail = 1.0 - smoothstep(2.0, 5.5, uPixel);

  float n1 = noise(p * 0.011);
  float n2 = mix(0.5, noise(p * 0.045 + 31.0), 1.0 - 0.75 * smoothstep(3.0, 8.0, uPixel));
  float n3 = mix(0.5, noise(p * 0.16 + 7.0), detail);

  vec3 normal = normalize(vec3(-grad, 0.9));
  float lit = dot(normal, normalize(vec3(-0.62, 0.42, 0.66)));

  // Grass, in flat tones like the painted sprites
  float tone = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;
  vec3 grass = mix(vec3(0.36, 0.50, 0.19), vec3(0.46, 0.60, 0.23), edge(0.42, tone));
  grass = mix(grass, vec3(0.56, 0.68, 0.28), edge(0.60, tone));
  vec3 meadow = mix(vec3(0.55, 0.69, 0.27), vec3(0.65, 0.77, 0.34), edge(0.50, tone));
  // Hedges divide the pastures into fields
  vec2 field = p + (vec2(noise(p * 0.004), noise(p * 0.004 + 50.0)) - 0.5) * 210.0;
  vec2 fence = abs(fract(field / vec2(560.0, 430.0)) - 0.5) * vec2(560.0, 430.0);
  float hedge = min(280.0 - fence.x, 215.0 - fence.y) + (n3 - 0.5) * 7.0;
  meadow = mix(meadow, vec3(0.70, 0.70, 0.40), edge(0.62, hash(ivec2(floor(field / vec2(560.0, 430.0) + 0.5)))) * edge(0.45, n2) * 0.6);
  meadow = mix(vec3(0.24, 0.36, 0.14), meadow, edge(7.0, hedge));
  // Wildflowers
  float bloom = noise(p * 0.30 + 90.0);
  meadow = mix(meadow, vec3(0.94, 0.80, 0.86), edge(0.90, bloom) * edge(0.58, n1) * detail);
  vec3 col = mix(grass, meadow, edge(0.5, cover.b));

  vec3 floorTone = mix(vec3(0.17, 0.29, 0.13), vec3(0.23, 0.36, 0.16), edge(0.5, tone));
  col = mix(col, floorTone, edge(0.42, cover.g + (n2 - 0.5) * 0.35));
  vec3 earth = mix(vec3(0.60, 0.54, 0.31), vec3(0.68, 0.63, 0.38), edge(0.5, tone));
  col = mix(col, earth, edge(0.55, cover.a + (n2 - 0.5) * 0.5) * 0.75);
  // Tufts
  float tuft = 1.0 - abs(2.0 * noise(p * vec2(0.20, 0.09) + 13.0) - 1.0);
  col = mix(col, col * 0.80, edge(0.955, tuft) * detail * 0.8);

  // Snow lies on what is not too steep
  float cold = h + (n1 - 0.5) * 210.0 + (n2 - 0.5) * 80.0;
  float alpine = smoothstep(uSnowLine - 330.0, uSnowLine - 60.0, cold);
  col = mix(col, mix(vec3(0.50, 0.52, 0.34), vec3(0.60, 0.60, 0.43), edge(0.5, tone)), alpine * 0.75);
  float snow = edge(uSnowLine, cold - slope * 70.0);
  vec3 white = mix(vec3(0.74, 0.82, 0.92), vec3(0.96, 0.98, 1.0), edge(0.42, lit + (n2 - 0.5) * 0.3));
  col = mix(col, white, snow);

  // Rock wherever it is steep: columns and cracks that run down the face
  float across = p.x + p.y * 0.55;
  float column = noise(vec2(across * 0.030, h * 0.0045));
  float strata = noise(vec2(across * 0.075 + 40.0, h * 0.016 + column * 3.0));
  float steep = slope + (n2 - 0.5) * 0.45 + (column - 0.5) * 0.35;
  float high = smoothstep(uSnowLine * 0.49, uSnowLine * 1.14, h + (n1 - 0.5) * 260.0);
  float face = lit * 0.75 + strata * 0.45 + (column - 0.5) * 0.35;
  vec3 stone = mix(vec3(0.42, 0.37, 0.30), vec3(0.38, 0.41, 0.49), high);
  stone = mix(stone, mix(vec3(0.52, 0.46, 0.35), vec3(0.50, 0.53, 0.59), high), edge(0.44, face));
  stone = mix(stone, mix(vec3(0.70, 0.62, 0.46), vec3(0.70, 0.72, 0.76), high), edge(0.72, face));
  float crack = 1.0 - abs(2.0 * noise(vec2(across * 0.052, h * 0.006 + 9.0)) - 1.0);
  stone = mix(stone, stone * 0.45, edge(0.945, crack) * mix(0.35, 0.85, detail));
  float rock = edge(0.98, steep);
  // Snow clings to ledges high up
  stone = mix(stone, white, edge(uSnowLine + 190.0, cold + strata * 260.0 - slope * 60.0) * 0.92);
  col = mix(col, stone, rock);
  float rim = 1.0 - smoothstep(0.0, max(fwidth(steep) * 1.6, 0.02), abs(steep - 0.98));
  rim *= (1.0 - 0.8 * smoothstep(2.5, 7.0, uPixel)) * (1.0 - 0.85 * snow);
  col = mix(col, vec3(0.13, 0.13, 0.10), rim * 0.55 * smoothstep(0.35, 0.8, slope));

  // Beach, then roads over everything
  float beach = edge(0.5, cover.r + (n2 - 0.5) * 0.3) * (1.0 - rock);
  vec3 sandy = mix(vec3(0.84, 0.73, 0.50), vec3(0.93, 0.84, 0.62), edge(0.45, tone));
  sandy = mix(sandy * vec3(0.78, 0.76, 0.72), sandy, edge(26.0, inland));
  col = mix(col, sandy, beach);

  float track = shape.a + (n2 - 0.5) * 12.0 + (n3 - 0.5) * 6.0;
  vec3 dirt = mix(vec3(0.72, 0.60, 0.39), vec3(0.83, 0.73, 0.51), edge(0.42, n3 * 0.5 + n2 * 0.5));
  dirt = mix(dirt, vec3(0.80, 0.80, 0.80), snow * 0.5);
  col = mix(col, vec3(0.38, 0.32, 0.19), (1.0 - edge(26.0, track)) * 0.85);
  col = mix(col, dirt, 1.0 - edge(21.0, track));

  // Light and shade in broad planes
  float shade = smoothstep(0.12, 0.62, lit);
  col *= mix(vec3(0.70, 0.75, 0.85), vec3(1.05, 1.03, 0.98), mix(shade, edge(0.36, lit + (n2 - 0.5) * 0.1), 0.55));
  // Ink where the ground turns away from the eye, and along the shore
  float facing = (1.0 - grad.y) / sqrt(1.0 + slope * slope);
  col = mix(col, vec3(0.13, 0.13, 0.11), (1.0 - smoothstep(0.02, 0.16, facing)) * 0.8);
  col = mix(vec3(0.16, 0.17, 0.14), col, edge(max(3.0, uPixel * 1.2), inland));
  // Distance haze
  col = mix(col, vec3(0.70, 0.83, 0.88), (1.0 - smoothstep(1650.0, 7500.0, p.y)) * 0.22);
  float alpha = edge(0.0, inland);
  outColor = vec4(col * alpha, alpha);
}`;

export const TILE_VERTEX_SHADER = `#version 300 es
in vec2 aCorner;
uniform vec4 uToClip;
uniform vec3 uTile;  // left, top, side
out vec2 vUv;
out vec2 vPos;
void main() {
  vec2 at = aCorner * 0.5 + 0.5;
  vUv = vec2(at.x, 1.0 - at.y);
  vPos = uTile.xy + at * uTile.z;
  gl_Position = vec4(vPos * uToClip.xy + uToClip.zw, 0.0, 1.0);
}`;

export const TILE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vPos;
uniform sampler2D uGround;
uniform float uTime;
out vec4 outColor;
${NOISE_GLSL}
void main() {
  outColor = texture(uGround, vUv);
  // Cloud shadows drift over
  float cloud = noise(vPos * 0.0011 + vec2(uTime * 0.011, uTime * 0.004)) * 0.7 + noise(vPos * 0.0034 + vec2(uTime * 0.017, 4.0)) * 0.3;
  outColor.rgb *= 1.0 - 0.17 * smoothstep(0.55, 0.68, cloud);
}`;

export const SPRITE_VERTEX_SHADER = `#version 300 es
in vec2 aCorner;   // 0..1, y down
in vec4 aPlace;    // left, top, width, height in the world
in vec4 aSource;   // u, v, width, height in the atlas (negative width = mirrored)
uniform vec4 uToClip;
out vec2 vUv;
void main() {
  vUv = aSource.xy + aCorner * aSource.zw;
  gl_Position = vec4((aPlace.xy + aCorner * aPlace.zw) * uToClip.xy + uToClip.zw, 0.0, 1.0);
}`;

export const SPRITE_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uAtlas;
out vec4 outColor;
void main() {
  outColor = texture(uAtlas, vUv, -0.6);
  if (outColor.a < 0.01) discard;
}`;
