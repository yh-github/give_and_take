# Ninja Stone Garden — Level & Art Design Specification

**Status:** Finalized Concept & Art-Coupled Prototype Spec  
**Target Game:** *Give and Take* (Standalone Island Sanctuary Level)  
**Related Docs:** [GAME_DESIGN.md](file:///home/yoavh/code/antigravity/give_and_take/docs/GAME_DESIGN.md), [DARKNESS_PERCEPTION_DESIGN.md](file:///home/yoavh/code/antigravity/give_and_take/docs/DARKNESS_PERCEPTION_DESIGN.md), [UNDERWATER_KRAKEN_DESIGN.md](file:///home/yoavh/code/antigravity/give_and_take/docs/UNDERWATER_KRAKEN_DESIGN.md), [cave_sprites_wiring_plan.md](file:///home/yoavh/code/antigravity/give_and_take/docs/cave_sprites_wiring_plan.md)

---

## 1. Concept, Setting & Genre Fit

**Ninja Stone Garden** is a standalone moonlit mountain-island sanctuary (playfully nodding to classic stylized Oriental/shinobi tropes) built around two intertwined themes: **hidden ninjas** and **ancient stones**. Because it sits on its own island, it needs no campaign coupling to other levels and is designed as a self-contained experience.

### Architectural Guardrail (Keeping It a *Give and Take* Logic Puzzle)
*Give and Take* is a deterministic 4-slot trading puzzle verified by a BFS solver ([solver.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/solver.ts)). To ensure stealth and misdirection **enhance** deduction rather than fighting it:

> **Hiding is the discovery layer; trading remains deterministic.**
> 1. **Found = Unmasked & Stationary:** Once you spot and catch a hidden ninja, they drop their disguise in a smoke burst and **stay put permanently** (bowing, meditating, or playing a bamboo flute) to offer their trade or hand over an item. Players never lose a trade offer they already uncovered.
> 2. **Zone-Locked Scattering:** When unfound ninjas frantically scatter, they only swap among preset hiding spots **within their current terrace/zone**. Zone reachability never changes, keeping the BFS solver and "Show Solution" guarantees 100% intact.

### Visual & Emotional Arc: Progressive Zen Restoration
While staying faithful to the game's **cartoonish, bold-inked, cel-shaded charm** (matching [miner.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/miner.png) and [sea_witch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sea_witch.png)), the garden itself visually heals and becomes more serene as you progress:
- **Beginning:** Moody twilight indigo mist, unlit stone lanterns, dark murky koi pond, dormant/bare cherry branches, scattered cairn stones, dull obelisk runes.
- **As You Progress (Stacking Cairns, Lighting Lanterns, Befriending Ninjas & Statues):**
  - Warm amber *tōrō* lanterns glow against cool silver moonlight.
  - The koi pond clears with soft luminous ripples, lotus blooms, and drifting koi.
  - Dormant sakura/maple trees blossom softly; carved obelisk runes glow faint jade/gold.
  - Unmasked ninjas settle calmly into the scenery (sitting by the Tea Pavilion, meditating on boulders), transforming a tense stealth hunt into a heartwarming, serene Zen sanctuary at completion.

---

## 2. World Shape & 2.5D Perspective

### Level Layout: 3 Stacked Island Terraces (Climbing *Up*)
Unlike *Underground* and *Under the Sea* (which descend), **Ninja Stone Garden** ascends **3 stacked mountain-island terraces** (`~2.5–3` screens tall, or `3` linked single-screen courtyards with stone stairways/gates between them):
- **Key Framing Rule:** Each **Zone ≈ 1 terrace/screen**, so whenever ninjas flush or Smoke-Scatter within their terrace, **all dashes stay visible inside the current screen** rather than running off-camera.

1. **Terrace 1 — Outer Bamboo & Raked Sand Gate** *(Camp: Tea Pavilion)*  
   Teaches 2.5D cover peeking, Lantern `ON/OFF` adaptation, and a 2-stone tutorial cairn.
2. **Terrace 2 — Koi Pond & Terracotta Gallery** *(Unlocked by completing the Stepping-Stone Cairn)*  
   Dense terracotta statue rows, pine/sakura trees, pond-side critters, and brazier anchors for mid-range eye scouting.
3. **Terrace 3 — Obelisk Grove & Moonlit Summit Shrine** *(Unlocked by awakening the Twin Obelisk Gate)*  
   Tall monoliths casting deep angular shadows; Master Ninjas; ends at the **Living Stone Shogun / Grand Moonstone Obelisk**.

### 2.5D Isometric Occlusion ("Behind Objects" vs. "In Shadows")
Sprites in *Give and Take* use a **front-angled 2.5D perspective** (you see the front face and top depth of objects, never their back). Making this explicit creates **two distinct hiding rules**:

1. **Physical Cover ("Behind" 2.5D Props):**
   - Sorted by **Y-depth (painter's order)**: trees, stone pillars, obelisks, lanterns, and terracotta statues visually occlude whatever stands behind them.
   - Ninjas tucked *behind* solid cover only expose a sliver—a hood edge, shoulder corner, headband tip, or peeking eyes around the side/top.
   - **Light does not pass through solid stone or wood:** Shining a lantern at the front of an obelisk won't magically reveal a ninja standing directly behind it; you discover them by **looking carefully** or **flushing** the area.
2. **Shadow Hiding ("In Cast Shadows"):**
   - Ninjas crouched in open cast shadow pools blend into the exact shadow color—**bringing light onto them exposes them** (causing them to flee/scatter to new cover, showing you what hiding spots exist nearby).

---

## 3. Core Mechanics

### 3.1 The 3-Light Tactical Loop (Lantern ↔ Moonlight ↔ Braziers)
Because this is an **above-ground moonlit courtyard**, managing three light tiers drives the puzzle:

1. **Handheld Lantern (`ON`) — *Long-Range Scouting & Stone Reading***
   - Illuminates nearby stone statues, cairn slots, and paths in full color, **and** projects faint stray light far enough across the terrace to make **reflective eyes glint** in distant shadows.
   - **Stealth & Dazzle Cost:** Carrying a lit lantern keeps your eyes **light-adjusted** (suppressing subtle details in nearby dark) **and** warns ninjas away—if you approach a shadow-hiding ninja with the Lantern `ON`, they clamp their eyes shut or bolt before you can catch them.
2. **Lantern `OFF` (Moonlight) — *Dark Adaptation & Stalking***
   - Turn the Lantern `OFF` (zero-cost toggle on the 1-slot item, or park it at Camp) and step into moonlight.
   - **Move-Based Eye Adaptation:** Instead of a real-time timer that encourages sitting idle, adaptation recovers over `1–3` moves in darkness and resets when entering bright light. Once dark-adapted, nearby ninjas feel safe enough to **peek again**, letting you spot and catch them.
3. **Third-Party Stationary Light (Braziers / Stone Lanterns) — *Anchors & Shadow Flushing***
   - Lighting a fixed **Brazier** creates a permanent warm light pool without dazzling you across the whole map:
     - **Reading Anchor:** Keeps stone-stacking shrines or terracotta rows lit so you can trade cleanly without holding a lantern.
     - **Distant Glint Beacon:** Illuminates across an obelisk row so you can sit safely in cool moonlit darkness (eyes adapted!) and watch distant ninja eyes catch the warm amber glow.
     - **Shadow Flush:** Lighting a brazier beside a shadow-hiding ninja **destroys that shadow**, flushing them out so you see them dart to another spot.

### 3.2 "Noisy" Moonlight Darkness & Environmental Distractors
Darkness in the Stone Garden must **never** be flat `#000` black, flat gray, or subtle `2%` contrast tricks that depend on monitor brightness:

- **Noisy Moonlit Shadow Layer (Anti-Brightness-Cheat):**
  - Dim/shadowed regions use desaturated, low-contrast moonlit tones overlaid with **textured nocturnal noise**—subtle drifting mist wisps, ambient shadow grain, and occasional firefly/dust motes—so cranking monitor brightness reveals only textured night atmosphere, never hidden ninja shading.
- **Exact Shadow Color Parity:**
  - Hidden ninjas inside shadows render as **100% flat shadow-matched silhouettes** (`0%` internal shading or contrast difference). Only **silhouette breaks**, **rare micro-movements** (slight head turn/tilt), and **brief eye-white glints** give them away.
- **Wind, Drifting Leaves & Swaying Foliage (Ambient Distractors):**
  - Dry autumn/bamboo leaves blow across the courtyard, and bamboo stalks, grass tufts, and lantern tassels sway gently (soft vs. gusty wind), creating natural organic movement that masks subtle ninja head-shifts in dim light. *(Purely visual; never blocks clicks or obscures found traders.)*
- **Nocturnal Wildlife Critters (Frogs / Owls / Garden Cats):**
  - Share the **exact same eye-white slit graphic** as ninjas and shift perches every few moves:
    - **The Lantern Test:** Shine light toward suspicious eyes from mid-range—**ninjas clamp shut or duck away**, whereas **frogs/owls keep blinking** unbothered.
    - **Difficulty Escalation:** On **Easy/Normal**, clicking a critter triggers a harmless *croak/hoot* and hop. On **Hard/Expert**, startling a critter alerts the terrace and **triggers a Smoke-Scatter** among unfound ninjas.

### 3.3 Careful Looking, Flushing & Light Clues (80 / 20 Split)
- **80% Looking & Flushing:** The heart of the garden is patient visual scanning around 2.5D edges/shadows and strategically flushing cover (with a brazier, lantern approach, trade scatter, or optional Zone 1 **Temple Gong**) so players learn the terrace's hiding spots.
- **20% Fleeting Move Clues (No Forensic Homework):** When a ninja *does* dash during a flush/scatter, leave only a **brief `~1s` clue**—a few falling bamboo leaves, a faint dash arc, or a momentary sand/dust puff—plus optional Hard-mode **lingering Smoke Clouds (`1–2` moves)** or a cheeky ***Kawarimi* wooden log decoy** at the vacated spot.

### 3.4 The "Stone" Half: Stacking Cairns, Living Statues & Stealth Conditions
- **Incremental Stone-Stacking Cairns (Zone Gates & Shrines):**
  - Assemble collapsed Zen cairns and stepping-stone bridges across multiple visits (`Mossy Boulder` → `Balancing Stone` → `Jade Seal` → `Moonstone Capstone`). Filled slots light up solidly; empty slots show carved stone outlines.
- **Living Stone & Terracotta Statues:**
  - Real statues (`Stone Komainu`, `Terracotta Warrior`, `Mossy Tanuki`) awaken with glowing jade eyes/runes when given offerings. A terracotta row can mix real statues with a disguised ninja mimicking their stiff stance.
- **Carried-Item Stealth Conditions (`✗` / `✓`):**
  - Shy Master Ninjas / Shadow Shrines can enforce **`✗ Lantern`** (turn lantern off or park at camp), while stone gates can check **`✓ Jade Seal`** pass-through without consuming the relic.

---

## 4. Difficulty Scaling Matrix

| Parameter | Easy | Normal | Hard / Expert |
| :--- | :--- | :--- | :--- |
| **Eye-Adaptation Cooldown** | `1` move | `2` moves | `3` moves |
| **Ninja Eye-Glint Cadence** | Frequent & longer blink | Moderate | Rare, brief micro-glint |
| **Wind Leaves & Foliage Noise** | Gentle / sparse | Moderate breeze | Gusty / dense leaf noise |
| **Critter Misdirections** | `0–1` (harmless hop) | `1–2` (harmless hop) | `2–3` (**triggers Smoke-Scatter!**) |
| **Smoke-Scatter Extras** | Clear arc + leaf trail | Brief smoke puff | Lingering 1–2 move smoke + *Kawarimi* log |

---

## 5. Game Design Edge-Case Rules
1. **Walking Up with Lantern `ON`:** Clicking a shadow-hiding ninja while your Lantern is `ON` moves the hero toward them and **spooks** the ninja into ducking/scattering within their zone instead of unmasking.
2. **Handheld Lantern Ergonomics:** 1-slot inventory item with a zero-cost `ON/OFF` toggle (and droppable at Camp).
3. **Undo & Save Parity:** Snapshot `discoveredNinjaIds`, `ninjaSlotMap`, `lanternOn`, `adaptationMoves`, `terraceRestoration`, and `smokeCloudIds` inside `historyStack` and [saveState.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/saveState.ts).
4. **"Show Solution" Hints:** Highlights the stone/tree prop holding an undiscovered ninja's current hiding slot (and pulses the Lantern `OFF` toggle if lit).

---

## 6. Art & Model Specification

### 6.1 Proportions & Aesthetic
Match the game's house style seen in [miner.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/miner.png), [sea_witch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sea_witch.png), and [ruin_debris.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ruin_debris.png): **bold crisp dark ink outlines, clean cel-shading, charming oversized expressive head, `~509×509` trimmed transparent PNGs**—while keeping the final sanctuary **mystical, luminous, and serene** without shifting into photorealism.
- **Agile Ninja Proportions:** Keep the large expressive head (`~2.5–3` heads tall) for charm and silhouette readability, paired with **narrow shoulders, slim tapered shinobi wraps, and a flowing headband/scarf** (closer to `sea_witch.png`'s sleek build than `miner.png`'s broad torso).

### 6.2 Raster PNG + Alpha-Flattened Shadow Pipeline *(No Complex Character SVGs)*
Complex organic characters should **not** be hand-drawn or rigged as stiff vector SVGs. Instead:
1. **Generate Full-Color Raster PNGs** in Gemini Chat / Flow (attaching existing sprites as style references) for all ninja poses—with hiding/peeking poses generated **without baked-in white eyes** (eyes closed or shadowed).
2. **Auto-Derive Exact Shadow Silhouettes:** A tiny build script (or SVG `<feColorMatrix>` tint) flattens the hiding PNG's opaque alpha channel into **100% solid shadow RGB**—matching the garden shadows identically while preserving crisp anti-aliased edges and allowing a split-second **full-color reveal flash** inside the smoke puff when caught!
3. **Reserve Lightweight Code-SVGs Strictly For:** Shared `eyes_overlay` white eye slits, drifting mist/grain noise, wind leaves, water ripples, smoke puffs, and raycast shadow masks.

### 6.3 Required Asset List
- **Characters:** `ninja_revealed_bow`, `ninja_revealed_meditate` *(zen completion state)*, `ninja_scatter_leap`, `ninja_hide_peek_side`, `ninja_hide_peek_over`, `ninja_hide_crouch`, plus `critter_frog`, `critter_owl`.
- **2.5D Cover & Interactive Props:** `tree_sakura_dormant` + `tree_sakura_blooming` *(or blossom crown overlay)*, `tree_pine_zen`, `obelisk_dormant` + `obelisk_lit`, `brazier_lantern` *(unlit / warm amber lit)*, `statue_terracotta_warrior`, `statue_komainu`, `cairn_plinth` + `cairn_stones` *(phases 1–3)*, `tea_pavilion`, `kawarimi_log`.
- **Environment & Effects (SVG/CSS):** Raked zen sand terrace, koi pond (murky → clear glowing water + lotus), shared `eyes_overlay`, drifting dry leaves, smoke puffs, nocturnal grain/mist overlay.

---

## 7. External Art Generation Prompts (Gemini Chat / Flow)

> **Important:** Attach [miner.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/miner.png), [sea_witch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sea_witch.png), and [ruin_debris.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ruin_debris.png) as **style reference images** in every generation session so line weight, cel-shading, and proportions match the existing game seamlessly.

### Shared Style Anchor (Include in Every Prompt)
> Stylized 2D adventure game sprite matching the attached reference art: bold crisp dark ink outlines, clean cel-shading, charming cartoonish proportions, 3/4 front-angled 2.5D game perspective (showing the front and slight top depth so objects sit solidly on the ground), centered, **isolated on a pure solid white `#FFFFFF` or clean transparent background, zero ground cast shadow, zero background scenery**.

---

### Stage 0 — Vertical Slice Test Kit *(Generate These 5 First to Prototype Occlusion & Hiding!)*

#### Prompt 1 — Full-Body Revealed Ninja (`ninja_revealed_bow`)
> Create a single 2D game character sprite matching the style of the attached references: a cute yet nimble mystical ninja standing in a calm, respectful slight bow (hands pressed together or resting calmly near a waist katana hilt). Large expressive head (~2.5–3 heads tall) like the reference characters, **but with a lean, slender, agile body**, narrow shoulders, and slim wrapped limbs. Wearing dark midnight-indigo shinobi wraps, subtle cool slate highlights, a flowing deep crimson-gold headband ribbon, and sharp calm eyes peeking above the mask. Bold crisp dark outlines, cel-shaded, transparent/white background, no ground shadow.

#### Prompt 2 — Peeking / Crouched Ninja (`ninja_hide_peek_side` — *for alpha-mask shadow flattening*)
> Create a single 2D game character sprite of the same lean stylized ninja in a cautious half-profile peeking/crouching pose—body tucked low and sideways as if peering around the edge of a tree trunk or stone pillar, one hand gripping the edge, headband ribbon tucked close. **Keep the eyes shadowed/closed under the hood (no bright white eyes drawn)** so eye glints can be layered separately in code. Same dark midnight-indigo outfit, bold crisp outlines, cel-shaded, clean silhouette edge, transparent/white background, no ground shadow.

#### Prompt 3 — Fast Action / Scatter Leap Ninja (`ninja_scatter_leap`)
> Create a single 2D game character sprite of the same lean stylized ninja mid-air in a fast acrobatic ninja leap/dash—knees tucked, body angled dynamically forward, dark cloak and crimson headband ribbon trailing behind for motion. Bold crisp outlines, cel-shaded, transparent/white background, no ground shadow.

#### Prompt 4 — 2.5D Carved Stone Obelisk (`obelisk_dormant`)
> Create a single 2.5D game prop sprite matching the mossy stone texture and ink-line weight of `ruin_debris.png`: a tall, sharp-edged weathered granite Japanese garden obelisk/monolith standing upright in 3/4 front-angled view (clear flat vertical side edges so a character can visibly hide behind it). Faint carved mystical runes on the front face and patches of soft green moss near the base. Bold outlines, cel-shaded, transparent/white background, no ground shadow.

#### Prompt 5 — 2.5D Pine / Dormant Sakura Tree (`tree_sakura_dormant`)
> Create a single 2.5D game prop sprite matching the game's stylized ink-outlined art style: a graceful, gnarled Japanese Zen garden cherry tree with a thick twisted dark trunk (wide enough to hide a small character behind!) and misty twilight branches holding only a few pale buds (mostly bare/dormant before blooming). 3/4 front-angled perspective, bold outlines, cel-shaded, transparent/white background, no ground shadow.

---

### Stage 1 — Full Sanctuary & Progressive Restoration Kit *(Generate After Vertical Slice Works)*

#### Prompt 6 — Blooming Zen Sakura Tree (`tree_sakura_blooming` — *Restored State*)
> Using the exact same trunk shape and perspective as the dormant garden tree, create the restored glowing version: lush, soft luminous pink-and-white cherry blossom clusters filling the canopy, warm golden-pink rim highlights, and a few loose petals gently drifting off the edges. Cheerful, serene, mystical storybook feel, matching the bold outlines and cel-shading of the reference sprites. Transparent/white background, no ground shadow.

#### Prompt 7 — Meditating Peaceful Ninja (`ninja_revealed_meditate` — *Sanctuary Completion State*)
> Create a single 2D game sprite of the same cute lean ninja sitting peacefully cross-legged in calm Zen meditation (or serenely playing a small bamboo flute), eyes gently closed with a peaceful expression. Same midnight-indigo outfit and crimson-gold headband, bold outlines, cel-shaded, transparent/white background, no ground shadow.

#### Prompt 8 — Stone *Tōrō* Lantern / Brazier (`brazier_unlit` & `brazier_lit`)
> Create 2 clean 2.5D prop sprites matching `ruin_debris.png`: a traditional mossy carved Japanese stone *tōrō* garden lantern on a sturdy pedestal (front-angled 3/4 view).  
> Version A (Unlit): Dark empty carved firebox window, cool twilight slate stone.  
> Version B (Lit): Warm glowing golden-amber flame inside the carved firebox casting soft warm highlights onto the stone rim and roof. Transparent/white background, no ground shadow.

#### Prompt 9 — Living Terracotta & Stone Guardians (`statue_terracotta_warrior` & `statue_komainu`)
> Create 2 separate 2.5D guardian statue sprites matching `miner.png` proportions and `ruin_debris.png` stone rendering:  
> 1. **Terracotta Warrior:** Compact, stout weathered clay/terracotta samurai-style statue standing stiffly at attention with cracked stone texture and blank carved eyes.  
> 2. **Stone *Komainu* Guardian:** Cute stylized mossy stone lion-dog statue seated proudly on a carved stone plinth.  
> Bold dark outlines, cel-shaded, transparent/white background, no ground shadow.

#### Prompt 10 — Zen Stacked Stone Cairn (`cairn_phases`) & *Kawarimi* Decoy Log
> Create 2 separate 2.5D prop sprites matching `ruin_debris.png`:  
> 1. **Zen Stacked Stone Cairn:** A low mossy stone plinth topped with three neatly balanced flat smooth river stones and a glowing pale-blue moonstone pebble crowning the top.  
> 2. ***Kawarimi* Ninja Decoy Log:** A cute stylized small carved wooden log tied with a tiny ninja headband/leaf on top (classic shinobi substitution decoy).  
> Bold outlines, cel-shaded, transparent/white background, no ground shadow.

#### Prompt 11 — Nocturnal Garden Critters (`critter_frog` & `critter_owl`)
> Create 2 separate cute stylized nocturnal critter sprites matching the game's bold-ink cel-shaded style (keep eyes closed/shadowed so shared eye-glint overlays fit cleanly):  
> 1. **Garden Toad/Frog:** Plump dark mossy-slate pond frog crouching calmly.  
> 2. **Little Bamboo Owl:** Compact dark indigo-brown horned owl perched stiffly with tucked wings.  
> Transparent/white background, no ground shadow.

---

## 8. Technical Engine Integration & Vertical Slice Plan

### Existing Engine Hooks Ready to Reuse
- **Braziers & Multi-Light Raycasting:** `puzzle.geometry?.braziers`, `litBraziers`, `extraLightSources`, and `extraLightPolygons` already exist in [GameInstance.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/components/GameInstance.tsx#L479-L516).
- **Smoke / Fog Overlays & Undo Serialization:** `inkFogEntities` and `buriedEntities` are already wired across [GameEntity.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/components/GameEntity.tsx), [GameInstance.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/components/GameInstance.tsx), and [saveState.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/saveState.ts).
- **Multi-Phase Cairns:** `getEntityMaxPhases` in [rules.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/rules.ts#L79-L83) tracks phased entities cleanly in [solver.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/solver.ts).
- **Sprites:** [registry.ts](file:///home/yoavh/code/antigravity/give_and_take/src/components/sprites/registry.ts) supports mixing raster `image` sprites with SVG overlays.

### Recommended Build Sequence
1. **Step 0 — Art-Coupled Vertical Slice:** Implemented in V1 (`public/sprites/` + `src/levels/ninja_garden/`).
2. **V2 — Multi-Screen Real Shadows, Fixed Lights & Sleight-of-Hand Ninjas (Current Priority):**
   - **Multi-Screen Vertical Terraces (`2.5`–`3` screens):** Expand from `1` cramped screen to spacious ascending terraces (`Bamboo Gate` → `Koi & Terracotta Courtyard` → `Moonlit Obelisk Summit`) so large 2.5D props and `25+` hiding spots breathe cleanly.
   - **Replace Handheld Lantern with Fixed Toggleable Light Points:** Remove the easily forgotten handheld lantern toggle; place **6–9 fixed clickable *Tōrō* Stone Lanterns / Braziers** across the terraces that players toggle `ON/OFF` directly on the map.
   - **Real Raycast Shadows (`visibility.ts`; the `CaveVisibility` overlay once named here lagged and is gone, see `VIEW_LESSONS.md`):** Give Obelisks, Trees, Boulders, and Statues real `ObstacleSegment` hulls so fixed lights and moonlight cast true dynamic shadow cones.
   - **Distinct Light Responses & Shiny Glints:**
     - **Shadow-only ninjas** are **exposed/caught by light** when a fixed light sweeps into their shadow cone.
     - **Cover-hiding ninjas** (behind solid 2.5D props) **duck and stay hidden** when nearby light is `ON`, requiring you to turn nearby light `OFF` to coax them out.
     - **Shiny items & uncovered eyes** glint brightly even at a distance whenever a fixed light shines toward them.
   - **Sleight-of-Hand Shuffle ("Where They WERE"):** Remove destination trajectory clues. On scatter, show a crisp smoke/peek burst at where unfound ninjas **were** (teaching hiding spots), then silently relocate them with a brief silent cooldown (`~1.5–2s`) before blinking again.
   - **Peeking-Over Art (`ninja_peek_over`):** Dedicated peeking-over-edge sprite (rotated `±90°` for comical sideways peeks behind pillars/trees).
   - **Dramatic Surrender & Progressive Zen Cairn:** Slow the ninja surrender/bow sequence (`~1.5s`) and build `zen_cairn` visually stone-by-stone from an empty mossy plinth (`0/N`) up to the glowing Moonstone Orb (`N/N`).
3. **V3 — Zen/Spa Stone Mechanics & Trading Depth *(After V2 Light/Ninja Loop Shines)*:**
   - Deepen the "Stone" half (zen/spa stone balancing rituals, shiny garden pickups traded with statues/ninjas, 4-slot inventory routing).
