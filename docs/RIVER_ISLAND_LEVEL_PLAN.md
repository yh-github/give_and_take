# River Island: from map to playable level

Status, December 2026: steps 1, 2, 3 and 5 are built. `home_island` is in the single-level menu, with generated puzzles, four difficulties and
three ways to win: the mine, the raft over the falls, and the way behind them.
The raft ride can still be tried at `?preview=island&start=yard` (or `pool`, `village`, `bend`, `delta`).
The user's verdict: far too easy, too many words, and it does not use the game's own parts. So the level comes first, the ride later.
The map itself is described in `RIVER_ISLAND_WORLD_BIBLE.md`.

## 1. The level: Home Island

It takes the place of `home_village`. Same heart: **start with nothing, trade up to what the troll wants, then to what the
mine wants.** The map gives it more than one way out.

```text
 TENT, nothing
   |  apple, flower, fish
   v
 villagers: 1-3 trades  (the shared start)
   |
   +--> TROLL (two things) --> mine ledge --+--> DWARF at the gate --> the mine       (underground)
   |                                        +--> behind the falls, with a light -->   (deep_cave)
   |
   +--> AXE + ROPE --> cold woods, 4 logs --> raft --> over the falls --> next level  (sea)
```

- **The raft branches off before the troll, the secret way after it** (for now; the raft's side may still change). The map already says so: the mountain trail does not
  cross the Troll Bridge, and the path behind the falls starts at the mine.
- **The shared start ends in a choice.** Its last good is wanted both by the troll and by whoever has the axe. Paying one does not
  block the level, it picks the way out.
- **Each ending is solved by itself from the start**, as `waterfall_cove` does for its two. "Show Solution" shows the shortest
  one that is still possible.
- **The raft ends this level at the falls.** The ride down to the sea is a second, short level **on the same map**, in the place of
  `waterfall_cove`: everyone lands in the pool with only the axe, so it can be generated, saved and tested by itself.

### What we take from `home_village`

| | Now | On the island |
| :--- | :--- | :--- |
| **Keep** | Start with nothing; a flower, fish from the river | Same, near the tent and the village bridge |
| | Troll wants two things, one of them from a chain | Same |
| | Raft: 4 logs + rope. The logs are chopped from trees, the axe is kept | Same (the preview's 1 log + 1 rope goes; that is the price of a repair) |
| | Backpack of 4, chest, undo, bubbles, Show Solution | Same code |
| | Painted baker, farmer, fisherman, toolmaker, prospector; what each may ask for | Same, at home: farm, harbour, lumberjack village. The prospector is the dwarf at the mine |
| | Hounds, decoys, traps on Hard and Expert, step targets | Same generator ideas |
| **Change** | The troll guards the woods, so everyone meets it | It guards the mine; the raft goes without it |
| | Woodcutter, bear, fairy north of the river | Lumberjack village, cold woods, feys' woods |
| | Cottage | The tent |
| | One endless apple tree | Several around the map, 3-4 low-hanging apples each. Picked ones grow back after a while |
| | Trees may be cut anywhere north | Only in the cold woods; a fey stops you elsewhere |
| | Nomad, knight, wizard in the northern woods | Still in the cast, on the troll's far side |
| **Drop** | Stacked screens, canvas gorge, SVG bridge and raft | |

### Part of the game, not a preview
- **No words.** Everything the preview's hero says goes. What is wanted shows as the item in a bubble, as everywhere else; what is
  refused is a shake and a gesture; what to do on the raft is shown by the water.
- **The game's items**, such as `rope.png`, its backpack, chest, flying items, sounds and trade bubbles. No bar or button of the ride's own.
- **Our own pictures.** Emojis are swapped for painted sprites one by one, as was done for the rope, the lamp and the dwarves. The list is in
  `home_village_art_catalog.md`. A missing picture never holds up a step.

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
The smooth water is wider on Easy. A **skip** (⏭️) is always there: the raft breaks at the next ledge and everything is lost, so skipping
costs repairs and is never the better choice. "Show Solution" uses the same.

### As built (`river_ride`, "Down the River")
- Rules in `river_ride/rules.ts` and `home_island/island/raftRideEngine.ts`; the ride goes on with the game's clock. `RiverStage.tsx` only draws it.
- One starts under the falls with the axe. Four landings: pool, village, bend, delta. Each is a small puzzle of its own from nothing but the axe:
  a chain to a rope, and a log from a chain or from a trunk on the bank. The solver crashes at every ledge.
- Mending is an ordinary trade (log + rope), and the raft sets off at once. A **spare rope in the backpack** takes a blow (at most 2 count),
  so nothing has to be tied on.
- **Rocks between the ledges** throw the raft aside, slow it down, and knock one loose good overboard, never the axe or a rope.
- The smooth water is 18% of the river to each side of its middle (Easy 26%, Hard and Expert 15%, and there no slowing down before a ledge). Its side
  alternates. Holding to one side never works; steering with almost a second's delay still does (`tests/river_ride.test.js`).
- Whoever has traded trades again after a minute, and what grows wild grows back, so nobody gets stuck.

## 3. The puzzle's numbers

- **Who trades where:** lumberjacks have axes, fishermen have rope, the farm has food. Fixed roles make a big map learnable; what
  each one *asks* for changes with every game.
- **Difficulty** as now: `targetSteps` 7, 10, 12, 14 for the way through the troll, 0-3 hounds, traps from Hard on. The raft
  way costs at least 7 steps for its axe, rope, four logs and launch.
- **Walking:** tent to village or harbour takes 11-12 s, tent to the raft yard 25 s. Errands stay within one region, and only the
  climb is long. Check in play before adding any fast travel.

### Never stuck
- Wood is always to be had: free in the cold woods, as driftwood by the river. Rope can always be had for something
  that grows back (flowers, apples).
- The solver assumes the worst: a crash at every ledge, with everything but the axe lost. Anything better can only help.
- `tests/raft_ride.test.js` rides this way from start to end; the generated levels need the same test from every camp.

## 4. How it fits the engine

- **`raftRideEngine.ts`** (built) owns the ride: position, steering, ledges, crashes, what floats away, mending. Plain state, advanced by `tick`,
  randomness from the state. React only draws it. `bucketShuffleEngine.ts` is the pattern.
- **New level id, `home_island`,** next to `home_village` until it is better. The campaign node `home_village` then points to it
  (`levelId`), so nobody loses progress.
- **Places for people** are named spots in `plan.ts`. The generator only picks among them and never builds the
  island (about 2 s). One test builds it once and checks that every spot can be walked to, on the right side of the troll.
- **The island builds in a worker** in the game, as `deep_cave` does, behind a loading picture.
- **The view** (built): a level may bring its own map, `LevelDefinition.WorldStageComponent` (`components/game/worldStage.ts`). The people,
  bubbles, backpack, flying items and hero stay the game's own. `IslandStage.tsx` draws the land, keeps the camera and walks the hero
  (`island/routes.ts`); the game's hooks ask it for every walk. Puzzle coordinates are places as they are *seen*, 8 world units each
  (`home_island/data.ts`), so at playing distance a phone is 100 of them wide, as on other levels.

## 5. The troll

`bridge_troll_guarding.png` is out: the troll is painted into a bridge of its own, which is neither the shape nor the angle of the
island's, and it cannot move without its bridge.

**The troll alone, in five poses,** the way the frog, the owl and the ninjas work: each pose is one picture, and code adds the
life in between (breathing, blinking, a squash on each change, a shake when angry).

| Pose | When |
| :--- | :--- |
| Dozing, sitting across the bridge | Nobody near |
| Up, arms spread, looking down at the hero | The hero comes close; what it wants shows in the bubble |
| Angry, stamping | Someone tries to pass |
| Eating what it got | Paid |
| Sitting on the wall, feet dangling, waving | From then on; the bridge is free |

- Paint the second pose first and settle the character there. Then ask for the others one at a time, with it as the reference picture.
- Each on a plain background, whole body, same size, same light from the upper left, seen from slightly above like the villagers.
- Until then the game's 🧌 stands on the bridge, so art never holds up the level.

Prompt for the first picture:

> Storybook game sprite, warm ink outlines, soft painted shading, matching the attached villagers. A big, round, mossy river troll standing
> alone, whole body visible, arms spread wide to block the way, looking down at someone small. Grumpy but likeable, not scary: heavy brow, big nose,
> two small lower tusks, tiny eyes, ferns and moss on its shoulders, a frayed rope for a belt. Seen three-quarters from slightly above,
> light from the upper left. No bridge, no ground, no shadow, no text. Plain flat magenta background. Square.

## 6. Steps

Each one ends with something to play on the phone.

1. **Tent to mine, one fixed puzzle** (built). On the real map with the real game: villagers, troll, dwarf, backpack, bubbles, chest, undo, saves. Proves the
   view, and shows whether it feels like the game. What grows wild runs out and grows back (`home_island/rules.ts`).
2. **Generated puzzles** (built) for that way, with the four difficulties, hounds and traps. Twelve traders with fixed homes and wares; what each asks
   for changes (`home_island/generator.ts`).
3. **The raft way** (built): axe, timber in the cold woods, rope, 4 logs, over the falls as the ending. The toolmaker wants the same good as the
   troll, which is the choice. "Show Solution" always shows the way to the mine.
4. **Down the river** (built, `river_ride`), the second level: pool to sea, with the harder ride, repaired by ordinary trading. The solver assumes a crash at every ledge.
5. **The secret way** (built) behind the falls. Nothing marks it. It takes the lantern the dwarf also wants.
6. **Life and polish:** people moving about, sounds, the painted troll in all poses.
7. **Switch over:** the campaign points here, `home_village`, `waterfall_cove` and `WaterfallRapidsMiniGame.tsx` are removed, and the
   preview's camps with them.

## 7. Decided

- The falls always break the raft.
- A crash throws everything but the axe into the water. The level must be solvable all the same.
- The way behind the falls opens the deep cave directly.
- Home Island replaces `home_village`. It starts from nothing and uses the standard trading, items and backpack.
- No words, in the ride either.
