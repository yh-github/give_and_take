# Sweet Alien World — Brainstorming & Level Plan

> **Status:** Brainstorming / Concept Phase
> **Builds on:** [`SWEET_ALIEN_PLANET_DESIGN.md`](./SWEET_ALIEN_PLANET_DESIGN.md) (first-pass static single-screen prototype, Level ID: `sweet_alien_planet`)
> **Goal:** Turn Sweet Alien World from a static sprite showcase into a fully fledged level — or a multi-level arc — with signature alien mechanics, animated sprites, and expressive visual puzzles.

---

## 1. High-Level Vision & Scope Options

Sweet Alien World has a distinct cast of 5 aliens, a candy/treat item pool (`cherries`, `strawberry`, `candy`, `lollipop`, `chocolate`, `ice_cream`, `cupcake`, `cookie`, `donut`), and room to grow into something very different from the cave/water levels.

### Structural Options
| Option | Structure | Pros | Cons |
| :--- | :--- | :--- | :--- |
| **A. Single Multi-Zone Level** | One large level (`screens: 2–3` or multi-zone free-movement map) with small berry-lake pockets, escalating Ice Cream Girl variants as you progress, culminating at the Spirits Alien's 5-scoop tower. | Everything cohesive in one memorable trip; easy to wire after `ninja_garden`'s Moon-Gate Portal. | Risk of cramming too many new mechanics into one level; harder to balance difficulty. |
| **B. Mini-Arc (2–3 Levels)** | e.g., **1.** *Candy Meadow* (Common Alien telepathy + 3-scoop cones) → **2.** *Scoop Shuffle / Berry Lakes* (Bucket shuffle + Splitter + lakes) → **3.** *Spirit Spire* (5-scoop logic tower for Spirits Alien). | Each mechanic gets breathing room and its own teaching beat; natural difficulty curve; aligns well with the campaign format. | More background art and level wiring work up front. |
| **C. Single Level + Escalating Modes** | One handcrafted layout with `easy / normal / hard` presets that toggle mechanics (e.g., Easy = basic cones, Normal = + bucket shuffle, Hard = + 5-scoop tower & strict telepathy). | High replayability without building multiple maps. | Hardest to communicate clearly in a single layout. |

*Decision:* **Mini-levels first!** We will build and playtest focused mini-levels (one core mechanic per mini-level) and decide later how to combine or connect them into a full arc.

---

## 2. Ice Cream Girl — Special Recurring Creature

Ice Cream Girl is the star mechanic carrier. She is **high-energy, twitchy, fast**, and can **turn herself into ice cream** to ooze along walls/ceilings and squeeze through small holes.

### Cross-Cutting Behavior
- **Moves between zones instead of fading out:** After you interact/trade with her in one zone, she zips, melts, or oozes along the terrain to her next station (or between active spots in the level). She feels like a persistent character following/challenging you rather than a static vending machine.
- **Visual Signaling per Variant:** Whenever she switches mechanic mode across zones or levels, her **silhouette/accessories/aura** should clearly telegraph which game you're about to play before you even click her:
  - *Variant 1 (3-Scoop Dispenser):* Holding a triple cone / spinning scoop wheel / cheerful chaos aura.
  - *Variant 2 (Bucket Shuffle):* Wearing a magician/vendor visor or apron, standing over **closed/labeled buckets** that visibly rattle and swap.
  - *Variant 3 (5-Scoop Tower):* Taller stacked hat/apron, glowing/spirit-tinted cone stand or floating logic plaque next to the Spirits Alien.

---

### Variant 1: 3-Scoop Ice Cream Cone (Partial Constraints)

**Core Idea:** Other aliens want a **3-scoop ice cream cone**, but instead of demanding one exact fixed recipe, each alien posts **partial constraints**. The player has to read the rules, trade smartly, and decide which cone goes to which alien (or how to assemble/spend scoops).

- **Input / Dispenser Loop (TBD):**
  - *Option 1A (Trade any item → random cone):* Give Ice Cream Girl any sweet item and she whips up a random 3-scoop cone (guaranteed fun/chaotic, fits her personality).
  - *Option 1B (Trade any item → random scoop to add):* You build your own 3-scoop cone one scoop at a time from random scoops she gives you — gives the player slightly more agency and lets you discard/re-trade unwanted cones.
  - *Option 1C (Item determines flavor pool / bias):* Giving her a strawberry increases strawberry odds, chocolate increases chocolate odds, etc. — bridges the classic Give & Take item-matching intuition with the new scoop system.
  - *Softlock Safety:* Because randomness is involved, make sure the player can **always** either re-roll/trade away a bad cone (e.g., feed it to another alien, melt/compost it, or trade it back to Ice Cream Girl) so a bad RNG roll never dead-ends the level.

- **Pictorial Constraint Language (No Text Needed!):**
  The game shines when requirements are instantly readable via icons. Here's a draft visual grammar for a 3-scoop cone (bottom = slot 1, middle = slot 2, top = slot 3):

  | Constraint Type | Example Rule | Visual Representation Idea |
  | :--- | :--- | :--- |
  | **Exact Position** | Top scoop is strawberry | Cone outline with 2 faded/dashed `?` circles (bottom, mid) and 🍓 in the top slot. |
  | **Count (At least N)** | At least 2 scoops are chocolate | `≥ 2` badge + 🍫 (or 3 empty slots with 2× 🍫 floating/linked with a `+` or `...`). |
  | **Count (Exact N)** | Exactly 1 scoop is vanilla/cream | `= 1` badge + scoop icon (or 1× scoop + `≠` over the rest). |
  | **Forbidden / Exclusion** | No cherries | 🍒 with a clear red slash / `✕` badge next to the cone. |
  | **Contains Any** | Has at least one berry (strawberry or cherry) | Slot/badge showing `(🍓 / 🍒)`. |
  | **All Same / All Different** | All 3 scoops different flavors | 3 scoops with `≠` connectors between them (or 3 matching color rings for *all same*). |
  | **Adjacent / Touching** | Strawberry next to chocolate | Vertical bracket linking two adjacent scoops: `[🍓 \| 🍫]` without fixing exact height. |
  | **Above / Below** | Chocolate somewhere below strawberry | Strawberry above a dotted/arrow line above chocolate (`🍓 ↓ 🍫`). |

  *Readability Tip:* Limit **each 3-scoop alien to 1–2 constraints** so the speech bubble stays glanceable on desktop and mobile. Save multi-rule puzzles for the 5-scoop tower!

- **Flavor Palette:**
  Keep flavors visually unmistakable even at small sizes (distinct **color + tiny silhouette/topping** so it's colorblind-friendly too):
  - **Strawberry** — bright pink + tiny seeds/leaf speck
  - **Chocolate** — rich cocoa brown + drizzle/chips
  - **Vanilla / Cream** — warm off-white + tiny dark vanilla bean specks
  - **Mint / Pistachio** — pastel green + leaf or flecks
  - **Blueberry / Berry** — deep purple-blue + shiny highlight
  - **Lemon / Mango** (optional extra) — golden yellow

---

### Variant 2: Bucket Shuffle (Cups & Balls Trick)

**Core Idea:** Ice Cream Girl has several **ice cream buckets** (e.g., 3 buckets on Easy, 4–5 on Harder zones). She briefly reveals what scoop/flavor is inside each bucket, closes the lids, and **shuffles them rapidly** (cups-and-balls style). You track the bucket you want, pick it after the shuffle, and she pops the lid open to reveal what you got.

- **How it connects to the Cone-Building loop:**
  - Great source of **targeted scoops** when you're trying to finish a specific cone constraint (e.g., "I *just* need a strawberry scoop for the top!").
  - Also works as a playful trade cost: give her a sweet treat → she runs a quick shuffle round → you win the scoop inside the bucket you picked.
- **Tuning Knobs (for fairness & fun):**
  - Number of buckets: `3` (easy to track), `4` (medium), `5` (spicy).
  - Shuffle speed & swap count (e.g., 4–6 swaps for intro, faster/fake-out swaps later).
  - Optional **"peek" / accessibility knob:** A slower speed or subtle trail for players who struggle with fast visual tracking, or an option to retry if you pick the wrong bucket (with a modest cost rather than harsh punishment).
- **Juice & Personality:**
  - Lid lift animation with a little puff of cold steam when opened.
  - Ice Cream Girl can giggle, wiggle, or occasionally toss a tiny decoy swirl between buckets on harder stages.
  - Wrong pick still gives you a scoop (just not the one you wanted) — you can either keep it for another alien's constraint or trade it away!

---

### Variant 3: 5-Scoop Ice Cream Tower (Spirits Alien Logic Puzzle)

**Core Idea:** Same underlying constraint-and-scoop system as Variant 1, scaled up to a **5-scoop tower** for the **Spirits Alien** (matching its tall totem-pole silhouette!).

- **Why 5 scoops changes the feel:**
  - Naturally acts as a **finale / capstone puzzle** — visually tall, dramatic, and mirrors the Spirits Alien's stacked bodies.
  - With 5 slots, constraints become a genuine **logic puzzle** (combining 3–5 simple rules into one satisfying deduction):
    - *"Top scoop is strawberry"*
    - *"Bottom scoop ≠ mint"*
    - *"Exactly 2 scoops are chocolate"*
    - *"Blueberry is directly above vanilla"*
    - *"No two adjacent scoops are the same flavor"*
  - Could even map visually so **each spirit face on the totem pole** displays one constraint bubble! That makes a 5-rule tower super clean to read instead of one cramped bubble.
- **Build & Test Flow:**
  - Needs a clear **Tower Builder / Tray** (or visual vertical stack) so the player can preview their 5 scoops next to the Spirits Alien's rules before handing it over.
  - **Feedback on submission (TBD):** If a tower doesn't satisfy all rules, visually highlight which spirit's rule passed (✓ glow) and which failed (gentle shake) — great learning feedback without spoiling the whole answer.

---

## 3. Other Aliens — Roles & TBD Mechanics

### Water Alien
- **Current plan:** Lives inside **little lakes / ponds** that act as **underwater pockets inside an otherwise land-based level**.
- **Mechanics for now:** **None special** — keeps scope focused while giving the world strong visual variety.
- **Visual/integration note:** Reuses the idea of bobbing/partially submerged water clipping (already prototyped in `components.tsx`), and could eventually tie into existing underwater cues (tint, gentle ripples, maybe bubbles) if we want them to feel truly like mini-underwater zones.
- **Future hook (parked):** Could require holding breath briefly, or only trade water-safe/chilled treats (like ice cream that won't melt!).

### Spirits Alien
- **Current plan:** **No special mechanics for now** — serves as the grand totem-pole goal/guardian.
- **Natural tie-in:** Recipient of the **5-scoop Ice Cream Tower** (Variant 3), with its tall stacked silhouette making a great visual match for a towering cone.
- **Future hook (parked):** Serpentine loong flight or wacky arm-flailing sway when celebrating a completed tower.

### Splitter Alien
- **Core concept:** Gelatinous alien that **splits** into smaller versions of itself.
- **TBD Design Questions:**
  1. **When does it split?**
     - *On trade:* You trade with the big Splitter and it pops into 2 smaller Splitters.
     - *On approach / timer:* Splits automatically as a living world event.
     - *When bumped / given a specific item:* e.g., feed it candy → it grows and divides.
  2. **Do the new ones split themselves?**
     - *Current favorite idea (deferred):* **Recursive shrinking split** — the newest (and smallest) clone is the one that splits again into an even smaller one, **until you have to zoom in to see them and what they want!** (Fun payoff for the game's zoom support; still needs a sensible max depth / visual floor so it stays readable and fun.)
  3. **How does splitting interact with the trading game?**
     - *Idea A — Multi-target trade:* Splitting breaks one big request into 2 smaller, easier sub-requests (or turns 1 reward into 2 separate mini-trades).
     - *Idea B — Scout / Fetcher:* Mini-splitters wander off to fetch a distant scoop/item and bring it back (matches the original lore note!).
     - *Idea C — Clone / Copy trade:* Mini-splitters carry **partial copies** of a rule or item, letting you split a duplicate treat or gather multiple matching scoops for the cone puzzle.
     - *Idea D — Mischief / Obstacle:* Splitting spawns copies that shuffle positions or occupy space around the pond/meadow.
  4. **Can they recombine?**
     - Recombining into the big Splitter once all mini-trades are done would be a very satisfying animated payoff!

### Common Alien (Telepathic Antennae — Translation Mechanic)
- **Core concept:** Uses its **telepathic antennae** so the hero can understand what *it* **and all other aliens** want.
- **Before translation (visual hint):** Other aliens' speech bubbles / trade requests could appear as **alien glyphs, swirling static, scrambled icons, or faded `?` clouds** so the player immediately understands *why* they want the Common Alien's help.
- **TBD Mechanic Options:**

  | Option | How It Works | Feel & Gameplay Role |
  | :--- | :--- | :--- |
  | **1. One-Time Trade** | Trade with a Common Alien once to unlock translation. | Clean, familiar Give & Take rule; guarantees a clear early objective. |
  | **2. "Light Source" / Radius Aura** | The Common Alien emits a telepathic radius (static or wandering!). Any alien inside the glowing ring has readable requests; outside, they stay garbled. | Very distinctive! Pairs nicely with the game's existing radial perception feel (`hasDarkness` / `darknessType: 'radial'` style). Especially fun if the Common Alien moves! |
  | **3. Same-Screen / Zone Coverage** | Being on the same screen or in the same zone as a Common Alien translates everyone there. | Simpler to read than an exact circle; good for multi-screen levels where each zone has its own Common Alien. |
  | **4. Permanent Brain Zap** | Approach or trade with the Common Alien once → fun antenna-zap animation → translation is solved once and for all (for the level, or even the whole planet arc). | Best for keeping cognitive load low once the player reaches the harder cone/tower puzzles. Avoids tedium of re-unlocking. |

- *Current preference (deferred):* **Radius Aura** — try this first when we build the translation mechanic! (A static or roaming Common Alien emitting a telepathic ring that makes nearby aliens' requests readable.)

---

## 4. Animated Sprites & Movement Plan

The plan is to turn **all 5 alien images into animated sprites**, and let select aliens **move around** when it serves the mechanics:

| Alien | Animation Ideas | Movement Role |
| :--- | :--- | :--- |
| **Ice Cream Girl** | High-energy bounce/twitch, swirl-arms, melt/splat transition, happy scoop-toss, lid-lift during shuffle. | **High:** Zips or oozes between zones instead of fading out. |
| **Common Alien** | Antennae wiggle/pulse, glowing telepathy ring when active, quick "zap" beam animation. | **Optional:** Stationary beacon, or slow wander if using the *radius aura* mechanic. |
| **Water Alien** | Gentle swim/float bob, hair-frond sway, splash ripples when resurfacing. | **Low:** Drifts gently inside her berry lake pocket. |
| **Splitter Alien** | Gelatinous jiggle/squish, stretch-and-pop split, tiny mini-splitter wobble, recombine slurp. | **Medium:** Mini-splitters could hop/scoot to nearby spots or scout items. |
| **Spirits Alien** | Stacked serpentine sway / inflatable-tube-man wave, individual spirit-face reactions (happy / unsure / glowing). | **Low:** Tall anchor landmark (could sway dramatically or rise slightly when the tower grows). |

---

## 5. Technical & Architectural Notes (Give & Take Fit)

Just a few light guardrails so we know how this plugs into the existing codebase:
- **Existing level:** `src/levels/sweet_alien_planet/` already exists with `hasWalls: false`, `allowFreeMovement: true`, `hasCampChest: false`, and `screens: 1`. It is currently a standalone level in `SingleLevelMenu` (not yet in `campaign.ts`).
- **Underwater pockets:** Current `LevelMechanics` uses level-wide flags (like `hasAir`, `heroBobs`, `hasMurkyWater`). Since Water Alien lakes have **no special mechanics for now**, we can render them purely as visual pond zones (with water clipping/ripples) without needing full underwater-physics mode yet.
- **Deterministic solvability:** Give & Take's solver (`src/logic/solver.ts`) expects deterministic item trades. For **random scoops** and **bucket shuffle**, the puzzle state should treat scoops/cones as a **clean sub-state or side mechanic** (with guaranteed non-softlock paths: re-rolls, trade-backs, or repeatable dispenser trades) so the level is always 100% completable.
- **Animated sprites:** Can follow standard CSS/frame-swap sprite patterns already used elsewhere (e.g. `ninja_garden`), keeping PNG sizes trimmed and lightweight.
- **Campaign placement:** `SWEET_ALIEN_PLANET_DESIGN.md` notes a tentative link from **Ninja Stone Garden's** Moon-Gate Portal (`ninja_garden`). We can keep prototyping in `SingleLevelMenu` until the core loop feels awesome.

---

## 6. Thoughts & Open Questions for Next Steps

Here are the highest-leverage questions to answer before we start prototyping:

1. **One big level vs. Mini-arc?**
   Should we design a single multi-zone level first, or plan 2–3 connected levels (e.g., *Meadow* → *Lakes & Shuffle* → *Spirit Tower*)?
2. **Cone acquisition & RNG:**
   When you interact with Ice Cream Girl for scoops (Variant 1 & 3), do you get:
   - a **full random 3-scoop cone**,
   - **one random scoop at a time** to build your own cone, or
   - a **specific bias** based on the item you gave her?
   *(Note: building scoop-by-scoop pairs really nicely with the Bucket Shuffle!)*
3. **Bucket Shuffle role:**
   Is the Bucket Shuffle the *only* way to get scoops in its zone, or a fun bonus/skill alternative to random scoops? And what happens if you pick the wrong bucket — keep the surprise scoop, or try again?
4. **Common Alien translation mechanic:**
   Which feel do you prefer for the telepathic antennae?
   - **Brain zap** (once-and-for-all unlock),
   - **One-time trade**,
   - **Moving/static radius aura** (light-source style), or
   - **Same-screen / zone coverage**?
5. **Splitter Alien first draft:**
   Since details are TBD, which direction excites you most: *splitting into smaller trade targets*, *scouting/fetching items*, or *duplicating/splitting treats*?
6. **Constraint complexity & visuals:**
   For the 3-scoop cones and 5-scoop tower, do you want **100% icon-only speech bubbles** (zero text, language-independent — fits Hebrew/English automatically!), and how many distinct ice cream **flavors** should we use (e.g., 4 vs. 5 vs. 6)?
7. **Prototype order:**
   Want to prototype the **3-scoop partial-constraint cone UI** first as the core vertical slice, since Variant 3 (5-scoop tower) builds straight on top of it?
