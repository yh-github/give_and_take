# Ninja Garden Eye-Overlay Alignment & Verification Plan

> **Purpose**: Self-contained implementation and testing plan for a fresh agent to audit, fix, visually verify, and add regression guards so every eye overlay in Ninja Garden aligns accurately with the drawn eyes across all poses, facing directions, zoom levels, and device sizes (phone & laptop) — while cleanly separating **eye anchoring** from **eye rendering** so alternate styles (such as cartoonish googly eyes) plug in with minimal changes to core code.

---

## 1. Current Architecture, Root Causes & Codebase Bugs

Eye glares in Ninja Garden are **not** per-image masks — they are SVG overlays (`SharedEyeSlitsSVG` in `src/levels/ninja_garden/sprites.tsx`) positioned inside a sibling `div` sitting above the darkness veil (`zIndex: 204`).

Six issues make alignment fragile or block clean style extensions today:

1. **Container-vs-Image Aspect Ratio Mismatch (`object-contain` letterboxing)**
   - Every sprite `<img>` uses `object-contain` inside a CSS container (`spriteSize x spriteSize` square for ninjas, `12.2cqw x 9.2cqw` for buffaloes, `7.6cqw x 6.4cqw` / `7.2cqw x 8.4cqw` for perched critters).
   - Because almost none of the PNGs match their container's aspect ratio (e.g., `ninja_crouch_shadow.png` is `325x480` = `0.677` inside a `1:1` square box; `owl_perch.png` is `180x257` = `0.700` inside `7.2x8.4` = `0.857`), transparent letterbox bars appear on the sides or top/bottom.
   - Placing `SharedEyeSlitsSVG` by raw container percentages (`left: X%, top: Y%`) couples eye alignment to the container ratio and breaks whenever a box size or PNG crop changes.
2. **Closed-Eye Artwork vs. Open-Eye Glint (`water_buffalo.png`)**
   - `public/sprites/water_buffalo.png` (`417x313`) currently paints the buffalo with a **closed sleeping eyelid**, yet `src/levels/ninja_garden/components.tsx` overlays an open glowing `side_single` eye slit at `left: 68.5%, top: 37.2%`. This requires a product decision with the user (keep buffaloes sleeping and disable buffalo eye overlays, keep a subtle curved reflection along the closed/half-open lid, or edit/regenerate an alert open-eye variant).
3. **Scale, Transform & Mirroring Coupling**
   - Ninjas apply `translate(-50%, -68%) translate(slideXPct%, slideYPct%) rotate(rotationDeg) scaleX(dirX)` on both the visual `<img>` box (`components.tsx` L518–L550) and the sibling eye container (`components.tsx` L552–L592). `scaleVar = 0.96 + (ninjaIndex % 3) * 0.03` scales `spriteSize` (`pose.ts` L137), while `eyeWidthCqw` currently uses an unscaled constant.
   - Critters apply `translate(-50%, -50%) scaleX(facing) scale(hopScale) rotate(hopTilt)` (`components.tsx` L874 & L902) — note `scaleX` comes **before** `rotate`, opposite to ninjas where `rotate` comes **before** `scaleX`.
   - Mirroring the eye overlay via CSS `scaleX(-1)` works adequately for symmetric slits, but breaks directional eye features (e.g., googly-eye pupil gaze toward the hero, gravity droop, and consistent top-left specular catchlights).
4. **Transition Desync Bug (Mid-Peek Detachment)**
   - In `components.tsx`, the ninja body wrapper (`L530`) has `transition-[transform,opacity] duration-200 ease-out`, whereas the sibling eye overlay wrapper (`L553`) has **no CSS transition**. When a ninja peeks out or ducks back in, the eyes snap instantaneously while the sprite body lags 200ms behind.
5. **Critter Moving-Frame Box Mismatch**
   - `components.tsx` (`L855–L856`) keeps the frog eye overlay box at `7.6cqw × 6.4cqw` even when `CritterSpriteSVG` (`sprites.tsx` L696–L697) switches `frog_leap` to `9.8cqw × 8.2cqw`. Today this is masked only because `blinkOn` is gated on `!isMoving` (`L846`), but it will visibly desync if any eye style remains visible while moving.
6. **Style Coupling & Single-Centroid Rigidity**
   - `SharedEyeSlitsSVG` hardcodes a single `viewBox="0 0 28 11"` (or `16 10`) with fixed inter-eye ratios and is called directly in 3 places (`components.tsx` L412, L567, L910).
   - `components.tsx` collapses visibility into a single `opacity` number before calling the SVG (`eyeOpacity = !blinkOn || inDirectBeam ? 0 : ...`), hiding whether the entity is lit, blinking, moving, or in darkness. An alternate renderer (like googly eyes that stay visible on lit bodies) cannot make style-appropriate visibility decisions from `opacity` alone.

---

## 2. Inventory of All Eye-Overlay Sprites & Current Anchors

All PNGs live in `public/sprites/`. Dimensions below were read directly from PNG headers on disk:

| Sprite File | Native Size (`W×H`) | Native Aspect | Container Box | Current Anchor (`left`, `top`) | Profile / Angle / Width | Where Defined |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ninja_edge_peek.png` | `394×435` | `0.906` | `10.2*scaleVar` square | `75.9%`, `37.2%` | `three_quarter`, `-8°`, `2.15cqw` | `src/levels/ninja_garden/pose.ts` |
| `ninja_peek_over.png` | `512×512` | `1.000` | `9.0*scaleVar` (or `9.4`) square | `49.9%`, `58.5%` | `front`, `0°`, `2.85–3.0cqw` | `src/levels/ninja_garden/pose.ts` |
| `ninja_crouch_shadow.png` | `325×480` | `0.677` | `8.6–9.4` square | `62.7%`, `37.3%` | `three_quarter`, `-2°`, `2.0–2.1cqw` | `src/levels/ninja_garden/pose.ts` |
| `ninja_canopy_perch.png` | `406×480` | `0.846` | `8.8*scaleVar` square | `65.0%`, `37.5%` | `three_quarter`, `-2°`, `2.1cqw` | `src/levels/ninja_garden/pose.ts` |
| `ninja_statue_mimic.png` | `333×458` | `0.727` | `11.0` square | `49.8%`, `31.9%` | `front`, `0°`, `2.25cqw` | `src/levels/ninja_garden/pose.ts` |
| `ninja_revealed.png` | `371×468` | `0.793` | `10.2–10.6` square | `62%`, `40%` | `three_quarter`, `0°`, `2.6cqw` | `src/levels/ninja_garden/pose.ts` |
| `water_buffalo.png` | `417×313` | `1.332` | `12.2cqw × 9.2cqw` | `68.5%`, `37.2%` | `side_single`, `0°`, `1.55cqw` | `src/levels/ninja_garden/components.tsx` |
| `frog_idle.png` | `231×184` | `1.255` | `7.6cqw × 6.4cqw` | `66.2%`, `18.1%` | `side_single`, `0°`, `1.3cqw` | `src/levels/ninja_garden/components.tsx` |
| `owl_perch.png` | `180×257` | `0.700` | `7.2cqw × 8.4cqw` | `74.2%`, `18.1%` | `three_quarter`, `0°`, `1.45cqw` | `src/levels/ninja_garden/components.tsx` |

*(Note: `hidden`/`ducked` ninja states in `pose.ts` L120 set `bodyOpacity: 0`, and `components.tsx` L501–L503 forces `rawGlint = 0` whenever `pose.bodyOpacity <= 0.05`, so no disembodied eye glints render in `ducked`/`hidden` states today. Moving critter frames `frog_leap.png` `382×299`, `frog_land.png` `262×181`, `owl_flap_up.png` `255×365`, `owl_flap_mid.png` `309×333`, and `owl_glide.png` `402×203` suppress `blinkOn` while `!isMoving` is false in `components.tsx` L846.)*

**Optional future expansion scope (for googly-eye mode):** If cartoonish googly eyes are later wanted on non-hiding states as well (`ninja_walk_1.png`, `ninja_walk_2.png`, `ninja_meditating.png`, `ninja_surrender_bow.png`, plus moving frog/owl frames), the per-socket architecture below lets them opt in simply by adding entries to `eyeAnchors.ts` and dropping `<SpriteEyeOverlay>` into those sprite containers.

---

## 3. Target Architecture: Per-Socket Anchoring + Pluggable Eye Renderers

Separate the system into three clean layers so **anchoring math never depends on eye style**, and **adding a new eye style touches zero alignment or entity-loop code**:

### Layer 1 — Pure Anchor Registry & Contain-Rect Math (`src/levels/ninja_garden/eyeAnchors.ts`)
1. **Per-eye socket schema** (stored in normalized `0..1` PNG pixel space, never container space):
   ```ts
   export interface EyeSocketNorm {
     cx: number;       // normalized 0..1 of PNG width
     cy: number;       // normalized 0..1 of PNG height
     rx: number;       // eye half-width relative to PNG width
     ry: number;       // eye half-height relative to PNG height
     tiltDeg?: number; // optional per-eye tilt in PNG space
     depth?: 'near' | 'far' | 'center';
   }

   export interface SpriteEyeAnchorSpec {
     spriteFile: string;   // e.g. 'ninja_edge_peek.png'
     nativeWidth: number;
     nativeHeight: number;
     eyes: readonly EyeSocketNorm[];
     enabled?: boolean;    // allows clean toggle for closed-eye art (e.g. water_buffalo)
   }
   ```
   - Why per-eye sockets instead of a single center + `profile`? Every sprite has its own inter-pupillary gap, near/far foreshortening, and head tilt (`owl_perch.png` vs. `ninja_edge_peek.png` vs. `ninja_peek_over.png`). Explicit sockets solve both realistic glare proportions and googly-eye placement in one data structure.
2. **Pure helper `projectContainRect(nativeW, nativeH, boxW, boxH)`**:
   - Models CSS `object-fit: contain; object-position: center`:
     - If `nativeW / nativeH > boxW / boxH`: image fills width (`renderW = boxW`, `renderH = boxW * nativeH / nativeW`), vertical offset `offY = (boxH - renderH) / 2`, `offX = 0`.
     - Else: image fills height (`renderH = boxH`, `renderW = boxH * nativeW / nativeH`), horizontal offset `offX = (boxW - renderW) / 2`, `offY = 0`.
   - Returns `{ leftPct, topPct, widthPct, heightPct }` relative to `(boxW, boxH)`.
3. **Pure helper `resolveProjectedEyes(spec, flipX)`**:
   - Converts normalized sockets into `0..nativeW × 0..nativeH` SVG coordinate space.
   - When `flipX` is true, mirrors **mathematically in SVG space**: `cx = nativeW - cx`, `tiltDeg = -(tiltDeg ?? 0)`.
   - **No CSS `scaleX(-1)` on the eye overlay**: Because the outer box no longer needs `scaleX(-1)` on the eye layer (or cancels it cleanly), directional features in alternate renderers (googly-eye pupil gaze, gravity droop, top-left specular shine) stay upright and face the right direction.

### Layer 2 — Unified Overlay & Semantic Visibility Contract (`src/levels/ninja_garden/eyeOverlays.tsx`)
1. **Semantic visibility state** (replaces pre-collapsed `opacity`):
   ```ts
   export type EyeStyleId = 'glint' | 'googly';

   export interface EyeVisibilityState {
     glintStrength: number;          // 0..1 raycast/dark-adaptation glint visibility
     bodyOpacity: number;            // 0..1 sprite body opacity
     isLit: boolean;                 // true if in brazier/sweep/lightning
     isBlinking: boolean;            // true during periodic blink/glint pulse
     isMoving?: boolean;
     tint: ReflectionLightTint | null;
     lookDir?: { dx: number; dy: number }; // unit/bounded vector toward hero in world space
     phaseMs?: number;               // deterministic animation clock for subtle wobble
   }
   ```
2. **Single `<SpriteEyeOverlay>` component**:
   - Used by all three call sites in `components.tsx` (buffaloes, ninjas, critters) — replacing direct `<SharedEyeSlitsSVG>` calls.
   - Looks up `EYE_ANCHORS[spriteFile]`; if missing or `enabled === false`, returns `null`.
   - Computes `projectContainRect(spec.nativeWidth, spec.nativeHeight, boxWidthCqw, boxHeightCqw)`.
   - Renders one `<svg viewBox="0 0 ${nativeWidth} ${nativeHeight}" className="absolute pointer-events-none overflow-visible" style={ { left: `${leftPct}%`, top: `${topPct}%`, width: `${widthPct}%`, height: `${heightPct}%` } }>` and delegates the inner SVG nodes to `EYE_STYLE_RENDERERS[eyeStyle](projectedEyes, spec, state)`.
3. **Clean up `pose.ts`, `sprites.tsx`, and `components.tsx`**:
   - Strip `eyeLeftPct`, `eyeTopPct`, `eyeAngleDeg`, `eyeWidthCqw`, `eyeProfile` out of `NinjaVisualPose` in `pose.ts` (expose `spriteFile` + numeric `spriteSizeCqw` alongside `spriteSize`).
   - Unify critter frame box sizes via a shared `CRITTER_FRAME_SPECS` map used by both `CritterSpriteSVG` and `NinjaGardenOverlay` (fixing the `frog_leap` box mismatch).
   - Add `transition-[transform,opacity] duration-200 ease-out` to the ninja eye wrapper (`components.tsx` L553) to eliminate the 200ms mid-peek detachment bug.
   - Standardize transform composition when `flipX` is handled via `resolveProjectedEyes` instead of CSS `scaleX(-1)`:
     - Because `rotate(rotDeg) scaleX(-1)` mirrors `(x, y)` horizontally first and rotates by `rotDeg` second, mirroring `cx` and `tiltDeg` inside the SVG (`resolveProjectedEyes`) and applying `rotate(rotDeg)` *without* `scaleX(-1)` on the eye wrapper produces the **exact same 2D screen coordinates** as the sprite body.
     - For critters (`components.tsx` L874 & L902), `scaleX(facing) scale(hopScale) rotate(hopTilt)` currently puts `scaleX` *outer-most* (which also flips the sign of `hopTilt`). Standardize critters to `rotate(hopTilt) scale(hopScale) scaleX(facing)` on the body wrapper and `rotate(hopTilt) scale(hopScale)` on the eye wrapper (with `flipX = facing === -1`), matching ninjas cleanly and verified by unit test.

### Layer 3 — Pluggable Eye Style Renderers (`EYE_STYLE_RENDERERS`)
- **`glint` (`GlintEyeRenderer`)**:
  - Renders the existing soft tapetum aura + tapered almond slit + white catchlight inside each projected socket, scaled to `socket.rx` / `socket.ry` and rotated by `socket.tiltDeg`.
  - Strictly gates visibility on `state.glintStrength` (`<= 0.02` → `null`), preserving exact existing stealth gameplay.
- **`googly` (`GooglyEyeRenderer` — drop-in extension contract)**:
  - Adding googly eyes requires **zero changes** to `eyeAnchors.ts`, `pose.ts`, `projectContainRect`, or the entity loops — just one ~40-line SVG renderer function registered in `EYE_STYLE_RENDERERS` plus a visual preference toggle.
  - **Gameplay fairness rule**: In darkness (`!state.isLit`), googly eyes still gate visibility on `state.glintStrength` (or `bodyOpacity > 0.05 && glintStrength > 0.02`) so googly mode never acts as a wallhack/cheat that reveals hidden ninjas in pitch black; when directly illuminated (`state.isLit`), the renderer can choose to keep googly eyes rendered on top of the lit body.
  - **Cartoon legibility scaling**: Scales socket radius by a cartoon multiplier (e.g., `~1.45×–1.65×`), clamped to `< 48%` of the inter-socket distance so two neighboring eyeballs never collide or swallow the face.

---

## 4. Phone & Laptop Design Constraints

Ninja Garden renders inside a responsive container (`src/components/GameInstance.tsx` L5941–L5984):
- **Phone (`< sm`)**: Full-bleed viewport (`w-full h-[100dvh]`), typically `360–430px` CSS width (`1cqw ≈ 3.6–4.3px`).
- **Laptop (`>= sm`)**: Centered phone-aspect frame (`sm:aspect-[9/19.5] sm:max-w-[45dvh]`), typically `340–430px` CSS width, also using `containerType: 'inline-size'` (`cqw`).
- Both platforms support **pinch / wheel zoom** (`zoom-transform` CSS scale) and **high-DPI (`2×–3×` DPR)** rendering.

Design rules that ensure the system works smoothly on both phone and laptop:

1. **Small-Screen Pixel Budget & Vector Crispness**
   - At `360–430px` board width and `1×` zoom, an entire eye pair (`~1.5–2.8cqw`) is only **`5–12 CSS px` wide** (each eye is `~2–5px` across), though pinch-zoom and `2×–3×` mobile DPR make details much sharper.
   - Using vector SVG (`viewBox="0 0 nativeW nativeH"`) keeps both glints and cartoon googly eyes razor-sharp at every DPR and zoom level.
   - For any cartoon/googly style, use slightly oversized sockets (within the inter-eye clamp) and a high-contrast dark outer rim + bright sclera + bold pupil so eyes still read unmistakably at `360px` phone width.
2. **Touch vs. Mouse Input Parity (No Hover / No Gyro Permission)**
   - Phones have no continuous hover/`mousemove` cursor, and `DeviceMotionEvent` requires intrusive iOS Safari permission prompts.
   - Drive optional googly-eye pupil gaze (`lookDir`) from **world-space `(entityPos -> heroPos)`** already computed in `NinjaGardenOverlay` (works identically on phone touch-tap and laptop mouse/keyboard), combined with deterministic micro-wobble from existing `animNow` / `peekProgress` / `hopTilt` (zero extra `requestAnimationFrame` loops).
3. **Mobile GPU & Safari WebKit Performance**
   - Avoid per-entity SVG `<filter><feGaussianBlur>` inside `SharedEyeSlitsSVG` / `SpriteEyeOverlay` — SVG filters allocate offscreen rasterization buffers per element, risk bounding-box clipping on overflow, and can stutter on mobile Safari/Chrome when 10+ ninjas, critters, and buffaloes animate simultaneously.
   - Use lightweight layered SVG primitives (`<ellipse>`, `<path>`, `<circle>` with opacity) and test glow/contrast directly on mobile-sized renders.
4. **Touch Ergonomics & Preference Storage**
   - Keep `SpriteEyeOverlay` strictly `pointer-events-none` at `zIndex: 204` beneath clickable/tappable entity hitboxes (`zIndex: 205`) so enlarged cartoon eyes never intercept phone taps.
   - Store any future eye-style setting (`'glint' | 'googly'`) as a client visual/accessibility preference (`localStorage`, separate from seeded `NinjaGardenSettings` puzzle presets), toggled via a touch-friendly (`>= 36–44px` hit target) control accessible on both phone and laptop.

---

## 5. Step-by-Step Execution & Testing Workflow

### Step A: Build Visual Contact-Sheet Verification Harness (`scripts/verify_eye_glare_alignment.mjs`)
Before changing any coordinates, write a standalone Node + Puppeteer script (running against Vite dev/preview on an isolated port) that renders every sprite from Section 2:
- **Sheet 1 — High-Zoom Alignment & Mirror Audit**:
  - Renders each sprite in its **exact in-game box proportions**, both `flipX = false` and `flipX = true`, on two backgrounds:
    1. Dimmed sprite + 1px magenta/cyan pixel crosshairs and socket ellipses at projected `(cx, cy, rx, ry)` + bright eye overlay (`opacity: 1`) to verify direct alignment with painted eye pixels.
    2. Pitch-dark background (`opacity: 0.26` silhouette, `amber` & `moon` tint examples) showing real gameplay readability.
  - Supports an optional style preview flag (e.g., `--style=glint|googly|both`) so both realistic glints and future cartoon eyes can be verified on the same harness.
- **Sheet 2 — Phone & Laptop Scale Legibility Strip**:
  - Renders sample sprites at realistic **`375px` phone width**, **`430px` laptop-frame width**, and **`2×` zoomed** viewport scales to verify visual clarity and proportions on both devices.
- Captures high-resolution PNG contact sheets (e.g. `test_output_eye_glare_sheet.png`, kept out of git and deleted before commit) and inspect them visually with `read_file`.

### Step B: Inspect Artwork & Measure Exact Per-Socket Coordinates
- Use Node pixel inspection / zoomed PNG crops (and `read_file` on zoomed sprite crops) to measure the true per-eye `(cx, cy, rx, ry, tiltDeg)` on **each PNG** listed in Section 2.
- **Check with the user** on:
  1. `water_buffalo.png` (whose eyes are painted shut): show the closeup and confirm whether to disable buffalo eye overlays (`enabled: false`), render a subtle curved lid reflection, or edit/regenerate `water_buffalo.png` with open eyes.
  2. Scope for any future googly-eye option (nocturnal hiding/perched overlays only vs. also walking/meditating/surrendering/moving sprites).

### Step C: Implement `eyeAnchors.ts` + `eyeOverlays.tsx` + Automated Fast Vitest Guards
1. Implement `src/levels/ninja_garden/eyeAnchors.ts` and `src/levels/ninja_garden/eyeOverlays.tsx`.
2. Wire `pose.ts`, `sprites.tsx`, and `components.tsx` (removing legacy percentage/width fields from `pose.ts`, fixing the ninja sibling transition desync, unifying `CRITTER_FRAME_SPECS`, and standardizing transform order).
3. Add fast unit checks in `tests/ninja_garden.test.js` (keeping total `npm test` runtime `< 9s`):
   - **PNG Dimension Lock**: Parse bytes `16..24` (`IHDR`) of every sprite file in `public/sprites/` listed in `eyeAnchors.ts` and assert `nativeWidth` & `nativeHeight` match disk exactly.
   - **Per-Socket Alpha Silhouette & Bounds Check**: Decode PNG pixel data (`zlib.inflateSync` on `IDAT`) to verify every eye socket center lands inside the non-transparent character head region (`alpha > 128`, not in transparent padding) and within `[5%..95%]` of its rendered container under both `flipX = false` and `flipX = true`.
   - **Contain-Rect & Mirror Invariance Tests**: Verify `projectContainRect` and `resolveProjectedEyes` map normalized sockets identically across square (`10×10`) and rectangular (`12.2×9.2`) boxes, scale proportionally with `scaleVar`, and match `rotate · scaleX(-1)` matrix symmetry.
   - **Pluggable Renderer & Stealth Fairness Contract**: Verify a custom/alternate renderer registered in `EYE_STYLE_RENDERERS` receives projected per-socket coordinates and respects `glintStrength === 0` in unlit darkness (no stealth-cheat leak).

### Step D: Re-verify Contact Sheets, Full Tests, Build, Commit & Push
1. Re-run `scripts/verify_eye_glare_alignment.mjs` and inspect both the high-zoom and phone/laptop contact sheet PNGs via `read_file` to confirm pixel-accurate alignment on **every single sprite**, left-facing and right-facing.
2. Delete temporary contact-sheet output PNGs (confirm with user whether to keep `scripts/verify_eye_glare_alignment.mjs` as a maintainer script; `AGENTS.md` requires committing cleanly without leftover test output artifacts).
3. Run `rm -rf node_modules/.vite && npm test -- --maxWorkers=2` (`< 9s`) and `npx vitest run tests/ninja_garden_ui.full.test.jsx --fileParallelism=false --maxWorkers=1`.
4. Rebuild `dist/` (`node --no-maglev ./node_modules/vite/bin/vite.js build`) and commit & push per `AGENTS.md`.
