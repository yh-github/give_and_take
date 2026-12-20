# Sweet Alien World — Mini-Level 1: Ice Cream Cones Plan

> **Status:** Building-Blocks Planning
> **Parent Doc:** [`SWEET_ALIEN_WORLD_BRAINSTORM.md`](./SWEET_ALIEN_WORLD_BRAINSTORM.md)
> **Scope:** Build the reusable **3-scoop ice cream cone** building blocks first (also reusable for the future **5-scoop Spirits Alien tower**), before locking in final customer cast or level layout.

---

## 1. Core Gameplay Direction & Design Tension

**Chosen direction:** **Scoop-by-scoop builder (Option B) + fixed-supply / scarce resources.**

### Avoiding the "Tailored Cone" Trap
If the player can freely pick any flavor at any time with unlimited supply, they can simply tailor every cone directly to whichever customer they're looking at — removing the fun of noticing *"this cone satisfies multiple customers, who should get it?"*.

To keep the puzzle genuinely clever and true to Give & Take, we combine **two levers**:
1. **Scarce Supply (Resource Management):** Each tub at the serving area has a **limited scoop/topping count** for the level (e.g., `2× Strawberry`, `3× Chocolate`, `1× Mint`, `1× Cherry`). Spending scoops carelessly can leave a later customer impossible to satisfy.
2. **Order-Matters Rewards (Trading Chain):** Customers do **not** all just return generic money. Different customers give back **different things**:
   - a **missing flavor/tub unlock** (e.g., serving Customer C unlocks Blueberry),
   - a **topping** (e.g., serving Customer A gives you Cherries),
   - **extra scoops / refills** to replenish a scarce tub,
   - a **currency/treat** to pay Ice Cream Girl for the next scoop/cone, or
   - a **goal/quest token** needed to win.
   
   This creates real planning: *"Give this cone to C first → C gives me cherries → now I can build A's cone → A unlocks mint for B!"*

*(Optional twist to test later: a customer could give back a **pre-made cone** or force a **limited random draw** for specific trades, re-introducing the "which customer fits this cone?" moment.)*

---

## 2. The 4 Core Building Blocks

### Block 1 — Ice Cream Serving Area (UI Component)
A clean, playful ice cream counter/station that adapts smoothly across difficulty tiers:
- **Scalable tubs:** Supports variable flavor counts (e.g., `3` on Easy, `4` on Normal, `5–6` on Hard/Expert) and an optional **toppings row** (`0–3` toppings).
- **Difficulty framing:** Unused tubs for lower difficulties can either be **hidden** (compact counter) or shown **locked/empty** (hinting at what unlocks in harder modes or after serving a customer).
- **Stock badges:** Each tub clearly shows remaining supply (number badge or visual scoop depletion inside the tub) — zero guesswork.
- **Cone builder tray:** A vertical **3-slot cone** (scalable to `5` slots later for Spirits Alien) with simple **undo/pop** and **clear** so players can experiment freely without losing stock until they actually serve the cone.

### Block 2 — Scoop, Cone & Topping Art
All art must stay unmistakable even at small mobile sizes (**distinct color + distinct shape/texture** for colorblind friendliness):

| Category | Item | Visual Cue (Color + Texture/Shape) | Reuses Existing Asset? |
| :--- | :--- | :--- | :--- |
| **Base** | Waffle Cone | Golden crisscross grid (can grow taller/fancier for 5-scoop tower) | New |
| **Flavor 1** | Strawberry | Bright pink + tiny seed specks / swirl | New |
| **Flavor 2** | Chocolate | Rich cocoa brown + dark chip chunks | New |
| **Flavor 3** | Vanilla / Cream | Warm ivory + tiny vanilla bean flecks | New |
| **Flavor 4** | Mint / Pistachio | Pastel green + darker flecks / soft wave | New |
| **Flavor 5** | Blueberry | Deep berry purple-blue + glossy highlight | New |
| **Flavor 6** *(optional)* | Banana / Lemon | Sunny golden yellow + slight shine / banana flecks | New |
| **Topping 1** | Cherry | Red cherry + curved stem (sits on top scoop) | Existing `cherries` theme |
| **Topping 2** | Sprinkles | Tiny rainbow dashes on top scoop | New |
| **Topping 3** | Choco Drizzle | Glossy zig-zag drizzle cap | New |
| **Topping 4** *(optional)* | Cookie Crumb / Wafer | Crunchy tan crumb or stuck-in cookie | Existing `cookie` theme |

*Tip:* Start art production with **1 Cone + 4 Flavors + 2 Toppings** — enough to prove the entire system before expanding.

### Block 3 — Minimal-Text Pictorial Constraint Language
Goal: **Reuses the actual ice cream scoop & cone art** with dashed empty circles (`○`) for wildcards — zero extra symbol vocabulary to memorize. Every rule must work in **picture form**, optionally paired with a **tiny, consistent caption** (2–3 words) for instant clarity.

#### Core Visual Rule: Cone vs. No Cone
- **Drawn ON a cone (with dashed `○` wildcard slots) → Position matters!**
  - e.g., *"Banana on top"* = a 3-slot cone showing `[Banana]` in the top slot and dashed `○` circles in the middle and bottom slots.
- **Drawn WITHOUT a cone (loose scoop/badge) → Anywhere on the cone!**
  - e.g., *"Vanilla anywhere"* = a **single loose Vanilla scoop** (with optional subtle `≥1` or `↕` badge), **not** 3 separate cone permutations — much cleaner, avoids clutter, and scales identically from 3-scoop cones to the 5-scoop Spirits Alien tower.

#### Rule Badges (Compact Pills Beside/Under the Cone)
Max 1–2 constraints per customer for 3-scoop cones:

| Rule | Picture (Reuses Scoop Art) | Optional Short Caption |
| :--- | :--- | :--- |
| **Exact slot** | Cone with `Banana` on top, dashed `○` below | `Top: Banana` |
| **Contains (anywhere)** | Loose `Vanilla` scoop (no cone) | `Has Vanilla` |
| **At least N** | `≥2` + `Chocolate` scoop | `2+ Chocolate` |
| **Exact N** | `=1` + `Vanilla` scoop | `1 Vanilla` |
| **Forbidden** | `🚫` / red `✕` over scoop or topping | `No Cherry` |
| **Either / Or** | `(Strawberry / Cherry)` inside a slot or loose pair | `Berry OR Cherry` |
| **All different** | 3 mini-scoops with `≠` between them | `All different` |
| **All same** | 3 mini-scoops with `=` between them | `All same` |
| **Touching** | Vertical bracket `[Strawberry \| Chocolate]` | `Touching` |
| **Not touching** | Vertical dashed red bracket with `✕` between `[Strawberry \| ✕ \| Chocolate]` | `Strawberry, Chocolate apart` |
| **Above** | `Strawberry ↑ Chocolate` | `Above` |

#### Solver Safety & Trading Traps (Next Phase)
- **Non-contradictory customers:** Every generated customer's constraint set must pass `hasValidSolution(constraints, targetSlots, availableFlavors)` (guarantees zero impossible orders unless we ever intentionally add one later).
- **Trading traps (higher difficulties):** Deliberately give multiple customers overlapping constraints (e.g., two customers wanting Chocolate or the same anchor slot) so spending scarce stock on one creates real decisions for the rest of the order chain.

#### Bubble Size & Readability: Compact Bubble + Expanded Order Card
Because speech bubbles can get crowded (especially on mobile or for 5-scoop towers):
- **On the map:** Show a **compact icon-only bubble** above each customer so the scene stays clean and lively.
- **On click / hover / focus:** Expand into a larger **Order Card** with full-size pictorial constraints, optional **minimal-word captions** (short, consistent vocabulary in `src/strings.ts` for English & Hebrew), and live `✓` / fail feedback against the cone you're currently building.

### Block 4 — Pure Cone Logic & Constraint Evaluator
A small, framework-free module (e.g., `src/levels/sweet_alien_planet/iceCreamLogic.ts`) shared by both 3-scoop cones and the future 5-scoop tower:
- **Types:** `FlavorId`, `ToppingId`, `ConeState` (`{ scoops: FlavorId[]; topping?: ToppingId | null }`), `ConeConstraint` (discriminated union covering all rules above).
- **Functions:**
  - `evaluateConstraint(cone, constraint): boolean` — returns pass/fail for one rule (powers per-rule `✓` / shake feedback!).
  - `evaluateCone(cone, constraints): { ok: boolean; results: boolean[] }`
  - `canStillSatisfy(partialCone, targetSlots, constraints): boolean` — optional live hint/preview while building.
- **Unit-testable in milliseconds** inside the fast `npm test` suite.

---

## 3. Deferred Decisions (Intentionally Not Blocking)
These are important, just **not** blockers for building the 4 core blocks:
- Which specific aliens are the customers in Mini-Level 1.
- Whether customers stand in place or come and go (queue/wave style).
- Exact reward economy / win condition (e.g., serve all customers vs. collect their quest tokens for a final guardian).
- Animated sprites and Ice Cream Girl's movement between zones.
- Randomness twists (e.g., mystery tubs, random bonus toppings, or Bucket Shuffle feeding into this exact builder).

---

## 4. Suggested Build Order
*(Fits the refactored `definition.ts` pure-logic vs. `index.ts` UI-component split — zero React/DOM imports in logic, zero changes to other levels.)*
1. **Block 4 (Logic — done first):** `iceCreamLogic.ts` + fast unit tests (`tests/ice_cream_logic.test.js`) for all constraint types (works for both 3-scoop and 5-scoop).
2. **Block 2 (Placeholders → Art):** Clean SVG/CSS placeholder scoops, cone, and toppings first so we can iterate rapidly; swap in final hand-drawn PNGs seamlessly later.
3. **Block 3 (Constraint Bubble Component):** Visual renderer for cone skeletons + rule badges with live `✓` / fail feedback (expanded Order Card on hover/click).
4. **Block 1 (Serving Area + Cone Builder Tray):** Interactive counter with configurable flavor/topping tubs, stock badges, build/undo/serve flow.
5. **Playtest Sandbox Mini-Level:** When wiring into the map, add one optional UI-layer hook (`EntityBubbleComponent` on `index.ts` / `LevelDefinition`, never in `definition.ts`) so every other level stays 100% untouched.
