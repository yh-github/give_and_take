# Home Village (`home_village`) Sprite & Visual Catalog

Status of hand-painted 2.5D sprites (`512×512` transparent RGBA PNGs) for **Home Village** (Act 1, Stage 1).

---

## 1. Completed & Wired Sprites (Live in `public/sprites/`)

| ID / Role | Sprite Path | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Hero Starter Cottage** (`CampIcon`) | [hero_cottage.png](../public/sprites/hero_cottage.png) | **Live** | Cozy thatched countryside starter hut replacing camp tent in Home Village |
| **Village Baker** (`baker`) | [village_baker.png](../public/sprites/village_baker.png) | **Live** | Chibi storybook baker holding wooden rolling pin |
| **Village Farmer** (`farmer`) | [village_farmer.png](../public/sprites/village_farmer.png) | **Live** | Straw-hatted orchard/farmstead farmer with wooden shovel |
| **Pier Fisherman** (`fisherman`) | [village_fisherman.png](../public/sprites/village_fisherman.png) | **Live** | Sou'wester angler with bamboo rod & dangling bobber |
| **Village Toolmaker** (`carpenter`) | [village_toolmaker.png](../public/sprites/village_toolmaker.png) | **Live** | Leather-apron craftsman with wooden mallet |
| **Orchard Apple Tree** (`forage_apple`) | [apple_tree.png](../public/sprites/apple_tree.png) | **Live** | Clickable tree with 6 bright red apples in foliage (stays standing after picking) |
| **Red Market Stall** *(Scenery)* | [market_stall_red.png](../public/sprites/market_stall_red.png) | **Live** | Modular crimson-and-cream striped market booth with blank counter & baskets |
| **Blue Market Cart** *(Scenery)* | [market_cart_blue.png](../public/sprites/market_cart_blue.png) | **Live** | Modular cobalt-blue-and-cream wheeled cart booth with brass balance scale |
| **Wooden Farm Wagon** *(Scenery)* | [farm_wagon.png](../public/sprites/farm_wagon.png) | **Live** | Spoked-wheel rustic farm wagon with burlap sacks & crate |
| **Hemp Rope** (`rope`) | [rope.png](../public/sprites/rope.png) | **Live** | Coiled braided hemp rope (shared item) |
| **Dwarf Prospector** (`miner`) | [miner.png](../public/sprites/miner.png) | **Live** | Chibi miner dwarf shared in North Woods |

---

## 2. Bridge + Option B Multi-Expression Troll (In Progress)

Base guarding pose is ready and cut out cleanly in `public/sprites/unused/`:

- **Guarding / Blocking (`Scary`):** [bridge_troll_guarding.png](../public/sprites/unused/bridge_troll_guarding.png) — Mossy cobblestone arched bridge with stone-skinned troll tucked inside the right dark arch and one giant clawed arm planted across the bridge deck.

### Remaining Troll Frames to Paint (Using `bridge_troll_guarding.png` as Pixel-Locked Reference)
- `bridge_troll_annoyed.png` — Angrier glaring eyes & bared-teeth snarl inside arch + giant hand clenched into a slamming fist across the roadway (triggered when player clicks past the blocked bridge).
- `bridge_troll_happy.png` — Clawed arm completely retracted off the deck; big toothy happy grin inside the arch.
- `bridge_troll_asleep_dark.png` — Arm gone, troll hidden in deep black archway beneath the bridge (paired with glowing blinking eyes → fully shut dark arch).

---

## 3. Remaining Sprites Queued Next (Characters, Natural Forage, Items, Props)

- **Natural Forage Props:** `orange_tree.png` (for orchard fruit variety), `wildflower_patch.png` (`forage_flower`), `forest_mushrooms.png` (`forage_mushroom` in Zone 2 North Woods), `picked_apple_tree.png` (subtle appleless post-harvest variant).
- **Wooden Signposts:** `signpost_fields_down.png` (`🌸/🍎 + ⬇️`) and `signpost_bridge_up.png` (`🌉/🧌 + ⬆️`).
- **Remaining Characters & Scenery Critters:** `dog` (Village Hound), `woodcutter`, `bear`, `nomad`, `fairy`, `knight`, `wizard`, plus passive farm critters (`chicken`, `goose`). *(Dropped emoji-placeholder `weaver`/`merchant` townsfolk — South Bank now uses the 4 painted villagers above + Hound.)*
- **Inventory & Guarded Items:** `apple`, `orange`, `flower`, `mushroom`, `egg`, `fish`, `bread`, `cheese`, `honey`, `bone`, `gold`, `axe`, `wood`, `flute`.
- **North Woods Trees & River Raft:** `timber_pine.png` + `timber_stump_log.png`, `raft_dock_vessel.png`.
