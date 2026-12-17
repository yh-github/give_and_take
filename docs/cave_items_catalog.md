# Cave Items, Characters & Archeology Catalog (v2)

Updated sprite candidates for `underground` and `deep_cave`, ready for selection before converting to transparent PNGs in `public/sprites/`.

> [!NOTE]
> **What changed in v2:**
> - Removed all same-shape hue-shifted crystal/gem variants for colorblind accessibility and visual distinctness — every item now has its own unique silhouette.
> - Added **Blind Cave Mole** (`blind_mole`) with no eyes or goggles.
> - Added **Simple Clay & Carved Stone Figurines** (single-piece matte artifacts).
> - Added **Extracted Gold Nugget**, **Host Ore Boulder**, and **Programmatic Rock-Embedding Proof of Concept** composites (`poc_rock_emerald.png`, `poc_rock_gold.png`) so rocks visually show what they house without floating reward icons.

---

## 1. Cave Item & Character Audit

| Category | ID | Replaces | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Characters** | `miner` | `👷` | **Ready** | Dwarven Miner with candle helmet & pickaxe |
| | `mole` | `🐭` | **Updated** | **New Blind Cave Mole** (star nose, furred blind face) + earlier goggled alt |
| **Cave Gear** | `rope` | `🪢` | **Live** | Already wired as `public/sprites/rope.png` |
| | `lantern` | `🏮` | **Ready** | Classic brass-and-iron miner's oil lantern |
| **Mushrooms** | `mushroom` | `🍄` | **Ready** | Classic Red Spotted or Amber Bolete |
| | `glow_mushroom` | — (New) | **Ready** | Glowing Blue or Glowing Violet mushroom |
| **Simple Figurines & Relics** | `clay_figurine` | `🏺` / New | **New** | Simple hand-molded matte terracotta idol |
| | `stone_figurine` | — (New) | **New** | Rough-hewn carved limestone totem / bear carving |
| | `dwarven_idol` | — (New) | **Ready** | Ornate comparison options (Stone & Bronze / Gold) |
| | `chalice` | `🏆` | **Ready** | Ceremonial Dwarven goblet |
| | `ancient_coin` | — (New) | **Ready** | Irregular hammered anvil-stamped coin |
| | `dwarven_amulet` | — (New) | **Ready** | Bronze-gold rune medallion |
| | `dwarven_coffer` | — (New) | **Ready** | Ironbound Dwarven rune coffer |
| **Ores & Nuggets** | `gold_nugget` | `🪙` | **Updated** | **Extracted clean gold nugget** (for inventory + rock-embedding) + stone-chunk v2 |
| | `copper_nugget` | — (New) | **Ready** | Raw burnished copper ore with verdigris patina |
| | `silver_nugget` | — (New) | **Ready** | Raw metallic silver ore in slate |
| **Crystals & Gems** *(Distinct Shapes)* | `crystal` | `🔮` | **Ready** | Amethyst hexagonal prism cluster |
| | `geode` | — (New) | **Ready** | Cracked hollow stone geode |
| | `emerald` | `🟩` | **Ready** | Octagonal-cut green emerald (works extracted & rock-embedded) |
| | `ruby` | — (New) | **Ready** | Teardrop-cut crimson ruby |
| **Rock Embedding System** | `ore_rock_host` | Rock SVG | **PoC Ready** | Split 3-layer host boulder (`back` + `item` + `front_lip`) |
| **Scenery Props** | `ruin_debris` | — (Decor) | **Ready** | Cracked rune tablets & clay pot shards |
| | `broken_urn` | — (Decor) | **Ready** | Tipped cracked terracotta urn & shards |

---

## 1.5. Dwarf Style Comparison (`miner` — Full Body vs. Big-Head Chibi vs. Emoji Head)

Compare the current full-body dwarf against two cuter, more emoji-proportioned variations:

````carousel
![Chibi Big-Head Dwarven Miner (New — ~55% oversized head + stout body & pickaxe)](./assets/cave_catalog/chibi_dwarf_miner_icon_1796041288931.jpg)
<!-- slide -->
![Dwarven Miner Head Emoji-Style (New — bust/head only like 👷/🧌/👺 emojis)](./assets/cave_catalog/dwarf_miner_head_icon_1796041286386.jpg)
<!-- slide -->
![Current Wired Full-Body Dwarven Miner (for comparison)](./assets/cave_catalog/dwarven_miner_sprite_fixed_1795813010748.jpg)
````

---

## 2. Cave Characters (`miner`, `mole`)

````carousel
![Blind Cave Mole (New — furred blind face, star-nosed snout, dirt mound, digging claws)](./assets/cave_catalog/blind_mole_1795966802965.jpg)
<!-- slide -->
![Giant Cave Mole (Earlier Alt — with brass goggles)](./assets/cave_catalog/cave_mole_1795812991434.jpg)
<!-- slide -->
![Dwarven Miner (Chibi Big-Head — cute oversized head + compact pickaxe)](./assets/cave_catalog/chibi_dwarf_miner_icon_1796041288931.jpg)
<!-- slide -->
![Dwarven Miner (Emoji Head — simplified readable face & beard only)](./assets/cave_catalog/dwarf_miner_head_icon_1796041286386.jpg)
<!-- slide -->
![Dwarven Miner (Current Full-Body)](./assets/cave_catalog/dwarven_miner_sprite_fixed_1795813010748.jpg)
<!-- slide -->
![Dwarven Miner (Alt) — earlier variation](./assets/cave_catalog/dwarven_miner_sprite_1795812992698.jpg)
````

---

## 3. Simple Clay & Carved Stone Figurines vs. Ornate Dwarven Relics

````carousel
![Clay Figurine (New) — simple hand-molded matte terracotta figure](./assets/cave_catalog/clay_figurine_icon_1795966801744.jpg)
<!-- slide -->
![Carved Stone Totem (New) — rough-hewn matte limestone bear totem](./assets/cave_catalog/stone_figurine_totem_1795966819666.jpg)
<!-- slide -->
![Carved Stone Bear Figurine (New) — matte weathered limestone animal carving](./assets/cave_catalog/stone_figurine_1795966804609.jpg)
<!-- slide -->
![Ornate Dwarven Idol A (Earlier — more detailed stone & bronze warrior)](./assets/cave_catalog/dwarven_idol_stone_1795787210802.jpg)
<!-- slide -->
![Ornate Dwarven Idol B (Earlier — golden totem with emerald eyes)](./assets/cave_catalog/dwarven_idol_gold_1795787211579.jpg)
<!-- slide -->
![Ancient Dwarven Coin — Hammered Anvil Emblem](./assets/cave_catalog/ancient_coin_1795787217416.jpg)
<!-- slide -->
![Dwarven Ceremonial Chalice (replaces 🏆)](./assets/cave_catalog/dwarven_chalice_1795787220423.jpg)
<!-- slide -->
![Dwarven Rune Amulet (Octagonal Medallion)](./assets/cave_catalog/dwarven_amulet_v2_1795813066580.jpg)
<!-- slide -->
![Dwarven Rune Amulet (Round Variation)](./assets/cave_catalog/dwarven_amulet_1795813052966.jpg)
<!-- slide -->
![Dwarven Reliquary Coffer (Treasure Box)](./assets/cave_catalog/dwarven_coffer_1795813053497.jpg)
````

---

## 4. Programmatic Rock-Embedding Proof of Concept

Instead of drawing a separate embedded sprite per ore/gem or overlaying floating UI icons above rocks, a single host boulder (`ore_rock_host`) splits cleanly into:
1. **Back layer:** boulder + dark cavity interior
2. **Middle layer:** any extracted item sprite (slightly rotated & clipped)
3. **Front lip layer + cavity shadow:** foreground stone ridge overlapping the lower-right edge of the ore/gem

````carousel
![Host Ore Rock Boulder (Empty Crevice Base)](./assets/cave_catalog/ore_rock_host_1795966807412.jpg)
<!-- slide -->
![Extracted Gold Nugget (No Surrounding Rock — Inventory & Embeddable)](./assets/cave_catalog/extracted_gold_1795966806457.jpg)
<!-- slide -->
![PoC Composite: Host Rock + Extracted Gold Nugget](./assets/cave_catalog/poc_rock_gold.png)
<!-- slide -->
![PoC Composite: Host Rock + Cut Emerald Gem](./assets/cave_catalog/poc_rock_emerald.png)
````

---

## 5. Cave Gear & Mushrooms (`lantern`, `mushroom`, `glow_mushroom`)

````carousel
![Old-Fashioned Miner's Lantern (replaces 🏮)](./assets/cave_catalog/old_lantern_1795812989736.jpg)
<!-- slide -->
![Red Cave Mushroom (3-Cap Cluster)](./assets/cave_catalog/mushroom_red_1795787229062.jpg)
<!-- slide -->
![Amber Bolete Mushroom](./assets/cave_catalog/mushroom_amber_1795787205411.jpg)
<!-- slide -->
![Glowing Blue Cave Mushroom](./assets/cave_catalog/mushroom_glow_blue_1795787207817.jpg)
<!-- slide -->
![Glowing Violet Cave Mushroom](./assets/cave_catalog/mushroom_glow_violet_1795787209455.jpg)
````

---

## 6. Ores, Nuggets, Crystals & Gems (All Distinct Silhouettes)

````carousel
![Extracted Gold Nugget (Clean — replaces 🪙)](./assets/cave_catalog/extracted_gold_1795966806457.jpg)
<!-- slide -->
![Gold Nugget in Stone (Alt v2)](./assets/cave_catalog/gold_nugget_v2_1795813009119.jpg)
<!-- slide -->
![Copper Nugget — reddish copper ore with green patina](./assets/cave_catalog/copper_nugget_1795787228460.jpg)
<!-- slide -->
![Silver Nugget — bright metallic silver in slate](./assets/cave_catalog/silver_nugget_1795787232212.jpg)
<!-- slide -->
![Amethyst Crystal Cluster — replaces 🔮](./assets/cave_catalog/cave_crystal_icon_1795812994342.jpg)
<!-- slide -->
![Cracked Turquoise Geode — hollow split stone](./assets/cave_catalog/geode_crystal_1795813050160.jpg)
<!-- slide -->
![Emerald (Octagonal Cut) — replaces 🟩](./assets/cave_catalog/emerald_gem_1795787235753.jpg)
<!-- slide -->
![Ruby (Teardrop Cut)](./assets/cave_catalog/ruby_gem_1795813051275.jpg)
````

---

## 7. Archeological Decorations (Scenery Props)

````carousel
![Broken Ancient Urn — tipped terracotta urn with shards](./assets/cave_catalog/broken_urn_1795813053222.jpg)
<!-- slide -->
![Dwarven Ruin Debris — cracked rune tablets & clay pot shards](./assets/cave_catalog/ruin_debris_1795787240930.jpg)
````
