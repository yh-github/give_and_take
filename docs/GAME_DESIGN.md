# Give and Take — Game Design Overview

*Give and Take* is a procedurally generated, logic-based puzzle-trading adventure. This document explains the core rules, design constraints, and all **5 current levels** so a game designer can understand how the game works and pitch or design new levels conceptually.

---

## 1. Core Gameplay & Design Constraints

Every level in *Give and Take* is built around a shared puzzle engine:

- **Give-and-Take Trading**: The player's primary verb is **trading**. Entities (characters, creatures, chests, or obstacles) display what item(s) they require and what item they give in return (or what path they unlock).
- **4-Slot Unique Inventory**: The player can carry at most **4 unique item types** at once (identical items stack in the same slot). Because space is tight, deciding what to carry, what to trade away, and in what order to visit entities is central to every puzzle.
- **Zones & Gatekeepers**: Levels are divided into **zones** separated by barriers (bridges, rockfalls, ship bulkheads, depth/form requirements). Satisfying a gatekeeper or clearing an obstacle unlocks new zones.
- **Procedural Generation + Guaranteed Solvability**: Every playthrough is procedurally generated from a seed within the level's rules and entity/item pools. A built-in **Breadth-First Search (BFS) solver** verifies every generated puzzle is solvable before the player sees it (and powers the in-game "Show Solution" hint).
- **Difficulty & Misdirection**: Levels scale by increasing quest chain length (`targetSteps`), adding branching/dead-end trades, or adding stateful/tricky special entities (e.g., Hounds, Moles, Giant Clams).

### Reusable Mechanics Palette

When designing a new level, you can mix and match existing mechanics or propose new ones that fit cleanly into the trading/navigation loop:

| Mechanic | How It Works | Used In |
| :--- | :--- | :--- |
| **Zone Gatekeepers** | An entity blocks passage to the next zone until its trade is satisfied. | `river_crossing`, `underground`, `deep_cave` |
| **Pickaxe & Rockfalls** | Destructible rock barriers block corridors; requires finding/managing Pickaxes. | `underground`, `deep_cave` |
| **Darkness (Radial)** | A raycast "flashlight/torch" limits visibility; walls and rocks cast shadows. | `underground`, `deep_cave`, `shipwreck` |
| **Air Management** | A breath meter (`MAX_AIR = 10`) drains underwater and refills at the surface or air pockets. | `underwater`, `shipwreck` |
| **Transformation** | The Sea Witch transforms the hero between Human and Mermaid/Merman, gating which areas or goals are reachable/survivable. | `underwater`, `shipwreck` |
| **Fish Catching** | Catching fish from the river or chasing/timing fish schools in reefs for trade fodder. | `river_crossing`, `underwater` |
| **Murky Water** | Depth-based visibility attenuation that clears or shifts as you explore. | `underwater`, `shipwreck` |
| **Special Stateful Entities** | Entities with extra interaction rules beyond a static trade (e.g., `dog`, `mole`, `clam`). | All levels |
| **Procedural Cavern + Encounters** | Fully procedural `3 x N` cavern layouts blended with handcrafted set-piece encounter rooms. | `deep_cave` |

> [!TIP]
> For an example of brainstormed mechanics that were intentionally *deferred* (and why), see [backlog_underwater.md](file:///home/yoavh/code/antigravity/give_and_take/docs/backlog_underwater.md).

---

## 2. The 5 Current Levels

### 1. River Crossing (`river_crossing`)
- **Theme**: Lush forest, mountain backdrop, and a river divided by a bridge.
- **Layout**: Single-screen 2-zone map.
- **Key Mechanics**:
  - **Troll Gatekeeper**: Blocks the bridge between Zone 1 and Zone 2 until you satisfy its demand.
  - **Fishing**: Catch fish in the river to use as trading items.
  - **Hound (`dog`)**: Special entity template in the forest trader pool.
- **Goal**: Trade across the forest, satisfy the Troll to cross the bridge, and reach the goal in Zone 2.

### 2. Underground (`underground`)
- **Theme**: Dark subterranean mine and caverns.
- **Layout**: Handcrafted 2.5-screen vertical descent (`isVertical: true`).
- **Key Mechanics**:
  - **Radial Darkness**: Raycast flashlight/torchlight; cave walls and rocks cast real-time shadows.
  - **Pickaxe & Rocks**: Rock barriers block passages and must be cleared with Pickaxes.
  - **Mole (`mole`)**: Special subterranean entity.
- **Goal**: Descend through multiple rock-blocked layers in the dark to reach the treasure at the bottom.

### 3. The Abyssal Descent (`deep_cave`)
- **Theme**: Deep procedural cavern system with curated set-piece rooms.
- **Layout**: Fully procedural vertical cavern (`3 x N` slot grid, scaling with difficulty), generated asynchronously in a Web Worker.
- **Key Mechanics**:
  - Inherits **Radial Darkness**, **Pickaxes**, and **Moles** from `underground`.
  - **Difficulty Presets & Knobs**: Players/designers can tune depth (`rows`), branching, spurs, decoys, pickaxe surplus, backtracking, and torch radius.
  - **Set-Piece Encounters**: Blends procedural tunnels with handcrafted encounter modules (e.g., Guardian Lair, Mushroom Grotto, Rope Chasm Bridge).
- **Goal**: Navigate the procedural abyss, solve multi-branch cave trades, and reach the bottom vault.
- **Deep Dive**: See [procedural_underground_design.md](file:///home/yoavh/code/antigravity/give_and_take/docs/procedural_underground_design.md).

### 4. Under the Sea (`underwater`)
- **Theme**: Sunlit ocean surface, coral reefs, and deep ocean trench.
- **Layout**: 3.5-screen vertical ocean descent.
- **Key Mechanics**:
  - **Air Management**: Surface to refill air while exploring shallow reefs.
  - **Schools of Fish**: Interactive fish-catching in reef habitats; fish are traded to **roaming surface boats** for human trinkets.
  - **Mermaids & Sea Witch Transformation**: Trade human trinkets to circling Mermaids for Mermaid Song, then trade with the Sea Witch to transform so you can survive the deepest zones.
  - **Giant Clams (`clam`) & Deep Sea Traders**: Hermit Crabs, Octopuses, and the Sunken Galleon Vault.
- **Goal**: Transform to reach the deepest trench, retrieve the **Sunken Crown**, and return to the surface and un-transform to win.

### 5. Ship Wreck (`shipwreck`)
- **Theme**: A crashed, flooded galleon resting on the seabed with a trapped dry air pocket in the bow.
- **Layout**: 2D multi-screen map (`2.2` screens wide × `1.25` screens tall) with tilted hull walls and interior bulkheads.
- **Key Mechanics**:
  - **Starts Transformed**: Unlike *Under the Sea*, the hero starts on the seabed **already transformed as a Merman** (`startsTransformed: true`).
  - **Hybrid Cave + Ocean Tension**: Combines **Air Management** and **Murky Water** with **Radial Darkness** (`hasDarkness: 'radial'`) and solid **Hull Walls/Bulkheads** (`hasWalls: true`).
  - **Seabed & Flooded Hold Trading**: Salvage Glowing Kelp, Starfish, Gold Doubloons, and Brass Spyglasses; trade with Giant Clams, Hermit Crabs, and Octopuses.
  - **Form-Gated Finale**: Gather treasures for the Sea Witch on the seabed to become **Human**, then enter the dry, windowless **Bow Air Pocket** (which requires Human form) to unlock the **Captain's Treasure Chest** and claim the **Sunken Crown**.
- **Goal**: Become Human and unlock the Captain's Treasure Chest inside the bow air pocket.

---

## 3. Pitching a New Level (Conceptual Checklist)

If you're designing a new level concept, answering these 6 questions is all engineering needs to evaluate and prototype it:

1. **Setting & Fantasy**: What is the realm, and what is the player's visual/thematic journey?
2. **World Shape**: Single-screen, vertical descent/ascent, horizontal trek, or 2D multi-screen?
3. **Zones & Barriers**: How are zones separated (e.g., locked gates, destructible obstacles, environmental hazards, form requirements)?
4. **Core Loop & Unique Twist**: What is the 1–2 sentence mechanical twist beyond standard item trading? (e.g., light, air, transformation, moving traders, timed/spatial mini-game)
5. **Entities & Item Pool**: Who are the traders/obstacles, what do they want, and what is the final goal?
6. **Inventory Tension**: How does the **4-slot inventory limit** create interesting choices or backtracking in this level?
