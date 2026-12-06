# Darkness, Perception & Adaptation Mechanics for *Give & Take*

## Overview & Design Philosophy
In Wishbone Games' devlog (*Horror Games get Darkness WRONG, I Fixed it*), the core insight is that real darkness is **not** a flat black screen or a simple brightness slider—it is a **loss of visual detail** (color, sharpness, contrast), **active neural noise (*phosphenes / closed-eye visuals*)**, **material light-reflection differences**, and **eye adaptation** (adjusting to the dark over time, and getting temporarily "blinded" or unadjusted by bright lights).

Because *Give & Take* is a **2D, deterministic, text-free logic-puzzle trading game** (played on both mobile and desktop) rather than a 3D first-person horror game, we shouldn't copy 3D shaders literally. Instead, we can translate these perceptual principles into **board-state visibility tiers, deterministic action-based adaptation, reflectivity masks & light-tinted glints, phosphene noise with fleeting mirages, and resource/navigation trade-offs** that fit cleanly into the existing zone/node and BFS solver architecture.

---

## 1. Solving the "Brightness Cheat", Phosphenes (CEVs) & Fleeting Mirages
### The Devlog & Perceptual Concept
* Lowering brightness leaves full image detail intact (allowing players to crank up monitor brightness to bypass darkness).
* Removing detail (desaturation, blur, low contrast) preserves rough shapes while hiding fine details—and cannot be undone by screen brightness.
* True darkness is not pure `#000000` black; beyond flat *Eigengrau* ("intrinsic gray"), the optic nerve and visual cortex generate **phosphenes and closed-eye visualizations (CEVs)**—drifting, shifting patterns, faint geometric ripples, and chromatic static as the brain searches for signal in the absence of photons.
* Because the brain actively tries to find patterns in that noise, people frequently experience **fleeting visual pareidolia / false mirages** in the dark—briefly thinking they see a shape or shadow that dissolves when they focus on it.

### Application to *Give & Take*
Replacing flat black shrouds with **Detail-Degraded Fog, Phosphene Noise & Fleeting Mirages** makes dark zones atmospheric, readable, and resistant to brightness tweaking:

1. **Three Visibility States for Nodes & Zones:**
   * **Lit (Direct Illumination):** Full color, crisp emoji/sprites, visible want bubbles (`💭`), and visible gift/reward previews.
   * **Dimmed / Dark-Adapted ("Rod Vision"):** Low light muddles color—everything non-reflective drains into **desaturated shades of gray**, low contrast, and slight blur. You can see **rough silhouettes and spatial layout** (e.g., *a creature is in that chamber*, *there is a rock blockage*, *a fork splits left/right*), **without** seeing exact item icons, want bubbles, or buried rewards.
   * **Unlit / Shrouded (Phosphene / CEV Darkness):** Instead of a flat `#000` box, render a deep charcoal base (`#121318`) overlaid with **subtle, slowly undulating phosphene/CEV patterns** (faint drifting rings, low-contrast neural grain, and muted chromatic shimmer).

2. **Functional Role of Phosphenes & Mirages in Gameplay:**
   * **Communicates "Unlit Space" vs. "Solid Wall":** Unbreakable cave walls remain solid dark rock, while unexplored chambers pulse with subtle phosphene waves—visually telling the player *"there is open space here, you just can't see into it yet."*
   * **Real Motion vs. Fleeting False Mirages:**
     * **True Presence Ripples:** When an actual creature (like a Bat, Mole, or wandering entity) occupies a dark tile, it creates a consistent, localized ripple in the phosphene field.
     * **Fleeting Mirages (Pareidolia):** Occasionally, random CEV noise coalesces into a **brief, half-second phantom silhouette** (a false rock, a shadowy outline, or a phantom movement) that fades away or shifts if you wait a moment or bring a light near it. This creates genuine cave tension without breaking puzzle fairness—real obstacles and creatures stay put deterministically, while mirages dissolve on closer inspection.
   * **Brightness-Cheat Proof:** Because silhouette blur and phosphene noise strip out actual icon/color data rather than merely darkening pixels, turning up a phone or monitor's brightness reveals only gray grain, phosphenes, and blurred shapes—never hidden trade icons.

---

## 2. Reflective vs. Non-Reflective Materials & Reflectivity Masks
### The Devlog & Perceptual Concept
* In low light, **cone cells shut down**, muddling non-reflective surfaces into **shades of gray**.
* However, **reflective surfaces** (animal eyes, wet surfaces, polished metal, crystals, white/high-luminance highlights) catch and bounce even tiny amounts of ambient or distant light—**preserving color saturation** and **taking on the hue of the light source** (e.g., warm amber from a torch, cool cyan from crystal light), often **far beyond** the main illumination radius.

### Application to *Give & Take*
We can implement reflectivity in *Give & Take* using two complementary approaches—**Reflectivity Masks** (for precision, especially creature eyes) and **Color/Luminance Deduction** (for automatic sprite highlights):

1. **Two Ways to Define Reflectivity:**
   * **Approach A — Explicit Reflectivity Masks (High Precision):**
     * Just like an alpha/opacity mask defines transparency per pixel or region, each entity or item sprite/emoji can have a lightweight **reflectivity mask** (or normalized relative anchor points `[x, y, radius]`):
       * **Creatures:** Mask *only* their eyes (e.g., a Bat, Mole, Bear, or Scorpion has two tiny eye-reflector points while its body remains 100% matte gray silhouette).
       * **Items:** Mask *only* the specular part (e.g., the metallic blade of a Sword `🗡️`, the teeth of a Key `🗝️`, the facets of a Diamond `💎`, or the glass of a Lantern `🏮`), leaving wooden handles or cloth pouches matte.
   * **Approach B — Color / Luminance Deduction (Zero-Asset Heuristic):**
     * Automatically treat **bright/white/high-luminance colors** on an icon as semi-reflective (e.g., white bones `🦴`, silver edges, bright gems, white eyes) while earthy browns, dark grays, and muted greens/reds muddle into flat grayscale in low light.
     * *Hybrid Best Practice:* Use **Color/Luminance Deduction** as the automatic baseline for all items, and apply **Eye Reflectivity Masks** to creatures so their eyes gleam distinctly in the dark!

2. **Light-Source Color Tinting on Reflective Surfaces:**
   * While matte objects in low light flatten into **shades of gray**, masked reflective pixels/glints **retain color and adopt the tint of the active light source**:
     * **Torch / Campfire / Oil Lantern:** Glints glow warm **amber-gold / orange**.
     * **Glowing Crystal / Bioluminescence / Moonlight:** Glints glow cool **ice-blue / emerald**.
   * When multiple light sources exist in a level (e.g., a warm Torch vs. a cool Crystal cavern), the color of a distant glint tells the player *which* light source is catching it—while non-reflective surroundings remain muddled gray.

3. **Two Material Classes & Puzzle Deduction:**
   * **Reflective / Specular:** Creature eyes (masked), Metals & Glass (`🗝️`, `🗡️`, `🪙`, `🧪`, `🏮`, `⛏️`), Gems (`💎`, `🟩`, `👑`), Water ripples, and bright white items (`🦴` highlights). Emit a **light-tinted pinpoint glint** (`✦`) even outside direct illumination.
   * **Non-Reflective / Matte:** Mushrooms (`🍄`), Bread/Food (`🍞`), Rope/Cloth, Wooden chests (`📦`), Dirt mounds (`🕳️`), and Stone rubble (`🪨`). Absorb stray light—**zero glint**, muddling completely into gray silhouettes.
   * **Zero-Text Deduction:** Seeing **two warm-amber eye glints + a sharp metallic glint** down an unlit fork lets the player deduce *"a creature is guarding a metal tool/key down that tunnel"* before spending a scarce Pickaxe charge—whereas a dark chamber with *no glints* might still hide a matte Mushroom or buried hole.

---

## 3. The "Adjust / Unadjust" Mechanic (Light vs. Dark Vision Trade-Off)
### The Devlog Concept
* Eyes slowly adapt to darkness, allowing you to perceive grayscale shapes, phosphene movement, and peripheral layout.
* Turning on a bright flashlight or standing near a bright lantern **unadjusts** your eyes—giving sharp, full-color detail inside the light cone, but plunging everything outside the light into harsh darkness for a period after the light turns off or you walk away.

### Application to *Give & Take* (Deterministic & Turn-Based)
Because *Give & Take* relies on deterministic puzzles and step-count solvability, any adaptation timer must be tied to **player actions (moves/trades)** rather than real-time clocks:

* **Two Vision Modes:**
  * **Dark-Adapted Mode (Default in unlit caves after $N$ moves without bright light):**
    * **Wide, Low-Detail Grayscale Awareness:** The entire current zone (and adjacent open zones) is rendered in **Muddled Grayscale Silhouette Mode**—every matte and reflective object is visible as a blurred gray shape, with masked reflective eyes/metals gleaming faintly, even at a distance. You still walk up to nodes to inspect their exact want/reward.
  * **Light-Adjusted / "Flash-Blinded" Mode (Triggered when holding/activating a Lantern, Torch, or passing a Bright Campfire/Glowing Crystal):**
    * **Full Color Nearby, Tunnel Vision Far Away:** Your immediate radius is **100% Lit** (showing full colors and distant want bubbles at a glance), **but** everything outside that radius drops to **Phosphene/CEV Darkness** (losing matte grayscale silhouettes, leaving only light-tinted reflective glints and occasional mirages).
    * **Unadjust Cooldown ($K$ Moves):** When you extinguish the lantern, drop it at a camp/tent, or walk away from a bright fire, your eyes remain unadjusted for **$K$ moves** (e.g., 2–3 node moves)—leaving distant matte objects hidden in the phosphenes until your dark vision recovers.

* **Tactical Puzzle Dilemma:**
  * **Keep the Lantern?** You get crisp, full-color info on nearby nodes without walking right up to them, and you cast warm-tinted glints onto distant reflective items/eyes—but you suffer tunnel vision and miss matte items/silhouettes in unlit corners.
  * **Go Dark / Drop the Lantern at the Tent?** After 2–3 moves of adaptation, you regain wide grayscale silhouette awareness of both matte and reflective objects across the cavern, saving an inventory slot at the cost of having to walk up to nodes to inspect details.

---

## 4. How Murky Water Differs from Cave Darkness (*Under the Sea*)
While cave darkness is an **absence of light** (solved by eye adaptation, phosphenes, and grayscale rod vision), **murky water** is a **participating medium**—water packed with suspended silt, plankton, algae, and bubbles that physically sits *between* the player and distant layers. You cannot "eye-adapt" away physical sediment in the water.

### Desired Visual & Perceptual Effects for Murky Water
1. **Color-Shift & Contrast Compression (Not Grayscale):**
   * Unlike cave darkness (which drains everything to neutral gray), water **filters out warm wavelengths first** (reds and oranges turn muddy brown/olive within a short distance) while scattering blue-green light.
   * Distant layers don't go pitch black; instead, they wash out into a **milky, low-contrast teal/jade/silt haze**—so silhouettes fade into colored fog rather than dark shadow.
2. **Suspended Particulate & Volumetric Scattering ("Marine Snow"):**
   * Instead of internal neural phosphenes, murky water has **external floating silt particles, bubbles, and drifting algae motes** layered *in front of* deeper zones—reinforcing that physical matter is blocking your view.
   * **The "High-Beams in Fog" Effect (Backscatter):** Shining a bright lantern/flashlight into heavy silt actually **reflects off the suspended particles** in front of you, creating a blinding milky glare! True murky-water visibility requires either **swimming physically closer (changing depth layer)**, **clearing the silt** (e.g., trading with a creature or waiting for a current to settle), or using **bioluminescent/piercing light**.
3. **Dynamic Silt Clouds (Action-Triggered Murkiness):**
   * Because there's physical stuff on the seafloor, **Crabs digging** or fast-moving creatures kick up **local clouds of sand/silt** that temporarily obscure a zone for $K$ moves before settling—turning murkiness into a dynamic board-state effect rather than just static depth fog.
4. **Bioluminescence vs. Specular Glints:**
   * In murky water, distant metallic glints are diffused/blurred by suspended particles (appearing as soft glowing halos rather than pinpoint stars), while **bioluminescent creatures/plants** (jellyfish, anglerfish, glowing pearls, sea crystals) punch cleanly through the haze with saturated neon hues.
5. **No Eye-Adaptation Bypass:**
   * Waiting in place does **not** let your eyes adjust through silt—to inspect a node in a deeper murky layer, you must physically **descend into that layer** (spending Air) or **clear the current/silt**.

---

## 5. Peripheral Clarity & Existing *Give & Take* Integration
To keep the codebase clean and preserve puzzle determinism:

* **Peripheral Map Framing:** When standing at a fork or central hub, keep the edges of connected tunnels faintly visible in muddled grayscale with phosphene grain so the player always feels the branching structure of the level.
* **Inventory & Camp Interaction:** A **Lantern / Torch** occupies 1 of the 4 unique inventory slots. Because *Give & Take* already lets you drop items at the starting **Tent/Camp**, players can intentionally park their Lantern at the camp to trigger Dark Adaptation for a wide-view scouting run, then retrieve it later.
* **Digger Creatures (Moles / Hounds):** Diggers can trigger their burying animation the moment they enter your **Lit** radius—or conversely, in **Dark-Adapted** mode, you can spot the gray silhouette and gleaming eyes of a Mole before getting close enough to startle it into burying its item.
* **BFS Solver & Difficulty Scaling:** Visibility states (`lit`, `darkAdapted`, `unadjustedTurns`, `murkinessLevel`) and reflectivity properties (`reflectivityMask` / `isReflective`) are simple discrete properties in the game state, allowing the **BFS puzzle solver** to verify solvability deterministically and measure cognitive/step difficulty.

---

## Summary of Potential Implementations (Prioritized)
1. **Muddled Grayscale Silhouettes + Phosphene Noise & Mirages (Cave Darkness):** Replace flat `#000` overlays with desaturated low-contrast silhouettes, undulating CEV/phosphene patterns, and brief false mirages so caves feel alive and cannot be bypassed via screen brightness.
2. **Reflectivity Masks & Light-Tinted Glints (High Puzzle Value, Zero Text):** Combine luminance-based specular highlights with creature eye masks so reflective surfaces keep color (tinted by the active light source) while matte items muddle into gray.
3. **Lantern vs. Dark-Adaptation Trade-Off (Cave Mechanic):** Add a Lantern item that grants sharp close-range color clarity at the cost of tunnel vision (hiding matte silhouettes) and a 2–3 move "unadjusted" penalty when extinguished or dropped.
4. **Volumetric Murky Water & Silt Clouds (*Under the Sea*):** Differentiate underwater visibility using wavelength color-wash, floating marine-snow particles, "high-beams in fog" glare, and temporary silt clouds kicked up by digging Crabs.
