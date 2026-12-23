# Sweet Alien Planet — Design Notes

> **Status:** Candy Meadow prototype (one playable screen with static art, for playtesting; not yet part of the main campaign)
> **Level ID:** `sweet_alien_planet`
> **Tentative Story Connection:** The Moon-Gate Portal from **Ninja Stone Garden** (`ninja_garden`) may eventually lead here.

## World Theme
A wacky, friendly **candy land** planet inhabited by sweet, welcoming aliens.
- Background art is currently TBD — the first pass uses a playful procedural SVG backdrop (pastel candy sky, cotton-candy clouds, frosted hills, licorice/lollipop accents, and a sweet berry-tinted alien pond for `water_alien`).
- Items are ice cream ingredients (**strawberry**, **vanilla**, **chocolate**, **mint**) and the cones built from them.

## Candy Meadow: How It Plays
1. Pick an ingredient from an open patch. Patches regrow.
2. Pay the Ice Cream Girl with it. She shows her buckets, closes them and mixes them. One bucket holds the paid flavor, one holds another open flavor picked at random, and the rest are empty, so no flavor is in two buckets and paying for a flavor is the only sure way to get it.
3. Open up to **two** buckets, one at a time, and stop whenever you like (an empty one wastes the pick). An unfinished cone goes in the backpack and is continued on a later visit. Each scoop goes on top of the chosen cone and cannot be moved.
4. Give an alien a three-scoop cone that keeps its rules. It stops guarding its patch, which opens a new flavor.
5. The next alien's order always needs that new flavor. The Spirits Alien is last, and is the exit.

- Cones take backpack slots like any item (the item id lists the scoops, `cone:strawberry+mint`). The Splitter eats anything.
- There are no dead ends: nothing runs out, and any mistake can be thrown away.
- Undo during or after a shuffle gives the ingredient back, but the next shuffle has new buckets.
- Unfinished cones show their free places as dashed outlines, and `2/3` in an alien's bubble.
- Difficulty (`presets.ts`): number of buckets (more means more empty ones), swaps and their speed, and rules per order. Easy marks the paid bucket while it moves.
- Rules: `rules.ts` and `scoopShuffleEngine.ts`; puzzles: `generator.ts` (built together with their solution, no solver search); drawing: `ScoopShuffleGame.tsx`, `renderEntity.tsx`.

**After the playtest:** Berry Lake and a second meadow screen, two linked Spirits Aliens at the exit, and animation of the aliens.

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

## First-Pass Level Layout
- Single screen (`screens: 1`, `hasWalls: false`, `hasCampChest: false`).
- All 5 alien sprites placed with generous breathing room across the screen:
  - `spirits_alien` (tallest totem-pole sprite) prominently featured in the upper-right/center-right.
  - `ice_cream_girl` on the left side near the candy meadow.
  - `common_alien` near the center-left.
  - `splitter` in the lower-right meadow.
  - `water_alien` resting in the sweet alien pond in the lower-left.
- Accessible directly from the **Single Level** menu (`SingleLevelMenu`). Not wired into `campaign.ts`.
