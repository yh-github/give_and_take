# River Island — Visual World Bible & Topographic Blueprint

This document is the canonical geographical, ecological, and visual reference for **River Island** (spanning `home_village`, `waterfall_cove`, and its connection to `underground`, `deep_cave`, and the **Open Sea**).

---

## 1. Narrative Premise: The "DIY Wish"

- **The Setup:** The hero makes a classic wish (*Love*, *Riches*, or *a Castle*). Instead of granting it with magic, the Wish Granter takes a literal, DIY approach: pointing out *where* to find what the hero desires and telling them to go earn it themselves.
- **The Trusty Tent:** The hero starts on the south cape of the island in a **patchwork tent**—contrasting sharply with the warm, thatched cottages of the villagers (`hero_cottage.png`). That same trusty tent packs up and travels with the hero across the entire campaign (`CampIcon`).

---

## 2. The Island (December 2026 plan)

The island is **one large overland map** to explore, no longer a stack of screens. Concept painting: `home_island4.jpeg` (a sketch, not a contract). The plan is `src/levels/home_village/island/plan.ts`, in the painting's own coordinates, so a place is moved by looking at the picture. Walk it at **`?preview=island`**, or from the single-level menu. Every push to `main` puts it on the live site, phones included. `SCALE_X` and `SCALE_Y` set its size; it is about 12,000 by 18,000 world units, taller than the painting.

It is one of the first levels and still starts from nothing, but it no longer has to be an easy tutorial. It may add mechanics where they make it better.

```text
                 PEAK (snow, unclimbable)
          west stream      SNOW SPRINGS (end of the trail)
               |               |
               |          main stream
               |               |      COLD WOODS & RAFT YARD (timber may be cut here)
               |               |      ^ mountain trail, from the pastures
  WESTERN      |  DWARVEN    FALLS (secret way into the caves behind the water)
  WILDS        |   MINE       pool
 (overgrown)    \   |  TROLL BRIDGE       PASTURES
                 \  +-----/
     LUMBERJACK   river ---- village bridge ---- east road
      VILLAGE       \
                    delta, harbour bridge
     TREE FEYS'       HARBOUR: FISHERMEN & PORT
       WOODS          |
     YOUR TENT        open sea
```

### Places
- **Your tent:** south cape. The start.
- **Tree feys' woods:** between the tent and the harbour. **The feys allow no tree on the lowland to be cut.**
- **Lumberjack village:** west of the village bridge, next to its old clear-cut of stumps.
- **Fishermen & port:** around the harbour, on both sides of the delta.
- **Pastures:** the eastern hills, with the farm. The mountain trail starts here.
- **Troll Bridge:** just below the pool. The only way to the mine.
- **Dwarven mine:** in full view, carved gate, runes and braziers. On a ledge between the two streams.
- **The falls:** the river's one great drop. **The secret entrance behind the water skips the first cave level.** A faint path leads there from the mine, through the pines, to the west side of the falls and on behind the falling water (`PASSAGE` in the plan), where it ends: a way out on the other side would lead around the troll. **Nothing on the map marks the entrance;** in the game, reaching the spot opens a new screen, inside the cave behind the water. The water lands in a wide pool.
- **Cold woods & raft yard:** the shelf where it turns cold, beyond the feys' reach.
- **Snow springs:** the top of the mountain trail, where the brooks gather into the river.
- **Western wilds, north shore:** closed for now; room for later levels.

### The way off the island
Climb to the cold woods, cut timber, build the raft there (a tree cannot be carried far), ride the river down **over the falls**, under the bridges and out through the harbour. The fall gives the player another chance to notice the secret entrance; reaching it is done on foot, by the path.

Other ways on: the villages, a hike into forest and mountains (levels to be decided), or the caves.

### What stops the hero
Never an invisible wall. Every limit is something one can see, and the hero says what it is when asked to go there:

| Blocker | Where |
| :--- | :--- |
| Running water | Both streams and the river; crossed only at bridges |
| Steep rock | The mountain, sea cliffs, gorge walls |
| Wild growth | Western wilds, and both ways around the mountain |
| A troll | The Troll Bridge |

`tests/island_map.test.js` checks that these really close: with the troll in place the mine cannot be reached, and nobody can walk around the mountain.

### Legacy
`waterfall_cove` is legacy: the falls, the raft ride and the secret entrance belong to this map now. The level stays in the campaign until this map can take over its part, then it goes, together with `WaterfallRapidsMiniGame.tsx`. Do not build on it.

### Still open
- What the feys, lumberjacks and fishermen want, and the trades that lead to an axe, rope and the troll's toll.
- Is the raft ride fun? A first version is in the preview (`&start=yard`, `pool`, `village`, `bend`, `delta`). How it plays, and the steps to
  playable levels: `RIVER_ISLAND_LEVEL_PLAN.md`.
- `home_village` in the game is still the old two-zone level until this map replaces it.

---

## 3. Large Maps: Drawing and Camera

**The cost follows the screen, not the island.** The canvas is as large as the screen, never the map.

- **Ground** (`src/logic/terrain.ts`): a height grid seen at an angle: ground point (x, y) at height h is drawn at (x, y - h). Drawing, clicking and walking all use the same grid.
- **Ground tiles** (`src/components/terrain/groundTiles.ts`): the ground never changes, so it is painted once into 512-pixel tiles per zoom level, at most two per frame. Painting it live cost 12-31 ms a frame on an Intel UHD laptop; laying out tiles costs about 2.
- **Live every frame:** sea, river, cloud shadows, and all scenery sprites in one draw call.
- **Creatures** are DOM elements above the canvas, moved from the frame loop and not through React. Scenery in front of the hero is drawn again over them, see-through.
- **Zoom** (`src/logic/worldCamera.ts`): out to the whole map, in to 2x. Creatures shrink more slowly than the land (`creatureScale`), so they stay readable. Sea and underground levels keep the older zoom (`src/logic/zoom.ts`), which only zooms in.
- **Slow devices** get fewer pixels, not fewer frames: sharpness steps down when frames take too long.

---

## 4. River Visual & Rendering Architecture (Hybrid Pipeline)

To move beyond flat SVG strokes and match the warm-inked 2.5D storybook style of `bridge_troll_guarding.png`, `hero_cottage.png`, and `market_stall_red.png`:

1. **True 2D Isotropic Coordinates (`useIsotropicCoords: true`):** Prevents aspect-ratio stretching across viewports and enables smooth 2D camera panning.
2. **One river, one shape (`src/logic/riverCourse.ts`):** The river is a centre line from source to sea with a width at each point, plus rapids. A point with a `drop` is the lip of a ledge or waterfall: the water lands that many units straight down the screen, and later points continue from the landing. Falls are only visible where the river heads down the screen, so avoid them on stretches running sideways or up. `buildRiverCourse` turns that into geometry, and `riverPointAt` places rocks and props on it. Levels should draw their own part of the same course. The island's rivers are `STREAMS` in the island plan; the points in `RiverPreviewHarness` are a test course.
3. **Many arms, one water (`src/logic/riverNetwork.ts`):** Where rivers meet or split, `buildRiverNetwork` melts the outlines of all arms and the sea into one, so no bank runs through the water, and solves the current for the whole (potential flow: nothing crosses a bank, nothing is lost). Which channel gets how much, and the slack water at an island's tip, follow from the shape. To add an arm, start or end it well inside the other one, heading the same way. The shader's `NETWORK` variant follows that current. A `Pond` (`POOL` in the plan) is part of the same water: an uneven ellipse, wider than it is deep because we look at it from the side. A river that only grows wider looks like a bulge; use a pond.
4. **Headwaters (`src/logic/drainage.ts`):** Nobody draws the brooks. `erode` wears branching ravines into the mountain, `drain` works out where snowmelt gathers, and each brook runs down its own ravine into a stream. To steer them, change the land: `VALLEYS` in the plan. Narrow water gets a shaded groove for a bank, and brooks are not drawn from afar.
5. **Bridges** get one arch over each channel and piers on dry land only (`channelsUnder`), so the raft always has a clear way.
6. **Shader water (`src/components/river/RiverWater.tsx`):** A small WebGL2 shader, no library. `riverRenderer.ts` draws it under any camera, for `RiverWater` and the island alike. Water runs faster where the river narrows and slower by the banks, parts around rocks, is deep outside bends and shallow inside, and foams only where something causes it. Falls back to still water without WebGL2. See it at `?preview=river`. `home_village` itself still uses the older `RiverGorgeCanvas` until the map arrives.
7. **Hand-Painted 2.5D Gorge & Cliff Assets:** Modular cliff walls, wet dark-stone waterline ledges, mossy bank overhangs, and river boulders framing the canvas water so the gorge visibly drops *below* the ground plane.
