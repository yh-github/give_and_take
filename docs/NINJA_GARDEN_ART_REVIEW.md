# Ninja Stone Garden — Ninja & Plant Life Art Review

**Scope:** Current inventory, sprite quality, animation mechanics, light/shadow interaction, and alignment status across **Ninja characters** and **Plant life** in *Ninja Stone Garden* (`src/levels/ninja_garden/`).

---

## 1. Ninja Art & Animation Status

All active ninja sprites live in `public/sprites/` and are mapped in [pose.ts](file:///home/yoavh/code/antigravity/give_and_take/src/levels/ninja_garden/pose.ts), [sprites.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/levels/ninja_garden/sprites.tsx), and [components.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/levels/ninja_garden/components.tsx).

### 1.1 Ninja Sprite Inventory

| Sprite File | Dimensions | Usage / Hiding Method | Status & Notes |
| :--- | :--- | :--- | :--- |
| [ninja_revealed.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_revealed.png) | `371×468` RGBA | Smoke step-out (`stepping_out`), exposed light state, registry icon | **Good.** Bold-ink cel-shaded chibi proportions (`~2.5` heads tall) matching `miner.png`. |
| [ninja_surrender_bow.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_surrender_bow.png) | `318×480` RGBA | Surrender trade offer (`bowing_offer`) | **Upgraded.** Replaced duplicate standing copy with a dedicated `~35°` respectful bow pose with closed eyes and draping headband tails. |
| [ninja_walk_1.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_walk_1.png) | `387×480` RGBA | Walk-off frame 1 (`walkOffs`) | **Upgraded.** Replaced front-facing praying-hands edit with a 3/4 side-striding shinobi pose facing right (`scaleX` flips for left walks). |
| [ninja_walk_2.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_walk_2.png) | `387×480` RGBA | Walk-off frame 2 (`walkOffs`) | **Upgraded (composited).** Derived from `ninja_walk_1.png` with a forward lean and lifted front foot (clean, zero tunic cut seam). *Note: generating a fully distinct opposite-arm/opposite-leg stride painting once image-gen quota resets is an optional future polish.* |
| [ninja_meditating.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_meditating.png) | `376×466` RGBA | Seated trader (`MeditatingNinjaSVG`) | **Good.** Clean cross-legged pose on woven mat; alternates facing (`scaleX`) and clan aura dot color by `ninjaIndex`. |
| [ninja_edge_peek.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_edge_peek.png) | `394×435` RGBA | `edge_peek` behind obelisks, sakura trunks, and stone Jizō | **Good (with caveat).** Shadowed dark eyes align at `(75.9%, 37.2%)` tilted `-8°`. Right border has a flat vertical cut edge intended to sit flush behind solid cover edges (no longer reused in open tree canopies). |
| [ninja_peek_over.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_peek_over.png) | `512×512` RGBA | `top_peek` behind boulders / iwakura stones | **Good for flat/wide cover.** Shadowed front eyes align at `(49.9%, 58.5%)`. Horizontal cut edge under hands assumes cover sits in front of the lower ledge. |
| [ninja_canopy_perch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_canopy_perch.png) | `406×480` RGBA | `canopy_perch` inside sakura branches | **New.** Compact branch-crouching silhouette with shadowed eyes at `(65.0%, 37.5%)` and zero flat cut-off edges. |
| [ninja_crouch_shadow.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_crouch_shadow.png) | `325×480` RGBA | `ground_shadow`, `pond_reed`, and `buffalo_herd` | **New.** Low stealth crouch with shadowed eyes at `(62.7%, 37.3%)` and zero cut edges—replaces the upright praying sprite previously used in ground shadows and the tilted flat-ledge sprite behind buffaloes/reeds. |
| [ninja_statue_mimic.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_statue_mimic.png) | `333×458` RGBA | `statue_mimic` beside terracotta/Jizō statues | **Good.** Stone samurai disguise with carved eyes aligned at `(49.8%, 31.9%)`. |
| [smoke_cloud.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/smoke_cloud.png) | `512×467` RGBA | `light_flee`, `scatter`, and `stepping_out` bursts | **Upgraded.** Replaced glossy bubble spheres with a matte cel-shaded shinobi smoke burst. |

*(Legacy unused variants—`ninja_hide_peek.png`, `ninja_scatter.png`, and `*_shadow.png`—remain archived in `public/sprites/unused/`.)*

### 1.2 Ninja Poses, Variations & Light/Shadow Interaction

- **Pose Transitions & Animation:**
  - **Hiding / Peeking (`getNinjaPeekPhase` + `resolveNinjaVisualPose`):** Alternates smoothly between concealed (`hidden`, `bodyOpacity: 0`) and comic peeking (`peeking`), sliding outward (`slideXPct`, `slideYPct`) with subtle breathing/head-tilt micro-motion (`microTilt` `±2°`) and `transition-[transform,opacity] duration-200`. Under direct *Tōrō* light or Hero Light Sweep, ninjas stay `ducked` (`bodyOpacity: 0`).
  - **Surrender Sequence (`surrenderOffer`):** Puff of `smoke_cloud.png` (`animate-garden-smoke-puff`) reveals `ninja_revealed.png`, then transitions to `ninja_surrender_bow.png` holding the trade/gift bubble.
  - **Walk-Off (`walkOffs`):** Routes around retaining walls and the Koi Pond (`computeGardenWalkPath`), toggling `ninja_walk_1.png` ↔ `ninja_walk_2.png` every `200ms` with a sinusoidal bounce (`walkBob`) and directional `scaleX`.
  - **Trader Variations:** `MeditatingNinjaSVG` alternates facing (`scaleX`) and cycles clan aura/orb accents (`NINJA_CLAN_ACCENTS`) across `ninja_1..ninja_7`; hiding ninjas also carry subtle scale variation (`0.96..1.02`) without breaking shadow camouflage.
  - **Future Opportunity:** Currently all 7 ninjas share the same indigo hood + crimson headband sprite art while hiding/walking/bowing. If desired later, generating 1–2 alternate outfit/mask variants (e.g., *kunoichi* scarf or straw *kasa* hat) would add silhouette variety without relying on color tinting in the dark.
- **Light & Shadow Interaction (`pose.ts` + `LightingLayers.tsx` + `components.tsx`):**
  - **`ground_shadow` Silhouettes:** Render as deep shadow-matched crouches (`brightness(0.06) saturate(0.22) contrast(1.28)`) inside cast shadow pools, clearing subtly to scotopic outline (`brightness(0.15)`) when dark-adapted (`isDarkAdapted`) or near the hero (`nearHero`), catching a faint amber rim (`drop-shadow`) when grazed by an unobstructed *Tōrō* ray, and flashing cleanly during lightning.
  - **Cover-Hiding Ninjas:** Grade dynamically across deep shadow (`brightness(0.26) saturate(0.30)`), cool moonlight (`brightness(0.39) saturate(0.40)`), and dark-adapted/close vision (`brightness(0.48) saturate(0.46)`), preventing bright peach skin and red headbands from popping unnaturally in unlit darkness.
  - **Cast Shadows (`GroundShadowLayer`):** Moonlight raycast shadow polygons now use a soft Gaussian blur (`#ng-moon-soft`, `stdDeviation="0.55"`) and `0.64` base opacity so shadow pools blend organically across terraces rather than cutting razor-sharp diagonal black stripes.
- **Eye Glow & Overlap:**
  - `SharedEyeSlitsSVG` now renders a soft tapetum-lucidum aura + crisp inner crescent + catchlight across three perspective profiles (`front`, `three_quarter`, `side_single`).
  - Eye overlays are strictly suppressed (`glintStrength = 0`) whenever `pose.bodyOpacity <= 0.05` (`hidden` / `ducked`) so floating eyes never shine through solid cover or appear in empty air.
  - Creature eye overlays (`owl_perch`, `frog_idle`, `water_buffalo`) are aligned inside matching `scaleX` containers at verified pixel centroids (`owl`: `74.2%, 18.1%`; `frog`: `66.2%, 18.1%`; `water_buffalo`: `68.5%, 37.2%`), and the 4 buffaloes in `WATER_BUFFALO_HERD` are spaced across `x: 65.5..85.2%` so neither bodies nor eyes overlap.

---

## 2. Plant Life Art & Wind Animation Status

Plant life consists of **4 Sakura trees** (`GARDEN_PROPS`), **3 Pond Reed clumps** (`LOW_COVER_PROPS`), **15 wind-reactive ground foliage clusters** (`WIND_FOLIAGE`), and the **Koi Pond ecosystem** (`KoiPondLayer`), coordinated by a unified **East → West prevailing wind wave** (`computeGardenWindDelaySec`, `GARDEN_WIND_CYCLE_SEC = 12s`).

### 2.1 Plant Sprite Inventory

| Sprite File | Dimensions | Used By | Status & Notes |
| :--- | :--- | :--- | :--- |
| [sakura_dormant.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sakura_dormant.png) | `512×512` RGBA | `PropImage` (`kind: 'sakura'`, base state) | **Good.** Gnarled dark cherry trunk with sparse pale buds. |
| [sakura_blooming.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sakura_blooming.png) | `512×512` RGBA | `PropImage` (`kind: 'sakura'`, restored bloom) | **Fixed.** Previously had a mismatched straight brown trunk that ghosted over `sakura_dormant.png` during cross-fade; blossoms and falling petals are now composited onto `sakura_dormant.png`'s exact trunk. |
| [pampas_tuft.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/pampas_tuft.png) | `434×512` RGBA | `WindFoliageSVG` (`kind: 'pampas'`, 5 tufts) | **Good.** Bold-ink plumes on dark mossy mound; interior white background clean. |
| [pond_reeds.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/pond_reeds.png) | `427×512` RGBA | `LowCoverPropSVG` (`kind: 'reeds'`, 3 clumps) | **Good.** Tall cattails with earth/stone base; positioned along the unstretched Koi Pond shoreline & lower terrace. |
| [foliage_bamboo.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/foliage_bamboo.png) | `354×512` RGBA | `WindFoliageSVG` (`kind: 'bamboo'`, 3 clusters) | **New.** Segmented emerald bamboo stalks with layered leaves and mossy rock mound (enclosed interior white pockets keyed out). Brings static background bamboo borders to life. |
| [foliage_fern.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/foliage_fern.png) | `512×477` RGBA | `WindFoliageSVG` (`kind: 'fern'`, 4 clumps) | **New.** Arching serrated woodland fern fronds on pebble-moss base (enclosed pockets cleaned). |
| [foliage_bush.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/foliage_bush.png) | `512×392` RGBA | `WindFoliageSVG` (`kind: 'bush'`, 3 shrubs) | **New.** Layered zen garden shrub with pale-pink buds and mossy boulder accent. |
| [pond_lily.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/pond_lily.png) | `359×254` RGBA | `KoiPondLayer` (when restored) & floor pickup | **Good.** Floats on the cleared Koi Pond alongside SVG ripples and drifting koi once `shrine_koi_basin` is awakened. |

*(Legacy unused plant items—`bamboo_shoot.png` and `lotus_flower.png`—remain in `public/sprites/unused/`.)*

### 2.2 Wind Motion & Distraction Behavior

All wind CSS keyframes live in [animations.css](file:///home/yoavh/code/antigravity/give_and_take/src/animations.css) (`--wind-amp` scaled by `settings.windIntensity` from `0.4` on Easy to `1.0` on Expert):

1. **Root-Anchored Split Layering (No Cardboard Seesawing):**
   - Previously, rotating/skewing single PNGs rocked their earth mounds and tree roots off the ground.
   - **Tall/Bladed Plants (`pampas`, `bamboo`, `fern`, `reeds`):** Split via `clip-path` into a **static base mound** (`inset(84%..86% 0 0 0)`) and **swaying upper stems/fronds** (`inset(0 0 12%..14% 0)`) pivoting at `transform-origin: 50% 86%` (`animate-garden-wind-sway` / `animate-garden-gust-rustle`).
   - **Sakura Trees (`sakura`):** Lower trunk & roots stay grounded (`inset(56% 0 0 0)`), while the upper branch & blossom crown (`inset(0 0 40% 0)`) flexes gently (`animate-garden-tree-sway`, `transform-origin: 50% 58%`).
   - **Garden Shrubs (`bush`):** Low-amplitude compression/shear rustle (`animate-garden-bush-rustle`) anchored at `50% 90%`.
2. **Coherent Wind Wave + Organic Stagger:**
   - `computeGardenWindDelaySec(x, y)` drives a unified East → West gust wave across all terraces, with slight per-plant `phaseSec` stagger in `WindFoliageSVG` so neighboring plants rustle organically rather than in robotic lockstep.
3. **Atmospheric Distraction Layer (`DriftingLeavesLayer`):**
   - Drifting dry leaves (shifting to cherry petals as `sakuraProgress >= 0.55`) and subtle wind streaks travel East → West (`animate-garden-leaf-drift`, `animate-garden-wind-streak`) aligned with the rain slant (`animate-garden-rain-tile`), creating natural peripheral motion that camouflages subtle ninja micro-tilts in dim light.
4. **Painted Background Plant Context (`ninja_garden_bg.png`):**
   - Rebuilt at `896×3472` (`1:3.875` aspect ratio) from `1:1` unstretched artwork so painted bamboo borders, mossy banks, Koi Pond rocks, and Terrace 1 stepping stones display at natural proportions without `2.6×` vertical stretching.
