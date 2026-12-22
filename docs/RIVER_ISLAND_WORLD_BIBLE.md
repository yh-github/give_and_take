# River Island — Visual World Bible & Topographic Blueprint

This document is the canonical geographical, ecological, and visual reference for **River Island** (spanning `home_village`, `waterfall_cove`, and its connection to `underground`, `deep_cave`, and the **Open Sea**).

---

## 1. Narrative Premise: The "DIY Wish"

- **The Setup:** The hero makes a classic wish (*Love*, *Riches*, or *a Castle*). Instead of granting it with magic, the Wish Granter takes a literal, DIY approach: pointing out *where* to find what the hero desires and telling them to go earn it themselves.
- **The Trusty Tent:** The hero starts on the humble outskirts of Home Village in a **patchwork tent**—contrasting sharply with the warm, thatched cottages of the villagers (`hero_cottage.png`). That same trusty tent packs up and travels with the hero across the entire campaign (`CampIcon`).

---

## 2. Island Hydrology & Elevation Profile

River Island is a small (~2–3 km) mountainous island with a **granite/volcanic peak in the northwest**, sloping south into **terraced village hills and a reef-ringed Trading Harbor**, and dropping sharply on the **east coast into steep coastal cliffs**.

```text
  NW: HIGH MOUNTAIN PEAK (~400m) ── Snowmelt / Spring
       │
       ▼  [Small Waterfall #1: Highland Cascade]
  NORTH WOODS PLATEAU (~200m) ── Home Village [Zone 2]
       │
       ▼  (River carves NW → SE into bedrock)
  STEEP-BANKED RIVER GORGE (~170m) ── Spanned SW ↔ NE by the Troll Bridge
       │                               • Fishing ledge on South Bank
       │                               • Timber Raft Dock in calmer SE eddy
       │
  ═════╧═══════════════════════════════════════════════════════════════
       ▲  (Climb uphill from Market/Harbor to reach the Bridge!)
  HOME VILLAGE HILLS & MARKET (~140m → 20m) ── Home Village [Zone 1]
       │
       ▼
  SW TRADING HARBOR & CARGO JETTY (0m) ── Reef-ringed merchant cove
                                          (Unsafe outer reefs prevent sea exit)

  ─── OFF-MAP EAST / SOUTHEAST (Downstream from Raft Dock) ───────────
       │
       ▼  [Eastern Rapids Canyon (~165m → 65m)]
          • Small Waterfall #2 (Upper Chute Drop)
          • Small Waterfall #3 (Lower Chute Drop)
          • Calm bank pockets (berries, trout)
       │
       ▼  [THE BIG WATERFALL (~65m → 0m)]
  WATERFALL COVE (Sea Level, 0m)
       ├── Hidden Cavern behind the falling curtain → Underground → Deep Cave
       └── Gravel sandbar & sea outlet → Open Sea (Underwater / Shipwreck / Mist Island)
```

---

## 3. Zone-by-Zone Geography & Inhabitant Ecology

Who you meet reflects *where* on the island you are—ordinary folk in the harbor and market, woodsfolk and wildlife in the plateau forest, and fantastical or reclusive characters in the misty crags and caverns.

### A. NW Mountain Peak & Highland Cascade *(~400m → 200m)*
- **Topography:** Dark granite crags, snowmelt tarn, and **Small Waterfall #1** plunging down into the upper forest basin. Only the misty base of this cascade appears at the top-left edge of `home_village`.
- **Inhabitants:** *Hermit Wizard*, *Dwarf Prospector* (mining quartz/ore veins), *Nomad* (arriving via the high mountain pass).

### B. North Woods Plateau *(~200m — `home_village` Zone 2)*
- **Topography:** Pine-shaded highland bench with mossy boulders, clearings, and wild mushrooms. Along its southern rim, the river cuts a deep **NW → SE** gorge.
- **Inhabitants:** *Woodcutter*, *Bear* (foraging/fishing near upper eddies), *Forest Fairy* (sunlit mossy glade), *Wandering Knight*.
- **Raft Dock:** Tucked into a calmer rocky eddy on the NE bank **downstream (SE) of the Troll Bridge**, right before the canyon steepens into rapids.

### C. The Troll Gorge *(~170m — Mechanical Divide)*
- **Topography:** A **steep-banked, fast-rushing stone gorge** flowing **NW → SE**. Narrow enough to be spanned cliff-to-cliff in a single stone arch (`bridge_troll_guarding.png`, whose roadway crosses **SW ↔ NE**).
- **Visibility in `home_village`:** The river is primarily visible here as the dramatic **NW → SE gorge** dividing Zone 1 from Zone 2 (plus the NW cascade tip and the SE rapids bend past the Raft Dock)—avoiding any artificial river strip down the side of the Market.
- **Inhabitants:** *Bridge Troll* (tucked inside the dark arch), plus *Pier Fisherman* on a wooden riverside ledge on a calmer south-bank shelf.

### D. Home Village Hills, Market & Trading Harbor *(~140m → 0m — `home_village` Zone 1)*
- **Climbing North = Climbing Uphill:**
  1. **Upper Ridge Switchback (~140m):** Stone-stepped hillside trail climbing from the Market up to the Troll Bridge abutment.
  2. **Market Plaza Terrace (~90m):** Cobblestone crossroads with modular stalls (`market_stall_red.png`, `market_cart_blue.png`), farm wagon, *Baker*, *Toolmaker*, *Village Hound*, and villagers' thatched cottages (`hero_cottage.png`).
  3. **Orchard & Terraced Meadows (~50m):** Sunlit southern slopes with apple/orange trees, wildflowers, farm animals, and the *Farmer*.
  4. **Your Trusty Tent (~45m):** Pitched in a modest grassy turnout on the outskirts of town.
  5. **SW Trading Harbor & Cargo Jetty (0m):** A weathered timber jetty in a rocky cove where passing merchant skiffs offload outside trade goods—hemmed in by **jagged outer reefs and rough surf**, explaining why you cannot simply sail away from town and must build a raft upriver instead.
- **Difficulty Scaling (Future 2D Map):** On **3–4★**, side roads open horizontally to the Harbor Jetty, Orchard slopes, and outer woodland loops. On **1–2★**, natural blockers (e.g., cargo spill/rockslide or fallen pine) trim the outer spurs into a tighter guided route without changing the island's shape.

### E. Eastern Rapids Canyon & Waterfall Cove *(`waterfall_cove`)*
- **Rapids (`WaterfallRapidsMiniGame`):** Steep pine-walled canyon carrying the raft through **Small Waterfalls #2 & #3** (chute drops) and calm bank eddies.
- **The Big Waterfall & Cove (0m):** The river leaps off the eastern coastal cliff into a turquoise sea-level lagoon inhabited by *River Otters, Mossy Turtles, Cliff Beavers, Mist Sprites, Cove Angler*, and *Dwarf Scouts* guarding the hidden cavern behind the falls.

---

## 4. River Visual & Rendering Architecture (Hybrid Pipeline)

To move beyond flat SVG strokes and match the warm-inked 2.5D storybook style of `bridge_troll_guarding.png`, `hero_cottage.png`, and `market_stall_red.png`:

1. **True 2D Isotropic Coordinates (`useIsotropicCoords: true`):** Prevents aspect-ratio stretching across viewports and enables smooth 2D camera panning.
2. **One river, one shape (`src/logic/riverCourse.ts`):** The river is a centre line from source to sea with a width at each point, plus rapids. A point with a `drop` is the lip of a ledge or waterfall: the water lands that many units straight down the screen, and later points continue from the landing. Falls are only visible where the river heads down the screen, so avoid them on stretches running sideways or up. `buildRiverCourse` turns that into geometry, and `riverPointAt` places rocks and props on it. Levels should draw their own part of the same course. The points in `RiverPreviewHarness` are a test course until the island map exists.
3. **Shader water (`src/components/river/RiverWater.tsx`):** A small WebGL2 shader, no library. Water runs faster where the river narrows and slower by the banks, parts around rocks, is deep outside bends and shallow inside, and foams only where something causes it. Falls back to still water without WebGL2. See it at `?preview=river`. `home_village` itself still uses the older `RiverGorgeCanvas` until the map arrives.
4. **Hand-Painted 2.5D Gorge & Cliff Assets:** Modular cliff walls, wet dark-stone waterline ledges, mossy bank overhangs, and river boulders framing the canvas water so the gorge visibly drops *below* the ground plane.
