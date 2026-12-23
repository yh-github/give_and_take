import { NOISE_GLSL } from './noiseTexture.ts';

/** Vertices across the ribbon. Extra columns keep across-river interpolation smooth on bends. */
export const RIBBON_COLUMNS = 25;
/** How far the ribbon reaches past the waterline, in world units. Must cover the tallest bank. */
export const BANK_REACH = 64;
export const MAX_ROCKS = 16;

export const RIVER_VERTEX_SHADER = `#version 300 es
in vec2 aPos;
in vec4 aFlow;   // signed distance from centre, half-width, drift, distance downstream
in vec4 aShape;  // tangent xy, bend, rapid
in vec4 aFall;   // on a falling face (0/1), distance below the lip, height of the face, total descent
in vec2 aNear;   // nearness to the next lip, churn from the last drop
uniform vec4 uToClip; // world to clip space: scale xy, offset zw
out vec2 vPos;
out vec4 vFlow;
out vec4 vShape;
out vec4 vFall;
out vec2 vNear;
void main() {
  vPos = aPos;
  vFlow = aFlow;
  vShape = aShape;
  vFall = aFall;
  vNear = aNear;
  // On tight bends the ribbon folds over itself; depth lets the part nearest the centre line win.
  float depth = clamp(abs(aFlow.x) / 400.0, 0.0, 1.0);
  gl_Position = vec4(aPos * uToClip.xy + uToClip.zw, depth, 1.0);
}`;

const fragmentShader = (define: string) => `#version 300 es
${define}
precision highp float;
precision highp int;
in vec2 vPos;
in vec4 vFlow;
in vec4 vShape;
in vec4 vFall;
in vec2 vNear;
uniform float uTime;
uniform float uPace;
uniform float uMeanHalf;
uniform int uPart;       // 0 everything, 1 banks only, 2 water only
uniform vec3 uRocks[${MAX_ROCKS}];
uniform int uRockCount;
out vec4 outColor;

${NOISE_GLSL}
// A step whose edge is always about one pixel wide
float edge(float at, float v) {
  float w = max(fwidth(v), 1e-4);
  return smoothstep(at - w, at + w, v);
}

// Moving fields: x = broad swell, y = fine glint lines, z = foam clumps
vec3 fields(vec2 p, float seed) {
  p.y += seed * 37.0;
  float warp = noise(p * vec2(0.018, 0.05)) - 0.5;
  vec2 q = p + vec2(0.0, warp * 16.0);
  float swell = noise(q * vec2(0.016, 0.055) + 11.0);
  float glint = noise(q * vec2(0.022, 0.15) + 47.0);
  float foam = noise(q * vec2(0.055, 0.12) + 83.0) * 0.62 + noise(q * vec2(0.14, 0.27) + 131.0) * 0.38;
  return vec3(swell, glint, foam);
}

#ifdef NETWORK
uniform sampler2D uWater; // distance to the bank, current xy, half-width
uniform sampler2D uPlace; // distance out to sea, rapid, lean of the deep channel, churn under drops
uniform vec4 uField;      // left, top, width, height of both
uniform float uDatum;     // height fallen before this arm begins
uniform float uLength;    // of this arm
// The same three fields, drawn out along any current by sampling up and down the stream
vec3 currents(vec2 p, vec2 dir, float seed) {
  p.y += seed * 37.0;
  vec2 across = vec2(-dir.y, dir.x);
  p += across * (noise(p * 0.03) - 0.5) * 12.0;
  float swell = 0.0, glint = 0.0, foam = 0.0;
  for (int k = -2; k <= 2; k++) {
    float at = float(k);
    glint += noise((p + dir * at * 10.0) * 0.115 + 47.0);
    if (k > -2 && k < 2) {
      swell += noise((p + dir * at * 26.0) * 0.042 + 11.0);
      foam += noise((p + dir * at * 7.0) * 0.115 + 83.0);
    }
  }
  float drops = noise(p * 0.26 + 131.0);
  return (vec3(swell / 3.0, glint / 5.0, foam / 3.0 * 0.62 + drops * 0.38) - 0.5) * vec3(1.6, 1.9, 1.3) + 0.5;
}
#endif

const vec3 FOAM = vec3(0.95, 0.985, 0.97);

// Water in the air. Streaks speed up and stretch as they fall.
vec3 fallingWater(float lateral, float fallen, float height, float shore) {
  float down = sqrt(fallen + 8.0) * 14.0 - uTime * 95.0;
  float wander = (noise(vec2(lateral * 0.05, down * 0.012)) - 0.5) * 10.0;
  float x = lateral + wander;
  float streak = noise(vec2(x * 0.17, down * 0.045)) * 0.6 + noise(vec2(x * 0.42 + 40.0, down * 0.075)) * 0.4;
  float up = fallen / height;
  float tone = streak + up * 0.16;
  vec3 col = vec3(0.13, 0.46, 0.58);
  col = mix(col, vec3(0.25, 0.65, 0.71), edge(0.36, tone));
  col = mix(col, vec3(0.56, 0.85, 0.85), edge(0.52, tone));
  col = mix(col, FOAM, edge(0.66, tone));
  // Here and there the sheet parts over a rock in the ledge
  float gap = noise(vec2(lateral * 0.075 + height, 3.5)) - 0.10 * abs(up - 0.45);
  float rock = edge(0.74, gap) * edge(2.5, fallen);
  vec3 stone = mix(vec3(0.20, 0.23, 0.23), vec3(0.36, 0.37, 0.34), edge(0.5, noise(vec2(lateral * 0.12, fallen * 0.1))));
  col = mix(col, stone, rock * 0.9);
  // Light catches the curl at the lip; everything is white where it lands
  col = mix(col, vec3(0.80, 0.95, 0.94), 1.0 - edge(2.6, fallen));
  float landing = smoothstep(height - 6.0 - height * 0.18, height, fallen);
  col = mix(col, FOAM, edge(1.0 - landing, noise(vec2(lateral * 0.16, uTime * 2.6)) * 0.7 + streak * 0.3));
  return mix(vec3(0.10, 0.15, 0.17), col, edge(2.2, shore));
}

void main() {
  // The river as if it were flat: patterns that belong to the ground carry on unbroken across a drop
#ifdef NETWORK
  vec2 ground = vPos - vec2(0.0, vFall.w + uDatum);
  vec2 uv = (vPos - uField.xy) / uField.zw;
  vec4 body = texture(uWater, uv);
  vec4 place = texture(uPlace, uv);
  // 0 on brooks too narrow for the grid, until they are well inside the water they feed
  float shared = smoothstep(9.0, 15.0, body.w) * mix(smoothstep(-2.0, 10.0, body.x), 1.0, smoothstep(9.0, 15.0, vFlow.y));
#else
  vec2 ground = vPos - vec2(0.0, vFall.w);
#endif
  float lip = vNear.x;
  float plunge = vNear.y;
#ifdef NETWORK
  plunge = mix(plunge, place.w, shared);
#endif
  float d = vFlow.x;
  float halfW = vFlow.y;
  vec2 along = normalize(vShape.xy);
  vec2 right = vec2(-along.y, along.x);
  float bend = vShape.z;
  float rapid = vShape.w;
  float side = d < 0.0 ? -1.0 : 1.0;

  // Fixed wobble in the bank line, so it never runs parallel to the centre
  float ragged = (noise(ground * 0.035) - 0.5) * 13.0 + (noise(ground * 0.11 + 9.0) - 0.5) * 5.0;
#ifdef NETWORK
  float size = mix(halfW, body.w, shared);
  float big = smoothstep(2.0, 40.0, size);
  float shore = max(halfW - abs(d), mix(-999.0, body.x, step(0.01, shared))) + ragged * big;
  // Brooks are uneven too, in their own measure
  shore += (noise(vPos * 0.045 + 70.0) - 0.45) * size * 1.1 * (1.0 - big);
  // A tall fall keeps its own edges where it comes down into a pond
  if (vFall.x > 0.5 && vFall.z > 200.0) {
    shore = halfW - abs(d) + ragged;
    if (shore <= 0.0 && body.x > -20.0) discard;
    shore += 12.0 * step(0.0, body.x);
  }
#else
  float big = 1.0;
  float shore = halfW - abs(d) + ragged;   // > 0 in the water
#endif
  if (uPart == 1 && shore > 0.0 || uPart == 2 && shore <= 0.0) discard;

  // The camera looks from the south: a bank on the far side shows its rock face, a near one only its lip
  float facing = clamp(-side * right.y, 0.0, 1.0);
#ifdef NETWORK
  vec2 texel = vec2(1.6) / vec2(textureSize(uWater, 0));
  vec2 inward = vec2(texture(uWater, uv + vec2(texel.x, 0.0)).x - texture(uWater, uv - vec2(texel.x, 0.0)).x,
                     texture(uWater, uv + vec2(0.0, texel.y)).x - texture(uWater, uv - vec2(0.0, texel.y)).x);
  facing = mix(facing, clamp(inward.y / max(length(inward), 0.01), 0.0, 1.0), shared);
#endif
  float face = mix(7.0, 34.0, smoothstep(0.0, 0.8, facing)) + (noise(ground * vec2(0.05, 0.02) + 5.0) - 0.5) * 9.0;
  face *= big;

  vec3 col;
  float alpha = 1.0;

  if (shore > 0.0 && vFall.x > 0.5) {
#ifdef NETWORK
    col = fallingWater(d * 0.8, vFall.y, vFall.z, shore);
#else
    col = fallingWater(d / halfW * uMeanHalf, vFall.y, vFall.z, shore);
#endif
  } else if (shore > 0.0) {
#ifdef NETWORK
    float v = clamp(1.0 - shore / max(size, 1.0), 0.0, 1.0);
    float lean = mix(bend * d / halfW, place.z, shared);
    rapid = mix(rapid, place.y, shared);
    vec2 current = mix(along, body.yz, shared);
#else
    float v = clamp(d / halfW, -1.15, 1.15);
#endif

    // Rocks: bend the flow around them (ideal flow past a cylinder), and collect their foam
    float lateral = v * uMeanHalf;
    float rockFoam = 0.0;
    float rockShade = 0.0;
    for (int i = 0; i < uRockCount; i++) {
      vec2 rel = vPos - uRocks[i].xy;
      float r = uRocks[i].z;
      float a = dot(rel, along);
      float b = dot(rel, right);
      float dist = max(length(rel), r * 0.8);
#ifdef NETWORK
      if (dist > r * 9.0) continue;
      vec2 n = rel / max(length(rel), 0.01);
      current += (current - 2.0 * dot(current, n) * n) * (r * r) / (dist * dist);
#endif
      lateral -= b * (r * r) / (dist * dist) * (uMeanHalf / halfW);
      float collar = 1.0 - smoothstep(r * 1.0, r * mix(1.25, 1.6, step(a, 0.0)), dist);
      float tail = smoothstep(-r * 0.3, r * 0.6, a) * exp(-max(a, 0.0) / (r * 3.6));
      float arm = abs(abs(b) - (r * 0.75 + max(a, 0.0) * 0.16));
      float arms = tail * (1.0 - smoothstep(0.0, r * 0.42, arm));
      float churn = tail * tail * (1.0 - smoothstep(r * 0.2, r * 0.9, abs(b))) * 0.6;
      rockFoam = max(rockFoam, max(collar * 0.95, max(arms * 0.8, churn)));
      rockShade = max(rockShade, 1.0 - smoothstep(r * 0.9, r * 1.5, length(rel - vec2(r * 0.15, r * 0.4))));
    }

    // Water by the banks lags behind the middle. That shear would wind up for ever, so run it in two
    // short overlapping cycles and cross-fade; each is invisible at the moment it resets.
    float lag = uPace * 0.55 * v * v;
#ifdef NETWORK
    float pace = length(current);
    vec2 dir = pace > 0.01 ? current / pace : along;
    // Kept within what the eye accepts: slack water still creeps, narrows do not blur
    float swift = clamp(pace * (1.15 - 0.5 * v * v) * (1.0 + 0.4 * rapid), 0.12, 1.7);
    float cycle = 0.95;
#else
    float cycle = 2.4;
#endif
#ifdef NETWORK
    float beat = uTime / cycle + noise(vPos * 0.0045);
#else
    float beat = uTime / cycle + noise(vPos * 0.009) * 2.0;
#endif
    float p0 = fract(beat);
    float p1 = fract(beat + 0.5);
    float w1 = abs(2.0 * p0 - 1.0);
    float w0 = 1.0 - w1;
#ifdef NETWORK
    vec2 run = dir * swift * uPace * cycle;
    vec3 f0 = currents(ground - run * (p0 - 0.5), dir, mod(floor(beat), 64.0));
    vec3 f1 = currents(ground - run * (p1 - 0.5), dir, mod(floor(beat + 0.5), 64.0) + 0.5);
#else
    float base = vFlow.z - uPace * uTime;
    vec3 f0 = fields(vec2(base + lag * (p0 - 0.5) * cycle, lateral), mod(floor(beat), 64.0));
    vec3 f1 = fields(vec2(base + lag * (p1 - 0.5) * cycle, lateral), mod(floor(beat + 0.5), 64.0) + 0.5);
#endif
    // Averaging two noises flattens them; restore the contrast so the surface does not pulse
    vec3 f = (f0 * w0 + f1 * w1 - 0.5) / sqrt(w0 * w0 + w1 * w1) + 0.5;

    // Depth: deepest toward the outside of a bend, shallow on the inside
#ifdef NETWORK
    float depth = (1.0 - (v * v + lean) * 0.85) * smoothstep(0.0, size * 0.6, shore);
    depth = max(depth, 0.5 * smoothstep(-40.0, 60.0, place.x) * shared);
#else
    float deepLine = v + bend * 0.5;
    float depth = (1.0 - deepLine * deepLine * 0.85) * smoothstep(0.0, halfW * 0.6, shore);
#endif
    depth += (f.x - 0.5) * 0.34;

    col = vec3(0.47, 0.80, 0.76);
    col = mix(col, vec3(0.25, 0.66, 0.71), edge(0.16, depth));
    col = mix(col, vec3(0.14, 0.51, 0.63), edge(0.42, depth));
    col = mix(col, vec3(0.09, 0.39, 0.54), edge(0.72, depth));

    // Glints: thin wandering lines, only in patches
    float ridge = 1.0 - abs(2.0 * f.y - 1.0);
    float patchy = smoothstep(0.42, 0.62, f.x);
    col = mix(col, vec3(0.70, 0.91, 0.91), edge(0.93, ridge) * patchy * 0.62);
    col = mix(col, vec3(0.07, 0.32, 0.47), edge(0.95, 1.0 - abs(2.0 * f.y - 0.62)) * (1.0 - patchy) * 0.4);

    // The far bank throws its shadow on the water
    float shade = (1.0 - smoothstep(face * 0.35, face * 0.55, shore)) * smoothstep(0.1, 0.6, facing);
    shade = max(shade, rockShade * 0.8);
    col = mix(col, col * vec3(0.52, 0.62, 0.74), shade * 0.75);

    // Foam appears where something causes it: banks, rocks, rapids and squeezed water
    float lap = 4.0 + 2.0 * sin(uTime * 1.3 + noise(vPos * 0.03) * 12.0);
    lap *= max(big, 0.12);
    float bank = 1.0 - smoothstep(lap * 0.5, lap * 2.4, shore);
#ifdef NETWORK
    float squeeze = smoothstep(1.5, 2.6, pace) * shared;
#else
    float squeeze = smoothstep(1.15, 1.7, uMeanHalf / halfW);
#endif
    float cause = max(max(bank * 0.62, rockFoam), max(rapid * 0.72, squeeze * 0.4));
    cause = max(cause, max(plunge * 0.92, lip * 0.42));
    cause = max(cause, 0.17);
    float foam = edge(1.0 - cause, f.z);
    float thin = edge(0.90 - cause, f.z);
    col = mix(col, mix(col, vec3(0.80, 0.94, 0.94), 0.45), thin * smoothstep(0.2, 0.4, cause));
    col = mix(col, FOAM, foam * 0.95);
    // Spray hanging over the landing of a tall drop
    float spray = smoothstep(0.7, 1.0, plunge) * noise(vPos * 0.05 - vec2(0.0, uTime * 0.5));
    col = mix(col, FOAM, spray * 0.7);

    // Ink line where water meets bank, like the outlines on the painted sprites
    col = mix(vec3(0.10, 0.15, 0.17), col, edge(mix(0.5, 2.2, big), shore));
#ifdef NETWORK
    // River water loses itself in the sea
    alpha = 1.0 - smoothstep(10.0, 150.0, place.x + (f.x - 0.5) * 90.0) * shared;
    // Snowmelt is thin and clear
    col = mix(mix(col, vec3(0.62, 0.84, 0.89), 0.6), col, smoothstep(3.0, 16.0, size));
#endif
  } else {
    float up = -shore / face;   // 0 at the water, 1 at the lip
#ifdef NETWORK
    float s = ground.x + ground.y * 0.7;
#else
    float s = vFlow.w;
#endif
    // Blocky rock: each column of stone has its own shade and its own ledges
    float column = noise(vec2(s * 0.045, side * 7.0));
    float ledge = noise(vec2(s * 0.05 + 30.0, up * 3.2 + column * 4.0));
    float tone = ledge * 0.6 + up * 0.45 + (noise(vPos * 0.16) - 0.5) * 0.2;
    vec3 stone = vec3(0.24, 0.25, 0.25);
    stone = mix(stone, vec3(0.36, 0.36, 0.34), edge(0.38, tone));
    stone = mix(stone, vec3(0.49, 0.48, 0.43), edge(0.64, tone));
    float crack = 1.0 - abs(2.0 * noise(vec2(s * 0.09, up * 1.4 + side * 3.0)) - 1.0);
    stone = mix(stone, vec3(0.13, 0.13, 0.13), edge(0.95, crack) * 0.75 * smoothstep(0.1, 0.5, facing));
    // Wet, dark foot
    stone = mix(stone * vec3(0.52, 0.60, 0.62), stone, edge(5.0 + 3.0 * noise(vPos * 0.07), -shore));
    // Moss spilling over the lip
    float moss = noise(vPos * 0.075 + 60.0) * 0.6 + up * 0.75;
    stone = mix(stone, vec3(0.27, 0.40, 0.16), edge(0.93, moss));
    stone = mix(stone, vec3(0.40, 0.55, 0.20), edge(1.08, moss));
    col = mix(vec3(0.10, 0.12, 0.09), stone, edge(mix(0.6, 2.4, big), shore + face));
    alpha = edge(0.0, shore + face);
#ifdef NETWORK
    // A brook has cut a groove: its sunless side lies in shadow, the other catches light
    float sunless = smoothstep(-0.3, 0.5, -side * right.x + side * right.y * 0.5);
    float wall = 5.0 + size * 0.8 + (noise(vPos * 0.06 + 20.0) - 0.5) * 8.0;
    float groove = 1.0 - smoothstep(wall * 0.55, wall, -shore);
    vec4 cut = mix(vec4(1.0, 1.0, 1.0, 0.45), vec4(0.24, 0.32, 0.50, 0.62), sunless) * vec4(1.0, 1.0, 1.0, groove);
    col = mix(cut.rgb, col, big);
    alpha = mix(cut.a, alpha, big);
#endif
  }


#ifdef NETWORK
  // At the mouth the arm runs out before the shared water does
  float left = min(halfW + ${BANK_REACH}.0 - abs(d), uLength - vFlow.w);
  alpha *= mix(1.0, smoothstep(0.0, 55.0, left), shared * smoothstep(-70.0, 0.0, place.x));
#endif
  if (alpha < 0.01) discard;
  outColor = vec4(col * alpha, alpha);
}`;

/** A river on its own. */
export const RIVER_FRAGMENT_SHADER = fragmentShader('');
/** An arm of a `RiverNetwork`: banks and current come from the network, so that arms meet without a seam. */
export const RIVER_NETWORK_FRAGMENT_SHADER = fragmentShader('#define NETWORK');
