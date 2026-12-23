# River Island: from map to playable level

Status, December 2026: step 1 (the raft ride) can be played at `?preview=island&start=yard` (or `pool`, `village`, `bend`,
`delta`). The rest is a plan. The map itself is described in `RIVER_ISLAND_WORLD_BIBLE.md`.

## 1. One island, several small levels

The island is one map, but not one long level. **The great falls are the seam.** Everyone crashes there and is washed
ashore with nothing but the axe, so what comes after starts the same way for everybody, however the first part went.

| Level | Starts | Goal |
| :--- | :--- | :--- |
| **Build the raft** | At the tent, with nothing | Axe and rope in the lowland, timber in the cold woods, launch. Ends going over the falls |
| **Down the river** | At the pool, with the axe | Mend the raft, get past the ledges, out to sea |
| Later: **The mine** | At the Troll Bridge | Pay the troll; into the mine, or behind the falls |

- Each is generated, solved, saved, given a difficulty and tested **on its own**, at the length of today's levels. Nothing a
  player carries over can change the next one, so none has to be tested through another.
- People have new wishes in each level. The map is shared, and so is what one has learned about it.
- This is also how the campaign works today (`home_village`, then `waterfall_cove`), so no new structure is needed.
- Any part can be opened directly: from the level menu, and in the preview with `&start=`.
- Whether to grow into one large connected game stays open. Seams like this one can be removed later; splitting a mega-level
  afterwards would be much harder.

The mountain stays open. The troll guards only the mine.

## 2. The raft ride

**Rule: skill saves you a trade, and a trade saves you from needing skill.** Steering well means fewer repairs. Steering
badly never loses the game, it sends you ashore to trade. Someone who never steers at all can still finish.

### How it plays
- The raft drifts with the current and goes towards the finger (or the arrow keys). Nothing else.
- Rocks fill the lip of every ledge but for one stretch of smooth water. Through it: no harm. Anywhere else: a **crash**.
- **A spare rope tied to the raft takes one blow** and snaps. At most 2 fit.
- The first ledge, above the falls, only shakes the raft: it shows how it works.
- **The great falls are a crash for everyone.** There is no way around, and no rope helps.
- **In a crash everything goes into the water except the axe**, which hangs on the belt. Things float away one by one, rope first,
  logs last. The hero swims after what one taps, one thing at a time, so one saves the best and loses some.
  What floats and what sinks is not a question the player needs to think about: it all drifts off.
- Of the raft itself only a log can be saved. Its rope has snapped, so **every crash costs at least one rope**.
- One is washed ashore below the ledge, so no ledge is ever done twice.
- **Mending takes 1 wood + 1 rope.**

It should hurt, and never block. The puzzle is made solvable for someone who **crashes at every ledge and saves nothing**.

### Why it is still the trading game
- **The backpack has 4 slots.** Axe, wood and rope fill three. Taking spares down the river means leaving trade goods behind:
  that is the real decision, and it is made before the ride.
- **The fey rule gives the ride its tension.** Above the falls wood is free to anyone with an axe. Below them no tree may
  be cut, so wood has to be carried down, found or traded for.
- **A crash does not lead to a separate screen.** The hero stands on the bank of the same island, next to the same people:

| Landing | Wood | Rope |
| :--- | :--- | :--- |
| The pool, east bank | Driftwood among the reeds | Back down the path to the villages |
| Lumberjack village (between the last ledges) | Lumberjacks sell a log | Lumberjacks, at a worse price |
| The delta | Tree feys give a fallen branch for a favour | Fishermen |

No landing may lie between the two streams: that would lead around the troll to the mine.

### Calm water
Not every second needs a test. Between drops there are things to look at and to reach for: floating goods to
steer into (an ordinary item or a spare log, never one the puzzle needs), people waving from the bridges, and the glimpse
of something behind the falls.

### The river was changed for this
The ride began below the first ledge, 3 s before the falls, and had nothing in its last 18 s. Now it starts above that ledge,
the ledges are wider, and there is a new one before the harbour. From the pool to the sea takes 33 s when steered well.
Goods float in the calm stretches.

### Alternatives considered
- **Cutscene with a skip button:** cheapest, and the fallback if the prototype is no fun.
- **Preparation only, no steering:** purest trading, but it is still watching a raft for 40 s.
- **Real arcade game with lives:** punishes people who came for puzzles.

### Being kind
The smooth water is wider on Easy. After the first completed ride a **skip** is offered: the raft rides itself and crashes
at every ledge, so skipping costs repairs and is never the better choice. "Show Solution" uses the same.

## 3. The trading puzzle

```text
 LOWLAND (no felling)                    MOUNTAIN              RIVER                     HARBOUR
 forage, fish -> villagers -> AXE  --->  chop timber --\
 forage, fish -> villagers -> ROPE ----------------->  raft --> falls --> ledges --> out to sea
                      \--> spare rope, spare log ............... repairs ...../
 forage, fish -> villagers -> toll --> TROLL --> mine --> caves
                                               \--> behind the falls --> deeper caves (skips the first)
```

- **Who trades where:** lumberjacks have axes, fishermen have rope, the farm has food, the feys want favours. Fixed roles make
  a big map learnable; what each one *asks* for changes with every game.
- **Endings:** `sea` (raft), `mine` (first cave), `falls` (behind the water, straight to the deep cave).
- **Difficulty** comes from chain length, decoy traders, how many ropes a repair needs and how scarce rope is, and only a
  little from narrower tongues.

| | Easy | Normal | Hard | Expert |
| :--- | :--- | :--- | :--- | :--- |
| Trades for axe and rope | 1 each | 2 each | longer, sharing an item | longer, with traps |
| Repair | wood | wood + rope | wood + rope | wood + rope |
| Tongue | wide | normal | normal | narrow |
| Decoys | 0 | 2 | 3 | 4 |

- **Walking:** at the preview's pace, tent to village or harbour takes 11-12 s, and tent to the raft yard 25 s. Fine once, tiring
  when repeated. Errands should stay within one region, only the climb should be long, and a chest at the raft yard saves
  going back for a forgotten rope. Check this in play before adding any fast travel.

### Never stuck
- Wood is always to be had: free in the cold woods, as driftwood by the river. Rope can always be had for something
  that grows back (flowers, apples).
- The solver assumes the worst: a crash at every ledge, with everything but the axe lost. Anything better can only help.
- `tests/raft_ride.test.js` rides this way from start to end; the generated levels need the same test from every camp.

## 4. How it fits the engine

- **`raftRideEngine.ts`** (built) owns the ride: position, steering, ledges, crashes, what floats away, mending. Plain state, advanced by `tick`,
  randomness from the state. React only draws it. `bucketShuffleEngine.ts` is the pattern.
- **Level rules** (`rules.ts`): `launchRaft`, `steerRaft`, `repairRaft`; ride state in `levelState`, so a save in mid-river works.
  In the solver's abstract mode a ride is a single action that ends at the next landing.
- **New level id, `river_island`,** next to `home_village` until it is better than it. Replacing it is the last step.
- **Places for people** are named spots in `plan.ts`. The generator only picks among them and never builds the
  island (about 2 s). One test builds it once and checks that every spot can be walked to, on the right side of the troll.
- **The island builds in a worker** in the game, as `deep_cave` does, behind a loading picture.
- **The largest unknown is the view.** The current game screen thinks in percentages of a stack of screens, with its own
  walking and zoom; the island has world units, a terrain grid and its own camera. Proposal: a `LevelDefinition` may bring its own
  world view, and the island's is `IslandPreview` turned into a component that gets the game state and sends actions.
  The backpack, bubbles, menus, saves and undo stay shared. Step 2 must prove this before content is made.

## 5. Steps

Each one ends with something to play on the phone.

1. **Ride prototype** in the preview. *Done; is it fun?* If not: a cutscene with skip, and the rest of the plan stands.
2. **A tiny real level**, "Down the river": one fixed puzzle from the pool to the sea. Real backpack, bubbles, saves and undo on the
   island. Proves the view. It goes first because it is the shorter one and has the ride in it.
3. **The ride in the level:** crashes, repairs by trading, solver in worst-case mode.
4. **Generated puzzles:** roles, chains, decoys, four difficulties, the never-stuck tests, Level Checker baseline.
5. **The other endings:** troll, mine, the way behind the falls.
6. **Life and polish:** people moving about, sounds, the raft visibly coming apart, texts in Hebrew and English.
7. **Switch over:** the campaign starts here, old progress in `home_village` and `waterfall_cove` is carried over, and both old levels and
   `WaterfallRapidsMiniGame.tsx` are removed.

## 6. Decided

- The falls always break the raft.
- A crash throws everything but the axe into the water. The level must be solvable all the same.
- The way behind the falls opens the deep cave directly.
