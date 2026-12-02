# Ninja Stone Garden — Level & Art Design Specification

**Status:** Finalized Concept & Pre-Implementation Spec (Design + Tech/Art Reviewed)  
**Target Game:** *Give and Take* (Level 6 candidate)  
**Related Docs:** [GAME_DESIGN.md](file:///home/yoavh/code/antigravity/give_and_take/docs/GAME_DESIGN.md), [UNDERWATER_KRAKEN_DESIGN.md](file:///home/yoavh/code/antigravity/give_and_take/docs/UNDERWATER_KRAKEN_DESIGN.md), [cave_sprites_wiring_plan.md](file:///home/yoavh/code/antigravity/give_and_take/docs/cave_sprites_wiring_plan.md)

---

## 1. Concept & Genre Fit

**Ninja Stone Garden** is a shadowy, mystical moonlit Zen courtyard level (with a playful nod to classic stylized Oriental/shinobi tropes) built around two intertwined themes: **hidden ninjas** and **ancient stones**.

### Architectural Guardrail (Keeping It a *Give and Take* Logic Puzzle)
*Give and Take* is a deterministic 4-slot trading puzzle verified by a BFS solver ([solver.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/solver.ts)). To ensure stealth and misdirection **enhance** deduction rather than fighting it:

> **Hiding is the discovery layer; trading remains deterministic.**
> 1. **Found = Unmasked & Stationary:** Once you successfully spot and catch a hidden ninja, they drop their disguise in a smoke burst and **stay put permanently** to offer their trade (or hand over an item). Players never lose a trade offer they already uncovered.
> 2. **Zone-Locked Scattering:** When unfound ninjas frantically scatter, they only swap among preset hiding spots **within their own zone**. Zone reachability never changes, keeping the BFS solver and "Show Solution" guarantees 100% intact.

---

## 2. Core Mechanics

### 2.1 The 3-Light Tactical Loop (Lantern ↔ Moonlight ↔ Braziers)
Unlike underground caves (total absence of light), this is an **above-ground moonlit courtyard** where managing *three* distinct light sources drives the stealth-puzzle loop:

1. **Handheld Lantern (`ON`) — *Long-Range Scouting & Stone Reading***
   - Illuminates nearby stone statues, cairn slots, and paths in full color, **and** projects faint stray light far enough across the courtyard to make **reflective eyes glint** in distant shadows.
   - **Stealth & Dazzle Cost:** Carrying a lit lantern keeps your eyes **light-adjusted** (crushing subtle details in nearby dark) **and** warns ninjas away—if you approach a hidden ninja with the Lantern `ON`, they clamp their eyes shut and tuck completely inside cover.
2. **Lantern `OFF` (Moonlight) — *Dark Adaptation & Stalking***
   - Once you spot distant eyes (or a suspicious stone), turn the Lantern `OFF` (or park it at camp) and walk into the moonlit shadows.
   - **Move-Based Eye Adaptation:** Instead of a real-time timer that encourages sitting idle, adaptation tracks **moves** (`adaptation` recovers over `1–3` moves in darkness, resetting when entering bright light). Entering darkness right after bright light temporarily obscures faint shadow silhouettes and eye blinks; once dark-adapted, ninjas feel safe enough to **peek again**, letting you approach and catch them.
3. **Third-Party Stationary Light (Braziers / Stone Lanterns) — *Anchors & Shadow Flushing***
   - Lighting a fixed **Brazier** creates a permanent warm light pool without dazzling you everywhere you walk:
     - **Reading Anchor:** Keeps stone-stacking shrines or terracotta galleries lit so you can inspect trades without holding a lantern.
     - **Distant Glint Beacon:** Illuminates across an obelisk row so you can sit safely in cool moonlit darkness (eyes adapted!) and watch distant ninja eyes catch the warm amber glow.
     - **Shadow Flush:** Lighting a brazier directly beside a shadow monument eliminates that shadow pocket, forcing any ninja hiding there to **Smoke-Scatter** to darker cover.

### 2.2 Zero-Brightness-Dependency Camouflage & Identical Eyes
Hidden ninjas must **never** rely on faint color/contrast differences (`#0b0e14` vs. `#080a0f`) that break across monitor brightness settings.

- **Rod-Vision Shadows:** Unlit courtyard regions render in desaturated, low-contrast moonlit grayscale with subtle ambient grain—turning up screen brightness reveals no hidden details.
- **Exact Shadow Parity:** Until exposed, hiding ninjas render as **100% flat shadow-matched silhouettes** (`0%` contrast difference against their stone/shadow cover).
- **Identical Eye-White Glints:** Both hidden ninjas and nocturnal wildlife critters use the **exact same crisp white eye-slit graphic**. Rather than relying on forced zooming (`1×–4×` remains available as a normal camera convenience, not a required chore), players distinguish ninjas from wildlife through **behavior and light reaction**:
  - **The Lantern Test:** Shine your Handheld Lantern toward suspicious eyes from mid-range—**ninjas clamp shut and vanish**, whereas **frogs/owls keep blinking** unbothered.
  - **Positional Tells:** Critters perch near grass, bamboo tips, and pond edges on a steady beat; ninjas hug **stones, obelisks, and terracotta statues** and occasionally shift/tilt their rounded hood silhouette.

### 2.3 Environmental Noise & Misdirection
- **Wind, Drifting Leaves & Swaying Plants:** Soft or gusty wind moves dry leaves and sways bamboo/grass across the dim courtyard, creating natural visual noise that masks faint ninja peeks. (Purely visual; never blocks clicks or obscures found traders.)
- **Nocturnal Wildlife Critters (Frogs / Owls / Garden Cats):** Change perches every few moves with identical blinking eyes:
  - **Easy / Normal:** Clicking a critter causes a harmless *croak/hoot* and hop.
  - **Hard / Expert:** Startling a critter alerts the courtyard and **triggers a Smoke-Scatter** across all unfound ninjas.
- **Smoke-Scatter & *Kawarimi* Misdirection:**
  - **Triggers:** Completing any trade, lighting a brazier that flushes a spot, an optional free **Temple Gong** in Zone 1, or (on Hard+) startling a critter.
  - **Effect:** Unfound ninjas pop smoke puffs and dash visibly (in their **Action/Leap** silhouette) along curved shadow arcs to new hiding spots in their same zone.
  - **Hard-Mode Misdirection:** A lingering **Smoke Cloud** obscures the scatter zone for `1–2` moves, or a **Kawarimi wooden log / pebble decoy** appears briefly where a ninja just fled.

### 2.4 The "Stone" Half: Stacking Cairns, Living Statues & Inventory Rules
- **Incremental Stone-Stacking Cairns (Zone Gates & Shrines):**
  - Instead of breaking rocks with a pickaxe, players *assemble* collapsed Zen cairns and bridges across multiple visits (e.g., `Mossy Boulder` → `Balancing Stone` → `Jade Seal` → `Moonstone Capstone`).
  - Uses multi-phase progression (`maxPhases` / incremental checklist slots): filled slots light up solidly while empty slots show carved stone outlines—zero text needed.
- **Living Stone & Terracotta Statues:**
  - Real statues (`Stone Komainu`, `Terracotta Warrior`, `Mossy Tanuki`) are stationary stone traders that awaken (jade-lit eyes/runes) when given offerings (`Matcha Tea`, `Carved Chisel`, `Jade Seal`).
  - A terracotta row may mix **real statues with a disguised ninja** blending in until dark-adapted observation reveals a blink or subtle head shift.
- **Carried-Item Stealth Conditions (`✗` / `✓`):**
  - Certain shy Master Ninjas or Shadow Shrines display a **Lantern Prohibition (`✗ Lantern`)** (refusing to trade while lit light is carried—solved by turning the lantern off or parking it at camp), while stone gates may accept **Pass-Through (`✓ Jade Seal`)** checks without consuming the relic.

---

## 3. Difficulty Scaling Matrix

| Parameter | Easy | Normal | Hard / Expert |
| :--- | :--- | :--- | :--- |
| **Eye-Adaptation Cooldown** | `1` move | `2` moves | `3` moves |
| **Ninja Eye-Glint Cadence** | Frequent & longer blink | Moderate | Rare, brief micro-glint |
| **Wind & Drifting Leaves** | Gentle / sparse | Moderate breeze | Gusty / dense leaf noise |
| **Critter Misdirections** | `0–1` (harmless hop) | `1–2` (harmless hop) | `2–3` (**triggers Smoke-Scatter!**) |
| **Smoke-Scatter Extras** | Clear arc dash | Brief smoke puff | Lingering 1–2 move smoke + *Kawarimi* log |

---

## 4. Game Design Edge-Case Rules (Pre-Implementation Decisions)

1. **Walking Toward a Hidden Ninja with Lantern `ON`:**
   - Clicking an unfound ninja while your Lantern is `ON` moves the hero toward them, **spooking** the ninja into ducking completely inside cover (or scattering within its zone) instead of unmasking—teaching *"turn off your lantern before sneaking up."*
2. **Handheld Lantern Ergonomics:**
   - **Recommended:** Treat the Lantern as a **1-slot inventory item with a zero-cost `ON/OFF` toggle** (click lantern in inventory or HUD toggle), and allow parking it at the Tea Pavilion Camp when a slot or strict stealth (`✗ Lantern`) requires an empty hand.
3. **Undo & Save Parity:**
   - Snapshot `discoveredNinjaIds`, `ninjaSlotMap`, `lanternOn`, `adaptationMoves`, and `smokeCloudIds` inside the existing move history (`historyStack`) and save state ([saveState.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/saveState.ts)) so Undo cleanly reverts Hard-mode critter scatters.
4. **"Show Solution" Hints:**
   - If the next solution step points to an undiscovered ninja, highlight the **stone prop holding that ninja's current hiding slot** (and pulse the Lantern `OFF` toggle if the player is currently holding light).

---

## 5. Level Structure & Item Pool

### Zones (`2.2 × 1.25` or `2.5 × 1` Courtyard)
1. **Zone 1 — Bamboo & Raked Sand Courtyard** *(Camp: Tea Pavilion)*  
   Teaches Lantern `ON/OFF`, eye adaptation, first obvious ninja peek, and a 2-stone tutorial cairn.
2. **Zone 2 — Koi Pond & Terracotta Gallery** *(Unlocked by completing the Stepping-Stone Cairn)*  
   Dense terracotta statue rows, pond-side frog critters, and brazier anchors for mid-range eye scouting.
3. **Zone 3 — Obelisk Grove & Moonlit Shrine** *(Unlocked by awakening the Twin Obelisk Gate)*  
   Tall sharp-edged monoliths casting deep angular shadows; Master Ninjas; ends at the **Living Stone Shogun / Grand Moonstone Obelisk**.

### Item Pool (Ninja + Stone + Hybrid)
- **Stone / Zen:** `Raked Pebble`, `Balancing Stone`, `Mossy Boulder`, `Terracotta Mask`, `Carved Chisel`, `Jade Seal`, `Moonstone`
- **Ninja / Mystic:** `Shuriken`, `Smoke Bomb`, `Bamboo Flute`, `Origami Crane`, `Shadow Scroll`, `Matcha Tea`
- **Hybrid / Light:** `Handheld Lantern`, `Flint & Steel`, `Obsidian Kunai`

---

## 6. Art & Model Specification

### 6.1 Proportions & Style Alignment
Inspecting existing sprites ([miner.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/miner.png) and [sea_witch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sea_witch.png)) shows the game's house style uses **oversized expressive heads, bold ink outlines, and crisp cel-shading** (`~509×509` transparent PNGs).
- **Keeping Ninjas Agile (Not Stout):** Keep the large stylized head and bold outlines so ninjas match the game and remain readable on the map, **but** use a slightly taller **~2.5–3 head** ratio with **narrow shoulders, slim tapered torso/wraps, and a trailing scarf/headband** (closer to `sea_witch.png`'s slender proportions than `miner.png`'s wide torso).

### 6.2 "Full-Color First → Alpha-Flattened Shadow Mask" Pipeline
Creating hiding poses in **full color first** and deriving their **shadow-flattened mask** solves both polish and brightness-independence:

1. **Draw/Generate Full-Color Sprite (`ninja_hide_*_color.png`):** Clean cel-shaded pose (crouched, peeking sideways, peeking over) with **no eyes baked in** (or eyes cleanly separate).
2. **Derive Exact Shadow Silhouette (`ninja_hide_*_shadow`):** Flatten the sprite's opaque alpha pixels in-engine (CSS `brightness(0)` + shadow tint, SVG `<feColorMatrix>`, or a pre-processed alpha-mask PNG/SVG) to the **exact RGB of the garden shadow**.
   - **Zero brightness-cheat risk:** Zero internal shading or highlights leak through while hidden.
   - **Bonus Reveal Polish:** When caught, the shadow silhouette can flash briefly into the **full-color crouched/peeking sprite** inside the smoke puff for `~0.3s` before standing in the **full-color revealed bow pose**!

### 6.3 Required Sprite & SVG Kit

| Asset ID | Form / Tool | Purpose |
| :--- | :--- | :--- |
| **`ninja_revealed`** *(1–2 variants)* | Full-color PNG (Gemini / Flow) | Standing tall / respectful slight bow; optional *kasa* straw hat or Master sash variant. |
| **`ninja_scatter`** | Full-color PNG + shadow-flattened mode | Mid-air tucked leap/dash with trailing scarf (translated along curved shadow arc). |
| **`ninja_hide_over`** | Full-color PNG → flattened shadow mask (or SVG) | Rounded hood dome + headband knot peeking vertically over a horizontal edge. |
| **`ninja_hide_side`** | Full-color PNG → flattened shadow mask (or SVG) | Vertical half-profile (hood edge, shoulder, tiny katana hilt) leaning out from an obelisk edge. |
| **`ninja_hide_crouch`** | Full-color PNG → flattened shadow mask (or SVG) | Tightly tucked stone-mimic crouch blending into boulders/terracotta rows. |
| **`eyes_overlay`** | **Inline React SVG** | **Single shared eye-white slit layer** used by both hidden ninjas and wildlife critters; opacity/blink animated cleanly by difficulty & Eye Adaptation. |
| **Critters (`frog`, `owl`)** | Full-color PNG / SVG + shadow mask | Perched silhouettes around ponds/bamboo; share `eyes_overlay` when hidden in shadow. |
| **Stone & Garden Props** | Full-color PNGs + SVG gates | Carved Obelisk, Stone Lantern/Brazier (lit/unlit), Terracotta Warrior, Stone Komainu, Stacked Cairn (phases `0–3`), Smoke Puff & *Kawarimi* Log. |

---

## 7. External Art Prompts (Gemini Chat / Flow)

> **Reference Upload Tip:** Always attach [miner.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/miner.png), [sea_witch.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/sea_witch.png), and [ruin_debris.png](file:///home/yoavh/code/antigravity/give_and_take/public/sprites/ruin_debris.png) as visual style references when generating PNGs.

### Shared Style Anchor
> Stylized 2D adventure game sprite matching the attached reference images: bold crisp dark ink outlines, clean cel-shading, slightly enlarged expressive head (~2.5–3 heads tall) on a **lean, slender, agile body**, 3/4 top-down game perspective, centered, **pure transparent background (zero ground shadow, zero scenery)**.

1. **Revealed Ninja (`ninja_revealed`):**  
   > Full-body stylized mystical ninja standing in a calm, respectful half-bow (hands together or near katana hilt). Lean agile build, dark midnight-indigo shinobi wraps, subtle slate highlights, dark crimson headband ribbon, expressive sharp eyes. Clean outlines, transparent background.
2. **Scatter Action Pose (`ninja_scatter`):**  
   > Same lean stylized ninja in a dynamic mid-air acrobatic leap/dash pose, knees tucked, cloak and headband ribbon trailing backward for speed. Crisp silhouette, transparent background.
3. **Full-Color Hiding / Peeking Poses (`ninja_hide_*_color` — mask-ready):**  
   > Same lean stylized ninja in 3 separate full-color sprites **(keep eyes closed or covered by hood shadow so eye-glows are added separately in code)**:  
   > (a) **Peeking Over:** Top rounded hood dome + headband tips peeking above a straight horizontal bottom edge.  
   > (b) **Peeking Sideways:** Hooded head edge, one narrow shoulder, and katana hilt peeking rightward from a vertical left edge.  
   > (c) **Crouched Stone-Mimic:** Tightly curled crouched pose shaped almost like a rounded garden boulder.
4. **Stone & Garden Props:**  
   > Separate clean props matching `ruin_debris.png`: (1) Tall sharp-edged granite **Obelisk** with faint moss/runes; (2) Traditional stone **Brazier / *Tōrō* Lantern**; (3) Stiff **Terracotta Warrior** statue; (4) **Stacked Zen Stone Cairn** (3 flat river stones + pale moonstone top).

---

## 8. Technical Integration & Readiness Check

### Existing Engine Hooks Ready to Reuse
- **Braziers & Multi-Light Raycasting:** `puzzle.geometry?.braziers`, `litBraziers`, `extraLightSources`, and `extraLightPolygons` already exist in [GameInstance.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/components/GameInstance.tsx#L479-L516).
- **Smoke / Fog Overlays & Undo Serialization:** `inkFogEntities` and `buriedEntities` are already wired across [GameEntity.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/components/GameEntity.tsx), [GameInstance.tsx](file:///home/yoavh/code/antigravity/give_and_take/src/components/GameInstance.tsx), and [saveState.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/saveState.ts).
- **Multi-Phase Cairns:** `getEntityMaxPhases` in [rules.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/rules.ts#L79-L83) already tracks phased entities cleanly in the BFS solver.
- **Sprites:** [registry.ts](file:///home/yoavh/code/antigravity/give_and_take/src/components/sprites/registry.ts) supports mixing `kind: 'image'` and `kind: 'svg'` assets per entity ID.

### Recommended Implementation Milestones
1. **Milestone 1 — Level Skeleton & Solver:** Create `src/levels/ninja_garden/`, register in [src/levels/index.ts](file:///home/yoavh/code/antigravity/give_and_take/src/levels/index.ts), build 3 zones + item/trade pool + incremental stone-stacking cairns, and verify BFS solvability in Vitest.
2. **Milestone 2 — 3-Light Loop & Eye Adaptation:** Wire Handheld Lantern `ON/OFF` + move-based `adaptation` + `litBraziers` + desaturated rod-vision shadow layer.
3. **Milestone 3 — Stealth, Smoke-Scatter & Critters:** Add zone-locked hiding slots, shared `eyes_overlay`, Lantern-approach spook check, Smoke-Scatter arcs + *Kawarimi* logs, wind leaves, and Hard-mode critter alarms.
4. **Milestone 4 — Art Polish:** Wire generated PNGs + alpha-flattened shadow masks into [registry.ts](file:///home/yoavh/code/antigravity/give_and_take/src/components/sprites/registry.ts).
