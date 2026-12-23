# River Island: from map to playable level

Status: plan, December 2026. Nothing here is built yet. The map itself is described in
`RIVER_ISLAND_WORLD_BIBLE.md`; walk it at `?preview=island`.

## 1. The level in one paragraph

Wake at the tent with nothing. Trade in the lowland villages for an axe and rope. Climb to the cold woods, the only place
where trees may be cut, and build a raft. Ride it over the falls and down the river, repairing it with what you
carry and what you can trade for on the banks, and leave through the harbour. The troll and the mine are another way out.

The mountain stays open. The troll guards only the mine.

## 2. The raft ride

**Rule: skill saves you a trade, and a trade saves you from needing skill.** Steering well means fewer repairs. Steering
badly never loses the game, it sends you ashore to trade. Someone who never steers at all can still finish.

### How it plays
- The raft drifts with the current. Hold the left or right side of the screen (or the arrow keys) to steer. Nothing else.
- Every ledge has one smooth, dark tongue of water; the rest is foam and rocks. Through the tongue: no harm.
  Anywhere else: a hard landing.
- The raft has **lashings**, shown as ropes on the raft itself, not as a meter. A plain raft has 2; each extra rope tied
  on before launch adds 1, up to 4. A hard landing snaps one.
- **The great falls always snap one**, however well you steer, and the hero says so before launching. This makes the
  preparation matter and teaches the rule once, in a place where it is expected.
- At 0 the raft breaks up and washes ashore at the nearest landing, on the bank it was closer to.
- **Repair: 1 wood + 1 rope** gives a plain raft again (Easy: wood only). It starts *below* the ledge that broke it, so no
  ledge is ever repeated, and the number of wrecks can never exceed the number of drops.
- A wreck **never takes items from the backpack**. Losing items to a slip of the thumb could make the puzzle
  unsolvable, and feels unfair.

| Raft at launch | After the falls | Then |
| :--- | :--- | :--- |
| 2 lashings (plain) | 1 | Any hard landing is a wreck |
| 3 | 2 | One mistake is forgiven |
| 4 | 3 | Two mistakes are forgiven |

### Why it is still the trading game
- **The backpack has 4 slots.** Axe, wood and rope fill three. Taking spares down the river means leaving trade goods behind:
  that is the real decision, and it is made before the ride.
- **The fey rule gives the ride its tension.** Above the falls wood is free to anyone with an axe. Below them no tree may
  be cut, so wood has to be carried down, found or traded for.
- **A wreck is not a separate screen.** The hero stands on the bank of the same island, next to the same people:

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

### The map needs a change for this
Measured in the preview today: the ride takes 40 s. The great falls come after 2.7 s, before anyone has learned to
steer, and only two small ledges follow, at 18 s and 22 s, leaving nothing for the last 18 s. So:
- Launch higher, above the ledge that already exists just upstream of the raft yard. It becomes the harmless lesson.
- Move the two ledges apart and add one in the lower river, before the delta: about one event every 7-10 s.
- Three arms in the delta: the choice of arm can be the last bit of steering, easy or with a reward.

### Alternatives considered
- **Cutscene with a skip button:** cheapest, and the fallback if the prototype is no fun.
- **Preparation only, no steering:** purest trading, but it is still watching a raft for 40 s.
- **Real arcade game with lives:** punishes people who came for puzzles.

### Being kind
Steering is slow and wide on Easy. After the first completed ride a **skip** is offered: the raft rides itself and takes a
hard landing at every ledge, so skipping costs repairs and is never the better choice. "Show Solution" uses the same.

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
- Driftwood washes up again and again, and rope can always be had for something that grows back (apples, fish).
- The solver assumes the worst: every ledge taken badly. If that can be won, any better ride can too.
- Tests check that from *every* landing, with *any* backpack, a repair can be reached.

## 4. How it fits the engine

- **`raftRideEngine.ts`** owns the ride: position, steering, lashings, ledges, landings. Plain state, advanced by `tick`,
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

1. **Ride prototype** in the preview: map changes, steering, lashings, wreck, repair from a pretend backpack. Engine file and tests
   from the start, so nothing is thrown away. **Then decide:** is it fun? If not, cutscene with skip; the rest of the plan stands.
2. **A tiny real level:** `river_island` registered, with one fixed puzzle: axe, rope, timber, raft, sea. Real backpack, bubbles, saves and
   undo on the island. Proves the view.
3. **The ride in the level:** wrecks, landings, repairs by trading, solver in worst-case mode.
4. **Generated puzzles:** roles, chains, decoys, four difficulties, the never-stuck tests, Level Checker baseline.
5. **The other endings:** troll, mine, the way behind the falls.
6. **Life and polish:** people moving about, sounds, the raft visibly coming apart, texts in Hebrew and English.
7. **Switch over:** the campaign starts here, old progress in `home_village` and `waterfall_cove` is carried over, and both old levels and
   `WaterfallRapidsMiniGame.tsx` are removed.

## 6. To decide

Defaults are in the text above; each can still change.

1. Should the falls always cost a lashing? (Plan: yes.)
2. Should a wreck keep the backpack safe? (Plan: yes.)
3. Should the deep cave open directly for whoever finds the way behind the falls? (Plan: yes, that is the reward.)
