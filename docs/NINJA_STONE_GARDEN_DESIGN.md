# Ninja Stone Garden — Level & Art Design Specification

**Status:** Concept & Art Specification  
**Target Game:** *Give and Take* (Level 6 candidate)  
**Related Docs:** [GAME_DESIGN.md](file:///home/yoavh/code/antigravity/give_and_take/docs/GAME_DESIGN.md), [UNDERWATER_KRAKEN_DESIGN.md](file:///home/yoavh/code/antigravity/give_and_take/docs/UNDERWATER_KRAKEN_DESIGN.md)

---

## 1. Concept & Genre Fit

**Ninja Stone Garden** is a shadowy, mystical moonlit Zen courtyard level (with a playful nod to classic stylized Oriental/shinobi tropes) built around two intertwined themes: **hidden ninjas** and **ancient stones**.

### Why It Fits *Give and Take* (and the One Critical Guardrail)
*Give and Take* already blends its 4-slot deterministic trading engine and BFS solver ([solver.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/solver.ts)) with spatial and perception mechanics — radial darkness in *Underground*/*Abyssal Descent*, breath management and fish-chasing in *Under the Sea*, and an existing **1×–4× cursor-anchored zoom** ([zoom.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/zoom.ts)) that has not yet been used as a primary puzzle mechanic.

To keep **Ninja Stone Garden** firmly a **logic-puzzle-trading level** (rather than turning into a frustrating memory/reflex mini-game), it follows one core architectural guardrail:

> **Hiding is the discovery layer; trading remains deterministic.**
> 1. **Found = Unmasked & Stationary:** Once you spot and click a hidden ninja, they drop their disguise in a puff of smoke and **stay put** on their spot permanently to offer their trade (or hand over a starting item). You never lose track of a trade offer you already uncovered.
> 2. **Zone-Locked Scattering:** When unfound ninjas frantically scatter after a trade, they only swap among preset hiding spots **within their current zone**. Zone reachability never changes, so the BFS solver and "Show Solution" guarantees remain 100% intact.

*(Note: If the design ever shifts toward ninjas constantly fleeing even after discovery or requiring timed twitch-clicks before they vanish, that variant would work better as a standalone Hidden-Object/Stealth mini-game rather than a main Give and Take level.)*

---

## 2. Core Mechanics

### 2.1 Zero-Brightness-Dependency Shadow Camouflage
Hidden ninjas must **never** rely on subtle contrast differences (e.g., `#0b0e14` against `#080a0f`) that break on different monitors, room lighting, or display brightness settings.

- **Exact Color Parity:** Every shadow-hiding ninja renders in the **exact same color/fill** as the shadow cast by the stone prop or darkness layer around it (visually `0%` contrast difference inside shadow).
- **What Actually Gives Them Away (Shape & Motion Only):**
  1. **Silhouette Breaks:** A rounded hooded head bulging slightly off a sharp rectangular obelisk edge, a curved shoulder breaking a straight wall line, or a subtle notch/headband tail sticking out of a cairn.
  2. **Rare Micro-Movements:** Periodic slight head turns, cautious upward peeks, or subtle breathing shifts while mostly static.
  3. **Eye-White Glints:** Brief flashes where the **white of the ninja's eyes** opens for a split second before closing again. Flash frequency and duration scale with difficulty (longer/more frequent on Easy; rare, brief glints on Hard).

### 2.2 Zoom-Gated Spotting & Precision Clicking
- Many hiding spots expose only a **small fraction** of the ninja (e.g., the top curve of the hood, one eye peeking around an obelisk corner, or a crouched edge behind a lantern).
- **Click Hitbox Discipline:** Clicking the stone monument itself does *not* catch the ninja (plays a dull stone *clack* or subtle ripple). Only clicking the **exposed ninja silhouette** reveals them.
- At `1×` zoom, small exposures are too tiny to isolate reliably—forcing the player to **zoom in (`2×–4×`)** using [zoom.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/zoom.ts), inspect suspicious silhouettes and eye-glints, and click accurately.

### 2.3 Eye Adaptation (Light vs. Darkness / Night Vision)
A signature atmospheric + strategic mechanic linking lighting, stones, and ninja-hunting:

- **Lit Areas (Stone Lanterns & Moonlit Clearings):** Reveal stone architecture, stacked cairns, and terracotta statues in crisp detail so you can read paths and trade with stone entities easily.
- **Shadow Areas (Behind Obelisks, Bamboo Thickets, Garden Walls):** Where ninjas hide and dart.
- **Adaptation Curve (`adaptation` from `0.0` dazzled → `1.0` dark-adapted):**
  - Entering or standing near **bright light** quickly **unadjusts (dazzles)** your eyes (`adaptation → 0`).
  - **Worst Visibility = Darkness Right After Light:** When your eyes are dazzled, surrounding shadows crush detail — ninja eye-glint tells are suppressed/dimmed and subtle silhouette edges are obscured until your eyes slowly readjust over a few seconds in the dark.
  - **Staying Away from Light:** Walking and waiting in **darkness/shadows** builds full night vision (`adaptation → 1`), making brief eye-white flashes and subtle head movements crisp and catchable.
- **Gameplay Tension:** You must enter lit zones to inspect stone puzzles, light/use shrines, and trade with stone statues—then **retreat into the shadows** and let your eyes adjust to spot the ninjas watching from the dark.

### 2.4 The "Smoke-Scatter" Trigger
- **Trigger:** Whenever the player **completes a trade** (plus an optional free **Temple Gong / Wooden Clapper** in Zone 1 to let players test/rattle the garden without soft-locking).
- **Effect:** All *still-unfound* ninjas across the level panic for `~1.2–1.8s`:
  - Their eyes snap open briefly, smoke puffs pop, and they switch to their **Action / Leap pose**, visibly darting along a curved shadow/dashed arc to a different hiding spot **within their own zone** before tucking back into cover.
- **Player Payoff:** Each trade gives a thrilling momentary glimpse of where hidden ninjas were lurking and where they just relocated—turning the whole courtyard into a living clue board without breaking puzzle state.

### 2.5 The "Stone" Half: Stacking Cairns & Living Statues
To ensure *both* halves of "Ninja Stone Garden" drive real puzzle mechanics:

1. **Stone-Stacking Gates (Inverse Pickaxe / Multi-Phase):**
   - Instead of *breaking* rocks (`underground`, `deep_cave`), zone gates and bridges are **Collapsed Zen Cairns / Incomplete Stone Bridges** that you **build up** using the multi-phase pattern (`getEntityMaxPhases` in [rules.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/rules.ts#L79-L83)).
   - Example: Phase 1 `Mossy Boulder` → Phase 2 `Balancing Stone` → Phase 3 `Moonstone Capstone`. Carrying bulky stone pieces creates genuine **4-slot inventory** pressure alongside ninja tools.
2. **Living Stone & Terracotta Statues:**
   - Real stone guardians (`Terracotta Warrior`, `Stone Komainu`, `Mossy Tanuki`, `Stone Monk`) act as **stationary stone traders** that awaken (eyes/runes glowing jade) when given offerings (`Matcha Tea`, `Incense`, `Carved Chisel`, `Jade Seal`).
   - **Statue Deception:** A gallery row of 4 Terracotta Warriors might consist of **3 real statues and 1 ninja wearing a stone-textured disguise**—requiring close inspection (and dark-adapted eyes) to spot the subtle head tilt or eye blink.
3. **Interactive Stone Lanterns (Optional Zone 3 Twist):**
   - Lighting or extinguishing a `Stone Lantern` alters which corners are lit vs. shadowed—letting the player manage their own **eye-adaptation path** or flush a stubborn ninja out of a specific shadow pocket.

---

## 3. Level Structure, Items & Progression Sketch

### Zones (2.5–3 Screens Wide or 2 × 2 Courtyard)
1. **Zone 1 — Bamboo & Raked Sand Courtyard** *(Camp: Tea Pavilion)*
   - Gentle introduction: 1–2 obvious hiding spots (headband/eyes peeking over a boulder), 1 stone-stacking tutorial cairn, and a Stone Komainu gatekeeper.
2. **Zone 2 — Koi Pond & Terracotta Gallery** *(Unlocked by stabilizing the Stepping-Stone Cairn)*
   - Dense rows of terracotta statues, stacked stone towers, and lit vs. shadowed corridors testing **Eye Adaptation** + **Zoom Spotting**.
3. **Zone 3 — Obelisk Grove & Moonlit Shrine** *(Unlocked by awakening the Twin Obelisk Gate)*
   - Tall monoliths casting deep angular shadows; master shinobi hiding behind obelisk edges; culminates in the **Living Stone Shogun / Grand Moonstone Obelisk** goal.

### Proposed Item Pool (Ninja + Stone + Hybrid)
- **Stone / Zen Items:** `Raked Pebble`, `Balancing Stone`, `Mossy Boulder`, `Terracotta Mask`, `Carved Chisel`, `Jade Seal`, `Moonstone`
- **Ninja / Mystic Items:** `Shuriken`, `Smoke Bomb`, `Bamboo Flute`, `Origami Crane`, `Shadow Scroll`, `Matcha Tea`
- **Hybrid Items:** `Obsidian Kunai`, `Stone Lantern`, `Flint & Steel`

---

## 4. Art & Model Specification

The visual success of this level depends heavily on **clear, readable silhouettes** and **pose variety** rather than heavy frame-by-frame animation. Below is the minimum sprite kit needed.

### 4.1 Ninja Pose Kit (Core Models)

| Asset ID | Pose & Usage | Visual & Technical Requirements |
| :--- | :--- | :--- |
| **`ninja_revealed`** *(1–2 variants)* | **Full-Body Revealed Pose** — Standing tall with folded arms or in a respectful half-bow after being caught. | Crisp dark-indigo/slate outfit, subtle fabric folds, visible headband/scarf, optional variant with a straw *kasa* hat or elder/master sash for Zone 3. Remains stationary at trade nodes. |
| **`ninja_scatter`** | **Fast Action / Leap Pose** — Mid-air tucked flip or low sprint dash with trailing scarf/cloak. | Dynamic diagonal silhouette (single static pose translated along a curved arc with a brief smoke trail during Smoke-Scatter; no sprite-sheet animation needed). |
| **`ninja_hide_over`** | **Hiding Pose A: Peeking Over** — Upper crown of hooded head + brow peeking vertically over a horizontal edge (boulder, wall, lantern cap). | Rounded hood dome + subtle headband knot/tail. **Color rule:** Body rendered as pure flat silhouette mask (`#000000` on transparent) so the engine tints it to the **exact** shadow color. |
| **`ninja_hide_side`** | **Hiding Pose B: Peeking Sideways** — Vertical half-profile (edge of hood, one shoulder, slight katana hilt or scarf tip) leaning out from behind a vertical edge (obelisk, pillar, bamboo). | Distinct asymmetric silhouette that breaks straight vertical stone edges when zoomed in. Pure flat shadow-mask silhouette. |
| **`ninja_hide_crouch`** | **Hiding Pose C: Crouched / Stone-Mimic** — Tightly tucked rounded silhouette mimicking a boulder or crouched terracotta statue. | Blends into stacked cairns or statue rows; giveaway is the subtle round hood curve or slight head-shift animation. |
| **`ninja_eyes_overlay`** | **Decoupled Eye-White Flash** — Tiny glowing/crisp white stylized eye slits (two variations: forward-looking pair & sideways single/pair peek). | **Separate layer from body** (SVG path or tiny transparent PNG). Lets the engine toggle/pulse eye blinks by difficulty and fade them dynamically based on **Eye Adaptation** without needing animated body sheets. |

> [!IMPORTANT]
> **Art Pipeline Rule for Shadow Blending:**  
> Do **not** bake dark-gray shading or soft ambient glows into the *hiding* ninja poses (`ninja_hide_*`). Ask external generators for **flat, solid black (`#000000`) crisp silhouettes on a clean transparent background** (or clean vector SVGs). That way, CSS/SVG styling in the game engine can match the hiding ninja's fill color to the exact RGB of the surrounding garden shadows—guaranteeing **zero brightness dependency** across all monitors.

### 4.2 Stone, Statue & Environment Kit

| Asset | Role | Notes |
| :--- | :--- | :--- |
| **Stacked Zen Cairns (Phases 0–3)** | Zone gate / bridge / puzzle monument | 3–4 modular or phased states (empty plinth → base stone → mid stack → balanced glowing capstone). |
| **Terracotta / Stone Statues** | Stationary traders & statue decoys | Front/3/4 view matching the game's perspective: Stone Komainu, Terracotta Warrior, Mossy Tanuki. Separate tiny jade-glow eye overlay for "awakened" state. |
| **Shadow Obelisks & Stone Lanterns** | Hiding cover & light sources | Tall sharp-edged obelisks (contrast well with *rounded* ninja heads!) and stone *tōrō* lanterns with lit/unlit states. |
| **Smoke Puff & Bamboo Shadow Props** | VFX & foreground cover | 2–3 stylized ink-wash smoke puffs for reveal/scatter bursts. |

---

## 5. External Art Generation Prompts

Copy-paste these prompts into **Gemini Chat**, **Flow**, **Claude Code (SVG)**, or an image generator. Keep the **Style Anchor** identical across all prompts so assets look cohesive.

### Style Anchor (Prepend or Keep Consistent)
> **Style:** Stylized 2D game sprite for a mystical moonlit Japanese Zen stone garden, clean crisp vector-like edges, charming hand-crafted storybook-meets-mystic-orient look, 3/4 top-down adventure game perspective (matching clean flat-shaded indie puzzle sprites), **pure transparent background (or solid `#FFFFFF` if transparency isn't supported, with zero drop shadow on the ground)**.

---

### Prompt 1 — Full-Body Revealed Ninja (`ninja_revealed`)
> Create a single 2D game character sprite of a stylized mystical ninja standing calmly in a respectful slight bow (hands together or one hand near katana hilt), full body visible, centered. Wearing dark midnight-indigo shinobi wraps, subtle slate-gray highlights, a flowing dark crimson/gold headband ribbon, and calm sharp eyes peeking from the hood. Clean crisp outlines, no background scenery, no ground shadow, transparent background, 2D adventure game sprite style.

### Prompt 2 — Fast Action / Scatter Leap Pose (`ninja_scatter`)
> Create a single 2D game sprite of the same stylized mystical ninja in a dynamic mid-air acrobatic leap/dash pose—body tucked forward, knees bent, cloak and headband ribbon trailing behind for motion. Dark midnight-indigo/black silhouette with minimal rim-light accent on the scarf edge so it reads clearly in motion. Clean crisp edges, centered, no background, no ground shadow, transparent background.

### Prompt 3 — Hiding Silhouettes (`ninja_hide_over`, `ninja_hide_side`, `ninja_hide_crouch`)
> *(Best generated as clean SVGs via Claude Code/Gemini Chat, or flat silhouette PNGs)*
>
> Create a set of 3 separate minimal flat-silhouette 2D game sprites (pure solid `#000000` black fill, NO internal shading, NO eyes, NO outlines, crisp sharp edges on a transparent background):
> 1. **Peeking Over:** Just the top rounded dome of a ninja hood with two tiny pointed headband knot tips peeking over a flat bottom crop line.
> 2. **Peeking Sideways:** Side-edge profile of a ninja's hooded head, one shoulder, and a tiny katana-hilt tip peeking rightward out from a straight vertical left crop edge.
> 3. **Crouched Stone-Mimic:** A tightly curled, crouched ninja silhouette shaped almost like a smooth garden boulder, with only the subtle rounded hood curve and faint knee/ribbon notch hinting it is a person rather than a rock.

*(Note: Keeping eyes omitted from Prompt 3 is intentional—we render `ninja_eyes_overlay` cleanly in SVG/CSS in-engine so eye-blinks and Eye Adaptation work smoothly!)*

### Prompt 4 — Terracotta & Stone Garden Props
> Create 4 separate 2D game prop sprites in a clean stylized moonlit Zen garden art style (3/4 top-down adventure perspective, crisp edges, cool slate/mossy stone palette, transparent background, no cast shadows):
> 1. **Tall Carved Stone Obelisk:** Sharp angular weathered granite monolith with faint mystical runes and moss at the base (straight crisp silhouette edges).
> 2. **Stone Lantern (*Tōrō*):** Traditional mossy carved Japanese garden stone lantern with an empty dark firebox window (unlit version).
> 3. **Terracotta Warrior Statue:** Weathered clay/stone ancient guardian statue standing stiffly at attention, cracked stone texture, neutral blank carved eyes.
> 4. **Zen Stacked Stone Cairn:** Three balanced flat river stones stacked neatly on a low stone plinth, topped with a small glowing pale moonstone pebble.

---

## 6. Engine Integration Notes (When Ready to Prototype)

1. **Sprite Registration:** Add new assets to [registry.ts](file:///home/yoavh/code/antigravity/give_and_take/src/components/sprites/registry.ts) (both `kind: 'image'` for external PNGs and `kind: 'svg'` for shadow-matched silhouettes + blinking eye overlays).
2. **Level Module:** Create `src/levels/ninja_garden/` and register it in [src/levels/index.ts](file:///home/yoavh/code/antigravity/give_and_take/src/levels/index.ts), following the pattern of `shipwreck` and `underwater`.
3. **State Separation (Clean Solver Boundary):**
   - Puzzle state in [solver.ts](file:///home/yoavh/code/antigravity/give_and_take/src/logic/solver.ts) only tracks `defeated`, `inventory`, `zone` gates, and stone-stacking `maxPhases`.
   - UI/runtime state tracks `discoveredNinjaIds: Set<string>`, `hidingSlotByNinjaId: Record<string, number>`, `eyeAdaptation: number` (`0..1`), and scatter animation timestamps.
   - If the player triggers **"Show Solution"** on an undiscovered ninja step, pulse/highlight the stone prop holding that ninja's current hiding slot so hints always remain helpful.
