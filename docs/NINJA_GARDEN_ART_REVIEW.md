# Ninja Stone Garden — Ninja & Plant Life Art Review

**Scope:** Current visual inventory, embedded sprite previews, animation mechanics, light/shadow interaction, and alignment status across **Ninja characters**, **Plant life**, and **Supporting creatures/props** in *Ninja Stone Garden* (`src/levels/ninja_garden/`).

---

## 1. Ninja Art & Animation Status

All active ninja sprites live in `public/sprites/` and are mapped in [pose.ts](file:///home/yoavh/code/antigravity/give_and_take/src/levels/ninja_garden/pose.ts), [sprites.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/levels/ninja_garden/sprites.tsx), and [components.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/levels/ninja_garden/components.tsx).

### 1.1 Ninja Sprite Inventory

| Preview | Sprite File & Size | Usage / Hiding Method | Status & Notes |
| :---: | :--- | :--- | :--- |
| <img src="../public/sprites/ninja_revealed.png" width="96" alt="ninja_revealed" /> | [ninja_revealed.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_revealed.png)<br>`371×468` RGBA | Smoke step-out (`stepping_out`), exposed light state, registry icon | **Good.** Bold-ink cel-shaded chibi proportions (`~2.5` heads tall) matching `miner.png`. |
| <img src="../public/sprites/ninja_surrender_bow.png" width="96" alt="ninja_surrender_bow" /> | [ninja_surrender_bow.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_surrender_bow.png)<br>`318×480` RGBA | Surrender trade offer (`bowing_offer`) | **Upgraded.** Replaced duplicate standing copy with a dedicated `~35°` respectful bow pose with closed eyes and draping headband tails. |
| <img src="../public/sprites/ninja_walk_1.png" width="96" alt="ninja_walk_1" /> | [ninja_walk_1.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_walk_1.png)<br>`387×480` RGBA | Walk-off frame 1 (`walkOffs`) | **Upgraded.** Replaced front-facing praying-hands edit with a 3/4 side-striding shinobi pose facing right (`scaleX` flips for left walks). |
| <img src="../public/sprites/ninja_walk_2.png" width="96" alt="ninja_walk_2" /> | [ninja_walk_2.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_walk_2.png)<br>`387×480` RGBA | Walk-off frame 2 (`walkOffs`) | **Upgraded (composited).** Derived from `ninja_walk_1.png` with a forward lean and lifted front foot (clean, zero tunic cut seam). *Optional future polish: paint a distinct opposite-arm/opposite-leg stride.* |
| <img src="../public/sprites/ninja_meditating.png" width="96" alt="ninja_meditating" /> | [ninja_meditating.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_meditating.png)<br>`376×466` RGBA | Seated trader (`MeditatingNinjaSVG`) | **Good.** Clean cross-legged pose on woven mat; alternates facing (`scaleX`) and clan aura orb color by `ninjaIndex`. |
| <img src="../public/sprites/ninja_edge_peek.png" width="96" alt="ninja_edge_peek" /> | [ninja_edge_peek.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_edge_peek.png)<br>`394×435` RGBA | `edge_peek` behind obelisks, sakura trunks, and stone Jizō | **Good (with caveat).** Shadowed dark eyes align at `(75.9%, 37.2%)` tilted `-8°`. Right border has a flat vertical cut edge intended to sit flush behind solid cover edges (no longer reused in open tree canopies). |
| <img src="../public/sprites/ninja_peek_over.png" width="96" alt="ninja_peek_over" /> | [ninja_peek_over.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_peek_over.png)<br>`512×512` RGBA | `top_peek` behind boulders / iwakura stones | **Good for flat/wide cover.** Shadowed front eyes align at `(49.9%, 58.5%)`. Horizontal cut edge under hands assumes cover sits in front of the lower ledge. |
| <img src="../public/sprites/ninja_canopy_perch.png" width="96" alt="ninja_canopy_perch" /> | [ninja_canopy_perch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_canopy_perch.png)<br>`406×480` RGBA | `canopy_perch` inside sakura branches | **New.** Compact branch-crouching silhouette with shadowed eyes at `(65.0%, 37.5%)` and zero flat cut-off edges. |
| <img src="../public/sprites/ninja_crouch_shadow.png" width="96" alt="ninja_crouch_shadow" /> | [ninja_crouch_shadow.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_crouch_shadow.png)<br>`325×480` RGBA | `ground_shadow`, `pond_reed`, and `buffalo_herd` | **New.** Low stealth crouch with shadowed eyes at `(62.7%, 37.3%)` and zero cut edges—replaces the upright praying sprite previously used in ground shadows and the tilted flat-ledge sprite behind buffaloes/reeds. |
| <img src="../public/sprites/ninja_statue_mimic.png" width="96" alt="ninja_statue_mimic" /> | [ninja_statue_mimic.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_statue_mimic.png)<br>`333×458` RGBA | `statue_mimic` beside terracotta/Jizō statues | **Needs Redesign / Removal.** Carved stone samurai suit reads as too strange/goofy to most playtesters rather than grounded stealth. **Recommended fix:** switch statue spots (`statue_mimic`) to `edge_peek` or `crouch_shadow` peeking closely behind [stone_jizo.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/stone_jizo.png) / [terracotta_warrior.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/terracotta_warrior.png), or replace with a classic shinobi cloak/straw-cape (*mino*) camouflage. |
| <img src="../public/sprites/smoke_cloud.png" width="96" alt="smoke_cloud" /> | [smoke_cloud.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/smoke_cloud.png)<br>`512×467` RGBA | `light_flee`, `scatter`, and `stepping_out` bursts | **Upgraded.** Replaced glossy bubble spheres with a matte cel-shaded shinobi smoke burst. |
| <img src="../public/sprites/kawarimi_log.png" width="96" alt="kawarimi_log" /> | [kawarimi_log.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/kawarimi_log.png)<br>`492×512` RGBA | Substitution (*Kawarimi*) decoy log on scatter/flee | **Good.** Clean replacement log with crimson shinobi band. |

*(Legacy unused variants—`ninja_hide_peek.png`, `ninja_scatter.png`, and `*_shadow.png`—remain archived in `public/sprites/unused/`.)*

### 1.2 Ninja Poses, Variations & Light/Shadow Interaction

- **Pose Transitions & Animation:**
  - **Hiding / Peeking (`getNinjaPeekPhase` + `resolveNinjaVisualPose`):** Alternates smoothly between concealed (`hidden`, `bodyOpacity: 0`) and comic peeking (`peeking`), sliding outward (`slideXPct`, `slideYPct`) with subtle breathing/head-tilt micro-motion (`microTilt` `±2°`) and `transition-[transform,opacity] duration-200`. Under direct *Tōrō* light or Hero Light Sweep, ninjas stay `ducked` (`bodyOpacity: 0`).
  - **Surrender Sequence (`surrenderOffer`):** Puff of `smoke_cloud.png` (`animate-garden-smoke-puff`) reveals `ninja_revealed.png`, then transitions to `ninja_surrender_bow.png` holding the trade/gift bubble.
  - **Walk-Off (`walkOffs`):** Routes around retaining walls and the Koi Pond (`computeGardenWalkPath`), toggling `ninja_walk_1.png` ↔ `ninja_walk_2.png` every `200ms` with a sinusoidal bounce (`walkBob`) and directional `scaleX`.
  - **Trader Variations:** `MeditatingNinjaSVG` alternates facing (`scaleX`) and cycles clan aura/orb accents (`NINJA_CLAN_ACCENTS`) across `ninja_1..ninja_7`; hiding ninjas also carry subtle scale variation (`0.96..1.02`) without breaking shadow camouflage.
  - **Future Opportunity:** Currently all 7 ninjas share the same indigo hood + crimson headband sprite art while hiding/walking/bowing. Adding 1–2 alternate outfit/mask variants (e.g., *kunoichi* scarf or straw *kasa* hat) would add silhouette variety without relying on color tinting in the dark.
- **Light & Shadow Interaction (`pose.ts` + `LightingLayers.tsx` + `components.tsx`):**
  - **`ground_shadow` Silhouettes:** Render as deep shadow-matched crouches (`brightness(0.06) saturate(0.22) contrast(1.28)`) inside cast shadow pools, clearing subtly to scotopic outline (`brightness(0.15)`) when dark-adapted (`isDarkAdapted`) or near the hero (`nearHero`), catching a faint amber rim (`drop-shadow`) when grazed by an unobstructed *Tōrō* ray, and flashing cleanly during lightning.
  - **Cover-Hiding Ninjas:** Grade dynamically across deep shadow (`brightness(0.26) saturate(0.30)`), cool moonlight (`brightness(0.39) saturate(0.40)`), and dark-adapted/close vision (`brightness(0.48) saturate(0.46)`), preventing bright peach skin and red headbands from popping unnaturally in unlit darkness.
  - **Cast Shadows (`GroundShadowLayer`):** Moonlight raycast shadow polygons use a soft Gaussian blur (`#ng-moon-soft`, `stdDeviation="0.55"`) and `0.64` base opacity so shadow pools blend organically across terraces rather than cutting razor-sharp diagonal black stripes.
- **Eye Glow & Overlap:**
  - `SharedEyeSlitsSVG` renders a soft tapetum-lucidum aura + crisp inner crescent + catchlight across three perspective profiles (`front`, `three_quarter`, `side_single`).
  - Eye overlays are strictly suppressed (`glintStrength = 0`) whenever `pose.bodyOpacity <= 0.05` (`hidden` / `ducked`) so floating eyes never shine through solid cover or appear in empty air.
  - Creature eye overlays (`owl_perch`, `frog_idle`, `water_buffalo`) are aligned inside matching `scaleX` containers at verified pixel centroids (`owl`: `74.2%, 18.1%`; `frog`: `66.2%, 18.1%`; `water_buffalo`: `68.5%, 37.2%`), and the 4 buffaloes in `WATER_BUFFALO_HERD` are spaced across `x: 65.5..85.2%` so neither bodies nor eyes overlap.

---

## 2. Plant Life Art & Wind Animation Status

Plant life consists of **4 Sakura trees** (`GARDEN_PROPS`), **3 Pond Reed clumps** (`LOW_COVER_PROPS`), **15 wind-reactive ground foliage clusters** (`WIND_FOLIAGE`), and the **Koi Pond ecosystem** (`KoiPondLayer`), coordinated by a unified **East → West prevailing wind wave** (`computeGardenWindDelaySec`, `GARDEN_WIND_CYCLE_SEC = 12s`).

### 2.1 Plant Sprite Inventory

| Preview | Sprite File & Size | Used By | Status & Notes |
| :---: | :--- | :--- | :--- |
| <img src="../public/sprites/sakura_dormant.png" width="96" alt="sakura_dormant" /> | [sakura_dormant.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sakura_dormant.png)<br>`512×512` RGBA | `PropImage` (`kind: 'sakura'`, base state) | **Good.** Gnarled dark cherry trunk with sparse pale buds. |
| <img src="../public/sprites/sakura_blooming.png" width="96" alt="sakura_blooming" /> | [sakura_blooming.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sakura_blooming.png)<br>`512×512` RGBA | `PropImage` (`kind: 'sakura'`, restored bloom) | **Fixed.** Blossoms and petals are now composited onto `sakura_dormant.png`'s exact trunk so blooming cross-fade has zero trunk ghosting. |
| <img src="../public/sprites/pampas_tuft.png" width="96" alt="pampas_tuft" /> | [pampas_tuft.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/pampas_tuft.png)<br>`434×512` RGBA | `WindFoliageSVG` (`kind: 'pampas'`, 5 tufts) | **Good.** Bold-ink plumes on dark mossy mound; clean alpha cutout. |
| <img src="../public/sprites/pond_reeds.png" width="96" alt="pond_reeds" /> | [pond_reeds.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/pond_reeds.png)<br>`427×512` RGBA | `LowCoverPropSVG` (`kind: 'reeds'`, 3 clumps) | **Good.** Tall cattails with earth/stone base; positioned along the unstretched Koi Pond shoreline & lower terrace. |
| <img src="../public/sprites/foliage_bamboo.png" width="96" alt="foliage_bamboo" /> | [foliage_bamboo.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/foliage_bamboo.png)<br>`354×512` RGBA | `WindFoliageSVG` (`kind: 'bamboo'`, 3 clusters) | **New.** Segmented emerald bamboo stalks with layered leaves and mossy rock mound. Brings static background bamboo borders to life. |
| <img src="../public/sprites/foliage_fern.png" width="96" alt="foliage_fern" /> | [foliage_fern.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/foliage_fern.png)<br>`512×477` RGBA | `WindFoliageSVG` (`kind: 'fern'`, 4 clumps) | **New.** Arching serrated woodland fern fronds on pebble-moss base. |
| <img src="../public/sprites/foliage_bush.png" width="96" alt="foliage_bush" /> | [foliage_bush.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/foliage_bush.png)<br>`512×392` RGBA | `WindFoliageSVG` (`kind: 'bush'`, 3 shrubs) | **New.** Layered zen garden shrub with pale-pink buds and mossy boulder accent. |
| <img src="../public/sprites/pond_lily.png" width="96" alt="pond_lily" /> | [pond_lily.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/pond_lily.png)<br>`359×254` RGBA | `KoiPondLayer` (when restored) & floor pickup | **Good.** Floats on the cleared Koi Pond alongside SVG ripples and drifting koi once `shrine_koi_basin` is awakened. |

*(Legacy unused plant items—`bamboo_shoot.png` and `lotus_flower.png`—remain in `public/sprites/unused/`.)*

### 2.2 Wind Motion & Distraction Behavior

All wind CSS keyframes live in [animations.css](file:///home/yoavh/code/antigravity/give_and_take/src/animations.css) (`--wind-amp` scaled by `settings.windIntensity` from `0.4` on Easy to `1.0` on Expert):

1. **Root-Anchored Split Layering (No Cardboard Seesawing):**
   - **Tall/Bladed Plants (`pampas`, `bamboo`, `fern`, `reeds`):** Split via `clip-path` on outer static wrappers into a **static base mound** (`inset(84%..86% 0 0 0)`) and an unclipped inner **swaying upper stems/fronds** layer (`animate-garden-wind-sway` `4.4s` / `animate-garden-gust-rustle` `4.1s`, pivoting at `transform-origin: 50% 86%` with reinforcing rotation + shear).
   - **Sakura Trees (`sakura`):** Lower trunk & roots stay grounded (`inset(56% 0 0 0)`), while the upper branch & blossom crown flexes smoothly inside an outer `inset(-28% -28% 40% -28%)` crop (`animate-garden-tree-sway` `5.4s`, `transform-origin: 50% 58%`).
   - **Garden Shrubs (`bush`):** Responsive shear/compression rustle (`animate-garden-bush-rustle` `3.8s`) anchored at `50% 90%`.
2. **Coherent Wind Wave + Organic Stagger:**
   - `computeGardenWindDelaySec(x, y)` drives a unified East → West gust wave across all terraces, with slight per-plant `phaseSec` stagger in `WindFoliageSVG` so neighboring plants rustle organically rather than in lockstep.
3. **Atmospheric Distraction Layer (`DriftingLeavesLayer`):**
   - Drifting dry leaves (shifting to cherry petals as `sakuraProgress >= 0.55`) and subtle wind streaks travel East → West (`animate-garden-leaf-drift`, `animate-garden-wind-streak`) aligned with the rain slant (`animate-garden-rain-tile`), creating peripheral motion that camouflages subtle ninja micro-tilts in dim light.

---

## 3. Supporting Creatures, Statues, Structures & Backdrop Gallery

For full visual review alongside the ninja and plant sprites above:

### 3.1 Ambient Creatures

| Preview | Sprite File & Size | Role & Eye Alignment |
| :---: | :--- | :--- |
| <img src="../public/sprites/owl_perch.png" width="84" alt="owl_perch" /> <img src="../public/sprites/owl_glide.png" width="96" alt="owl_glide" /> | [owl_perch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/owl_perch.png) (`180×257`)<br>[owl_glide.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/owl_glide.png) (`402×203`) | Perch watcher & spooked flap (`owl_flap_mid`, `owl_flap_up`). Eye slits at `(74.2%, 18.1%)` (`three_quarter`). |
| <img src="../public/sprites/frog_idle.png" width="84" alt="frog_idle" /> <img src="../public/sprites/frog_leap.png" width="96" alt="frog_leap" /> | [frog_idle.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/frog_idle.png) (`231×184`)<br>[frog_leap.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/frog_leap.png) (`382×299`) | Pond/stone hopper (`frog_land` on touchdown). Eye glint at `(66.2%, 18.1%)` (`side_single`). |
| <img src="../public/sprites/water_buffalo.png" width="110" alt="water_buffalo" /> | [water_buffalo.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/water_buffalo.png)<br>`417×313` RGBA | 4 spaced grazing cover creatures on Terrace 2 (`x: 65.5..85.2%`). Eye glint at `(68.5%, 37.2%)` inside matching `scaleX` container. |

### 3.2 Statues, Cover Objects, Architecture & Backdrop

| Preview | Sprite File & Size | Usage & Notes |
| :---: | :--- | :--- |
| <img src="../public/sprites/stone_jizo.png" width="76" alt="stone_jizo" /> | [stone_jizo.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/stone_jizo.png)<br>`193×392` RGBA | Peaceful stone Jizō statue (good cover silhouette contrast vs. `ninja_statue_mimic.png`). |
| <img src="../public/sprites/terracotta_warrior.png" width="96" alt="terracotta_warrior" /> | [terracotta_warrior.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/terracotta_warrior.png)<br>`512×512` RGBA | Terracotta sentinel beside mimic/peek spots. |
| <img src="../public/sprites/obelisk_stone.png" width="96" alt="obelisk_stone" /> | [obelisk_stone.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/obelisk_stone.png)<br>`512×512` RGBA | Tall obelisk cover casting long moonlight shadows. |
| <img src="../public/sprites/garden_boulder.png" width="96" alt="garden_boulder" /> <img src="../public/sprites/iwakura_stones.png" width="84" alt="iwakura_stones" /> | [garden_boulder.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/garden_boulder.png) (`358×326`)<br>[iwakura_stones.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/iwakura_stones.png) (`328×472`) | Low rock & *iwakura* cover for `top_peek`. |
| <img src="../public/sprites/stone_lantern_unlit.png" width="96" alt="stone_lantern_unlit" /> <img src="../public/sprites/stone_lantern_lit.png" width="96" alt="stone_lantern_lit" /> | [stone_lantern_unlit.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/stone_lantern_unlit.png) (`512×512`)<br>[stone_lantern_lit.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/stone_lantern_lit.png) (`512×512`) | Interactive *Tōrō* lanterns (`stone_lantern_unlit.png` cleaned & pixel-aligned to `stone_lantern_lit.png`). |
| <img src="../public/sprites/tea_pavilion.png" width="96" alt="tea_pavilion" /> <img src="../public/sprites/temple_gong.png" width="96" alt="temple_gong" /> | [tea_pavilion.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/tea_pavilion.png) (`512×474`)<br>[temple_gong.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/temple_gong.png) (`512×446`) | Starting Tea Pavilion camp marker & Terrace 3 Temple Gong. |
| <img src="../public/sprites/moon_gate_base.png" width="96" alt="moon_gate_base" /> <img src="../public/sprites/moon_gate_open_front.png" width="96" alt="moon_gate_open_front" /> | [moon_gate_base.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/moon_gate_base.png) (`512×512`)<br>[moon_gate_open_front.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/moon_gate_open_front.png) (`512×512`) | North Moon-Gate Exit (closed vs. unlocked portal). When unlocked (`zen-cairn-complete`), overlays a 4-layer circular-clipped swirling vortex (`moon-gate-swirl-vortex`: counter-rotating spirit mist, clockwise dual-arm spiral ribbons, orbiting starlight motes, and pulsing core). |
| <img src="../public/sprites/shrine_kitsune_dormant.png" width="84" alt="shrine_kitsune_dormant" /> <img src="../public/sprites/shrine_kitsune_restored.png" width="84" alt="shrine_kitsune_restored" /> | Shrines (`kitsune`, `komainu`, `golem`, `turtle` — dormant ↔ restored pairs in `public/sprites/`) | Awakened guardian shrines that unlock the Moon-Gate & restore garden life. |
| <img src="../public/sprites/ninja_garden_bg.png" width="140" alt="ninja_garden_bg" /> | [ninja_garden_bg.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ninja_garden_bg.png)<br>`896×3472` (`1:3.875`) | Full 3-terrace seamless painted garden rebuilt unstretched (`2.64×` vertical stretch eliminated). |
