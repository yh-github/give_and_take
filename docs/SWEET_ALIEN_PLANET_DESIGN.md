# Sweet Alien Planet — Design Notes

> **Status:** Step 1 of the plan below is built: a trade puzzle on two screens with static art, for playtesting. Not yet part of the main campaign
> **Level ID:** `sweet_alien_planet`
> **Tentative Story Connection:** The Moon-Gate Portal from **Ninja Stone Garden** (`ninja_garden`) may eventually lead here.

## World Theme
A wacky, friendly **candy land** planet inhabited by sweet, welcoming aliens.
- Background art is currently TBD — the first pass uses a playful procedural SVG backdrop (pastel candy sky, cotton-candy clouds, frosted hills, licorice/lollipop accents, and a sweet berry-tinted alien pond for `water_alien`).
- Items are ice cream ingredients (**strawberry**, **chocolate**, **mint**, **blueberry**), toppings (**cherry**, **sprinkles**) and the cones built from them. **Vanilla** is the house flavor and never an item.

## How It Plays
1. A few ingredients lie around at the start. The rest are payments: some aliens want plain items, others a cone. Everything is there once, so it can be spent on the wrong alien, and a game can be lost (undo or start again).
2. Pay the Ice Cream Girl with an ingredient. She shows her buckets, closes them and mixes them. One bucket holds the paid flavor, one holds vanilla, and the rest are empty.
3. Open up to **two** buckets, one at a time, and stop whenever you like (an empty one wastes the pick). Each scoop goes on top of the chosen cone and cannot be moved. An unfinished cone goes in the backpack and is continued on a later visit. So a cone costs two ingredients with vanilla in it, and three without.
4. Give her a topping to put it on a finished cone (the one held out, else the first).
5. The Spirits Alien at the top is the exit. From Normal up it always wants a topping, and toppings are only won in trades.

- **Easy** has no trade puzzle: strawberries grow on a patch that never runs out, and two aliens guard a chocolate and a mint patch. Each order needs the flavor opened just before it.
- **Normal and up** (`generator.ts`): random traders, kept when the shortest way to win needs enough of them and careless play runs out often enough, but not always (`presets.ts`). `recipes.ts` lists what each order can cost; `tradePlan.ts` searches the trades with the shuffles left out.
- Cones take backpack slots like any item (`cone:strawberry+mint^cherry`). The Ice Cream Girl eats finished cones nobody wants.
- Undo during or after a shuffle gives the ingredient back, but the next shuffle has new buckets.
- Unfinished cones show their free places as dashed outlines, and `2/3` in an alien's bubble.
- Difficulty (`presets.ts`): number of buckets (more means more empty ones), swaps and their speed, and rules per order. Easy marks the paid bucket while it moves.
- Order pictures (`IceCreamOrderCard.tsx`): what is **not crossed out must be on the cone**; what is **crossed out must never be there**, and asks for nothing else. So a crossed-out touching pair is also kept by a cone with neither flavor; an alien that wants both, but apart, also shows both scoops.
- Judging (`presets.ts`): Easy refuses a wrong finished cone. From Normal up it is eaten for nothing, and the alien stays unhappy (its bubble keeps the last wrong cone) until it gets a right one. Hard and Expert do not say which finished cones fit. Unfinished cones are always refused.
- Rules: `rules.ts` and `scoopShuffleEngine.ts`; puzzles: `generator.ts` (built together with their solution); drawing: `ScoopShuffleGame.tsx`, `renderEntity.tsx`.

## Plan: From Prototype to a Real Level (December 2026; step 1 is built)
The cones are the *crafting*; the level around them is an ordinary Give & Take trade puzzle.

**Economy**
- Ingredients are finite: a few lie around at the start, the rest are held by creatures and won in trades. No regrowing patches (except on Easy).
- **Vanilla is the house flavor.** It is never an item: it is always the second bucket. One visit gives at most the paid scoop and one vanilla, so a 3-scoop cone costs 2 ingredients when vanilla is allowed and 3 when it is not, and a 5-scoop tower costs at least 3. "No vanilla" becomes an expensive rule, and no rare flavor is ever handed out for free.
- Toppings (cherry, sprinkles) go on a finished cone and are items too.
- Not everybody wants a cone: some want a plain ingredient or topping, which competes with the cones.
- Losing track of a bucket costs an undo (the ingredient comes back). A bad plan costs real progress.

**Traps**
- *Flavor spent on the wrong order:* a loose order is happy with anything; a later one needs the flavor it swallowed.
- *Raw or scooped:* a creature wants the chocolate itself, and so does a cone.
- *Wrong order of trades:* the Splitter copies what it is fed, so feeding it early copies the wrong flavor.

**For the solver:** an order counts as a choice between sets of ingredients (its cheapest cones), handed over in one step. The shuffle stays out of the search, so dead ends and traps can be measured like in other levels.

**Screens** (Easy: the first one with the exit; 2+ stars: all)
1. **Candy Meadow:** the free items, the Ice Cream Girl, the Splitter, the Common Alien.
2. **Berry Lake:** a Water Alien on the shore, whose reward is breathing underwater; below, a small underwater zone with two or three more, trading cones, ingredients and toppings.
3. **Landing site:** a flying saucer guarded by the Spirits Aliens; it beams the hero up at the end.

**Aliens**
- **Common Alien (translation):** it wanders, and orders can be read only inside its ring; outside it they are in alien writing, one fixed sign per flavor and per rule, the same in every game. Feed it *any* finished cone and it stays put for a number of trades, wrong ones included. No item in return: a spoiled cone has a use, and spending a good one is a choice. Easy: it stands still. Expert: fewer trades. It only ever gives information, so the puzzle is solvable without it.
- **Splitter:** wants a cone, once. When fed it splits, and the small clone runs off and brings back two of the flavor that was **on top** of the cone it got. The order leaves the top open, so the player chooses what to copy.
- **Spirits Alien:** a totem of spirits that share one 5-scoop tower. Each spirit shows its rule beside its own head, for the scoop at its height or for the whole tower. With two guards (3+ stars), the second one also wants no flavor at the same height as in the first one's tower.
- **Customers that come and go** are left for a separate mini-game: with a wandering translator there would be two clocks to race at once.

**Needed for it:** cone pictures drawn on demand (every 5-scoop cone with toppings is too many items to list), toppings on cone items, and a generator that searches trades.

**Order of work:** (1, done; Normal is the tuned one, a full Expert chain needs the lake's traders) finite economy, vanilla, toppings and mixed trades on two land screens; (2) the Splitter; (3) the Common Alien; (4) the lake; (5) the towers and the saucer. Playtest after each.

## Creatures & Future Behavior Notes
Sprites live in `public/sprites/alien_planet/` (trimmed from `/home/yoavh/Pictures/aliens/ora/output_sprites`).

In the first pass, all aliens are **stationary and unanimated**, rendered generously large so the hand-drawn artwork is clearly visible.

| Entity ID | Sprite File | Native Trimmed Size | Description & Future Mechanics |
| :--- | :--- | :--- | :--- |
| `common_alien` | `common.png` | `304 × 485` | The common creature on this planet, like humans on Earth. Friendly green multi-eyed alien with antennae. |
| `water_alien` | `water_alien.png` | `315 × 343` | Swims in water, or relaxes and floats on water (partially submerged). The weird pink growth on her head is her alien "hair". In the future: swimming/floating animation, partially submerged water clipping. |
| `spirits_alien` | `spirits_alien.png` | `363 × 900` | A composite entity that flies around like a majestic oriental spirit loong — or stands around as a wacky waving inflatable arm-flailing tube man. It is the **longest alien** (essentially an interconnected totem pole of alien spirits). In the future: serpentine flight or tube-man swaying. |
| `ice_cream_girl` | `icecream_girl.png` | `702 × 900` | Funny, high-energy, dancing, twitching, super-fast ADHD ice-cream-loving alien. Loves to eat and serve ice cream, and can turn herself into ice cream (partially or in whole), allowing her to **"ooze" on walls and even ceilings** and **squeeze through any hole the size of an ice cream ball or bigger**. |
| `splitter` | `splitter.png` | `166 × 354` | Gelatinous alien that can split off smaller versions of itself to go scout and fetch items. |

## Level Layout
- Two screens, one above the other (`SWEET_ALIEN_SCREENS` and the places in `data.ts`). The hero starts at the bottom, the Ice Cream Girl stands halfway up, and the exit is at the top.
- Normal has five traders and Hard and Expert six. The Water Aliens differ in color, and each has its own pond.
- Accessible directly from the **Single Level** menu (`SingleLevelMenu`). Not wired into `campaign.ts`.
