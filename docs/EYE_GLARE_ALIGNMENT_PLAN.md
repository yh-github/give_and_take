# Ninja Garden Eye-Glare Alignment & Verification Plan

> **Purpose**: Self-contained implementation and testing plan for a fresh agent to audit, fix, visually verify, and add regression guards so every eye glint (`SharedEyeSlitsSVG`) aligns accurately with the drawn eyes in Ninja Garden sprites across all poses, facing directions, and aspect ratios.

---

## 1. Current Architecture & Why Alignment Drifts

Eye glares in Ninja Garden are **not** per-image masks — they are SVG overlays (`SharedEyeSlitsSVG` in `src/levels/ninja_garden/sprites.tsx`) positioned with hardcoded container percentages (`left: X%`, `top: Y%`) inside a sibling `div` that sits above the darkness mask (`zIndex: 204`).

Three separate issues make alignment fragile or incorrect today:

1. **Container-vs-Image Aspect Ratio Mismatch (`object-contain` letterboxing)**
   - Every sprite `<img>` uses `object-contain` inside a CSS container (`spriteSize x spriteSize` square for ninjas, `12.2cqw x 9.2cqw` for buffaloes, `7.6cqw x 6.4cqw` / `7.2cqw x 8.4cqw` for critters).
   - Because almost none of the PNGs match their container's aspect ratio (e.g., `ninja_crouch_shadow.png` is `325x480` = `0.677` inside a `1:1` square box; `owl_perch.png` is `180x257` = `0.700` inside `7.2x8.4` = `0.857`), transparent letterbox bars appear on the sides or top/bottom.
   - Placing `SharedEyeSlitsSVG` by raw container percentages (`left: X%, top: Y%`) couples eye alignment to the box ratio and breaks whenever a box size or PNG crop changes.
2. **Closed-Eye Artwork vs. Open-Eye Glint (`water_buffalo.png`)**
   - `public/sprites/water_buffalo.png` (`417x313`) currently paints the buffalo with a **closed sleeping eyelid**, yet `src/levels/ninja_garden/components.tsx` overlays an open glowing `side_single` eye slit at `left: 68.5%, top: 37.2%`. This needs a product decision with the user (either keep buffaloes sleeping and remove buffalo eye glints, or generate/edit an alert open-eye variant or subtle curved crescent reflection along the closed/half-open lid).
3. **Transform & Scale Coupling**
   - Ninjas apply `translate(-50%, -68%) translate(slideX%, slideY%) rotate(deg) scaleX(dirX)` on both the visual `<img>` box (`components.tsx` lines ~522–544) and the sibling eye container (`components.tsx` lines ~546–568), with `scaleVar = 0.96 + (ninjaIndex % 3) * 0.03` scaling `spriteSize` while `eyeWidthCqw` currently uses a fixed constant instead of scaling proportionally with `scaleVar`.
   - `WaterBuffaloSVG` wraps its `<img>` inside `<div className="relative w-[12.2cqw] h-[9.2cqw] ...">` and applies `transform: scaleX(scaleX)` on the `<img>`, while the sibling eye overlay applies `transform: translate(-50%, -50%) scaleX(buf.scaleX)` on the box — check transform origins and flip symmetry carefully.

---

## 2. Inventory of All Eye-Glare Sprites & Current Anchors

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

*(Moving frames `frog_leap.png` `382×299`, `frog_land.png` `262×181`, `owl_flap_up.png` `255×365`, `owl_flap_mid.png` `309×333`, and `owl_glide.png` `402×203` suppress `blinkOn` while `!isMoving` is false in `components.tsx` line 840, and `hidden`/`ducked` ninja states in `pose.ts` line 120 set `bodyOpacity: 0` so only the disembodied glints show in darkness at those hiding spots.)*

---

## 3. Target Architecture: Image-Space Anchor Registry + Math Conversion

1. **Create `src/levels/ninja_garden/eyeAnchors.ts`** as the single source of truth keyed by sprite filename (e.g. `ninja_edge_peek.png`), containing:
   - `nativeWidth: number`, `nativeHeight: number`
   - `eyeCenterXNorm: number`, `eyeCenterYNorm: number` (normalized `0..1` inside the **PNG pixel bounds** — measured directly on the artwork!)
   - `profile: EyePerspectiveProfile` (`'front' | 'three_quarter' | 'side_single'`)
   - `eyeWidthFracOfImgW: number` (e.g., inter-pupillary span as a fraction of the rendered image width, so resizing a box scales the eyes automatically!)
   - `angleDeg: number`
2. **Add a pure helper `projectImageAnchorToContainBox`**:
   Given `(imgXNorm, imgYNorm, nativeW, nativeH, boxW, boxH)` matching CSS `object-fit: contain; object-position: center`:
   - If `nativeW / nativeH > boxW / boxH`: image fills width (`renderW = boxW`, `renderH = boxW * nativeH / nativeW`), vertical letterbox offset `offY = (boxH - renderH) / 2`.
   - Else: image fills height (`renderH = boxH`, `renderW = boxH * nativeW / nativeH`), horizontal letterbox offset `offX = (boxW - renderW) / 2`.
   - Returns `{ leftPct, topPct, eyeWidthCqw }` relative to `(boxW, boxH)` in exact agreement with Chrome/Safari/Firefox `object-contain`.
3. **Wire `pose.ts` and `components.tsx` to `eyeAnchors.ts`** so neither file stores hand-guessed percentages or unscaled `cqw` eye widths.

---

## 4. Step-by-Step Execution & Testing Workflow

### Step A: Build Visual Contact-Sheet Verification Harness (`scripts/verify_eye_glare_alignment.mjs`)
Before changing any coordinates, write a standalone Node + Puppeteer script (running against Vite dev/preview on an isolated port) that renders every sprite from Section 2:
- Renders each sprite in its **exact in-game box proportions**, both at `scaleX(1)` and `scaleX(-1)`, on two backgrounds:
  1. Light dimmed sprite + 1px magenta/cyan crosshair at `(leftPct, topPct)` + bright `SharedEyeSlitsSVG` (`opacity: 1`) so you can compare the painted eye pixels directly against the SVG eye slits.
  2. Pitch-dark background (`opacity: 0.26` silhouette, `amber` & `moon` tint examples) showing how it reads in real gameplay.
- Captures a single high-resolution PNG contact sheet (e.g. `test_output_eye_glare_sheet.png`, kept out of git or deleted before commit).
- Inspect that PNG visually with `read_file` to identify every misaligned sprite and measure pixel offsets accurately.

### Step B: Inspect Artwork & Measure Exact Pixel Eye Coordinates
- Use either Node pixel inspection / zoomed PNG crops (or `read_file` on zoomed sprite crops) to measure the true `(eyeCenterXNorm, eyeCenterYNorm, eyeSpanPx, eyeAngleDeg)` on **each PNG** listed in Section 2.
- **Check with the user** on `water_buffalo.png`: show the closeup of `water_buffalo.png` (whose eyes are painted shut) and confirm whether to:
  - Disable `SharedEyeSlitsSVG` for buffaloes, OR
  - Keep a subtle warm rim/lash gleam on the closed eye contour, OR
  - Edit/regenerate `water_buffalo.png` with open eyes.
- Also check `frog_idle.png`, `owl_perch.png`, and each ninja pose closely — pay special attention to asymmetric 3/4 poses (`ninja_edge_peek.png`, `ninja_crouch_shadow.png`, `ninja_canopy_perch.png`, `ninja_revealed.png`, `owl_perch.png`) to ensure the spacing between near eye and far eye inside `SharedEyeSlitsSVG`'s `viewBox="0 0 28 11"` matches the sprite's actual inter-pupillary distance!
  - Note: if different 3/4 sprites have noticeably different inter-eye gaps relative to eye height, consider adding an optional `eyeSpacingScale` prop or per-pose viewBox width rather than forcing one `28x11` SVG geometry onto every character.

### Step C: Refactor to `eyeAnchors.ts` + Automated Fast Vitest Guards
1. Implement `src/levels/ninja_garden/eyeAnchors.ts` and wire `pose.ts` + `components.tsx`.
2. Add fast unit checks in `tests/ninja_garden.test.js` (`npm test` must stay `< 9s`):
   - **PNG Dimension Lock**: Parse bytes `16..24` (`IHDR`) of every sprite file in `public/sprites/` listed in `eyeAnchors.ts` and assert `nativeWidth` & `nativeHeight` match disk exactly. (If anyone regenerates an image later, CI catches dimension/aspect drift immediately!)
   - **Alpha Silhouette & Edge Check**: Decode PNG pixel data (or scan edge opacity around the eye anchor using `zlib.inflateSync` on IDAT or lightweight PNG helper) in test setup or pure check to verify every mapped eye anchor lands well inside the non-transparent character head region (`alpha > 128`, not in transparent padding/margin) and within `[5%..95%]` of its rendered container under both `scaleX(1)` and `scaleX(-1)`.
   - **Scale Invariance Test**: Verify `projectImageAnchorToContainBox` maps the same normalized image point to identical visual pixel positions across square (`10x10`) and rectangular (`12.2x9.2`) container boxes.

### Step D: Re-verify Contact Sheet, Full Tests, Build, Commit & Push
1. Re-run `scripts/verify_eye_glare_alignment.mjs` and inspect the new contact sheet PNG via `read_file` to confirm pixel-accurate alignment on **every single sprite**, left-facing and right-facing.
2. Delete temporary contact-sheet output PNG (decide with user whether to keep `scripts/verify_eye_glare_alignment.mjs` as a reusable maintainer tool; remember `AGENTS.md` requires committing cleanly without leftover artifacts).
3. Run `rm -rf node_modules/.vite && npm test -- --maxWorkers=2` (`< 9s`) and `npx vitest run tests/ninja_garden_ui.full.test.jsx --fileParallelism=false --maxWorkers=1`.
4. Rebuild `dist/` (`node --no-maglev ./node_modules/vite/bin/vite.js build`) and commit & push per `AGENTS.md`.
