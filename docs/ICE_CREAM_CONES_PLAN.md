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
| **Flavor 6** *(optional)* | Lemon / Mango | Sunny golden yellow + citrus sheen | New |
| **Topping 1** | Cherry | Red cherry + curved stem (sits on top scoop) | Existing `cherries` theme |
| **Topping 2** | Sprinkles | Tiny rainbow dashes on top scoop | New |
| **Topping 3** | Choco Drizzle | Glossy zig-zag drizzle cap | New |
| **Topping 4** *(optional)* | Cookie Crumb / Wafer | Crunchy tan crumb or stuck-in cookie | Existing `cookie` theme |

*Tip:* Start art production with **1 Cone + 4 Flavors + 2 Toppings** — enough to prove the entire system before expanding.

### Block 3 — Minimal-Text Pictorial Constraint Language
Goal: **100% icon-driven** (automatically works in English, Hebrew, and every future language!). No sentences inside speech bubbles.

- **Cone skeleton:** A small vertical 3-slot cone outline (bottom = `1`, middle = `2`, top = `3`).
  - Filled scoop icon = **must be this flavor**.
  - Faint dashed `?` circle = **any flavor allowed**.
  - Topping drawn on the crown = **must have this topping**.
- **Rule badges** (compact pills beside the cone, max 1–2 per customer for 3-scoop cones):

| Rule | Picture / Symbol | Meaning |
| :--- | :--- | :--- |
| **Exact slot** | Cone with `🍓` on top, `?` below | Top scoop must be Strawberry |
| **At least N** | `≥2` + `🍫` | At least 2 scoops of Chocolate |
| **Exact N** | `=1` + `🍦` | Exactly 1 scoop of Vanilla |
| **Forbidden** | `🚫` / red `✕` over flavor or topping | None of this flavor/topping |
| **Either / Or** | `(🍓 / 🍒)` inside a slot or badge | Strawberry OR Cherry |
| **All different** | 3 mini-scoops with `≠` between them | No repeated flavors |
| **All same** | 3 mini-scoops with `=` between them | All 3 scoops identical |
| **Touching** | Vertical bracket `[🍓 \| 🍫]` | Directly adjacent (any order) |
| **Above** | `🍓 ↑ 🍫` | Strawberry somewhere above Chocolate |

- **Fallback tiny word set (only if playtesting proves an icon is unclear):**
  Keep it locked to at most 4 short labels: `TOP`, `NO`, `ANY`, `OR` (with translations in `src/strings.ts`). Avoid full phrases.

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
1. **Block 4 (Logic):** `iceCreamLogic.ts` + fast unit tests for all constraint types (works for both 3-scoop and 5-scoop).
2. **Block 2 (Placeholders → Art):** Clean SVG/CSS placeholder scoops, cone, and toppings first so we can iterate rapidly; swap in final hand-drawn PNGs seamlessly later.
3. **Block 3 (Constraint Bubble Component):** Visual renderer for cone skeletons + rule badges with live `✓` / fail feedback.
4. **Block 1 (Serving Area + Cone Builder Tray):** Interactive counter with configurable flavor/topping tubs, stock badges, build/undo/serve flow.
5. **Playtest Sandbox Mini-Level:** Drop 3–4 simple test customers around the counter with different reward chains and scarce tubs to feel the puzzle tension before scaling up!
