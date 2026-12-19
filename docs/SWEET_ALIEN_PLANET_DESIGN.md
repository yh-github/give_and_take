# Sweet Alien Planet — Design Notes

> **Status:** First pass (static single-screen prototype, not yet part of the main campaign)
> **Level ID:** `sweet_alien_planet`
> **Tentative Story Connection:** The Moon-Gate Portal from **Ninja Stone Garden** (`ninja_garden`) may eventually lead here.

## World Theme
A wacky, friendly **candy land** planet inhabited by sweet, welcoming aliens.
- Background art is currently TBD — the first pass uses a playful procedural SVG backdrop (pastel candy sky, cotton-candy clouds, frosted hills, licorice/lollipop accents, and a sweet berry-tinted alien pond for `water_alien`).
- Trade items are all sweets and treats: **cherries**, **strawberries**, **candies**, **chocolates**, **ice cream**, **pastries**, **cookies**, and **sprinkle donuts**.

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
- A friendly short trading chain using the sweet items (ending at `spirits_alien` as the welcoming goal/exit).
- Accessible directly from the **Single Level** menu (`SingleLevelMenu`). Not wired into `campaign.ts`.
