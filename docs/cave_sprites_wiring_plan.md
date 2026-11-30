# Cave Sprites & Archeological Decorations — Wiring Handoff Plan

This document specifies how to wire the 5 prepared transparent PNG sprites in `public/sprites/` into the Cave levels (`underground` and `deep_cave`) and optionally upgrade rock-embedded ores to a hybrid procedural model.

> **Why this is staged as a handoff plan:** Other agents currently have active uncommitted edits across `GameEntity.tsx`, `GameInstance.tsx`, `WorldViewport.tsx`, `src/levels/cave_shared/components.tsx`, `src/levels/underground/components.tsx`, `src/logic/*`, and `src/types/*`. All 5 image assets are already generated and transparency-verified on disk, and none of the tracked files were touched.

---

## 1. Ready-to-Use Sprite Assets (`public/sprites/`)

All 5 PNGs are trimmed, centered, padded (~4% border, `509x509`), anti-aliased for dark cave floors, with enclosed white pockets removed (miner's rope loop, broken urn handle loop, ruin debris gap) and specular highlights preserved:

| File | Logical ID / Kind | Replaces | Notes |
| :--- | :--- | :--- | :--- |
| `public/sprites/miner.png` | `miner` (plus `miner_*` prefix IDs) | `👷` | Dwarven Miner with candle helmet, pickaxe, and rope coil |
| `public/sprites/emerald.png` | `emerald` | `🟩` | Octagonal-cut emerald (used in inventory, tooltips, and embedded in boulders/veins) |
| `public/sprites/chalice.png` | `chalice` | `🏆` | Ceremonial Dwarven ruby goblet (note: also upgrades `shipwreck` chalice) |
| `public/sprites/broken_urn.png` | `broken_urn` (`CaveLandmarkKind`) | — (New Decor) | Tipped terracotta urn & pottery shards (cave floor scenery) |
| `public/sprites/ruin_debris.png` | `ruin_debris` (`CaveLandmarkKind`) | — (New Decor) | Cracked Dwarven rune tablets & clay pot shards (cave floor scenery) |

---

## 2. Wiring Instructions (Apply After In-Flight Cave Edits Land)

### Step A — Register `miner`, `emerald`, and `chalice` (`src/components/sprites/registry.ts`)

1. Add entries to `SPRITE_REGISTRY`:

```ts
  miner: {
    kind: 'image',
    src: './sprites/miner.png',
    alt: 'Dwarven Miner'
  },
  emerald: {
    kind: 'image',
    src: './sprites/emerald.png',
    alt: 'Emerald'
  },
  chalice: {
    kind: 'image',
    src: './sprites/chalice.png',
    alt: 'Dwarven Chalice'
  }
```

2. Add template-prefix fallback resolution in `resolveSpriteAsset(id, spriteSrc)`:

```ts
const ENTITY_SPRITE_PREFIXES = ['miner'] as const;

export function resolveSpriteAsset(id?: string | null, spriteSrc?: string | null): SpriteAsset | null {
  if (spriteSrc) {
    return {
      kind: 'image',
      src: spriteSrc,
      alt: id || undefined
    };
  }
  if (!id) return null;
  if (SPRITE_REGISTRY[id]) return SPRITE_REGISTRY[id];

  for (const prefix of ENTITY_SPRITE_PREFIXES) {
    if (id.startsWith(`${prefix}_`) && SPRITE_REGISTRY[prefix]) {
      return SPRITE_REGISTRY[prefix];
    }
  }
  return null;
}
```

**Why prefix fallback is required:** `src/levels/underground/generator.ts` and `src/levels/deep_cave/missionGraph.ts` assign runtime IDs like `miner_core_1`, `miner_tr_3`, `miner_decoy_5`, `miner_trap_1px_2`, and `miner_rh_4`, and `src/components/GameEntity.tsx` resolves entity sprites via `ent.spriteId || ent.id`. Without checking `${prefix}_`, generated miners fall back to `👷`.

**Side-effects check:**
- `chalice` is shared with `shipwreck` (`src/levels/shipwreck/data.ts`), so registering it replaces `🏆` everywhere `chalice` appears.
- `public/classic/` is a frozen standalone build and is completely unaffected.

---

### Step B — Extend `CaveLandmarkKind` (`src/types/geometry.ts`)

Add `'broken_urn'` and `'ruin_debris'` to `CaveLandmarkKind`:

```ts
export type CaveLandmarkKind =
  | 'mushroom_grove'
  | 'ruined_arch'
  | 'vault_sanctum'
  | 'abyss_exit_sanctum'
  | 'mine_timbers'
  | 'rubble_pile'
  | 'broken_urn'
  | 'ruin_debris';
```

---

### Step C — Render Archeological Props & Embedded Rock Rewards (`src/levels/cave_shared/components.tsx` & `src/components/GameEntity.tsx`)

1. **`renderCaveLandmarkSVG(lm, idPrefix)` in `src/levels/cave_shared/components.tsx`:**
   Add cases for `'broken_urn'` and `'ruin_debris'` inside the `switch (lm.kind)` block, placing a subtle ground shadow beneath the PNG `<image>`:

```tsx
    case 'broken_urn':
      return (
        <g key={lm.id} transform={tf} opacity="0.92">
          <ellipse cx="0" cy="4.2" rx="5.4" ry="1.8" fill="#090706" opacity="0.6" />
          <image
            href="./sprites/broken_urn.png"
            x="-6.5"
            y="-6.5"
            width="13"
            height="13"
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      );
    case 'ruin_debris':
      return (
        <g key={lm.id} transform={tf} opacity="0.92">
          <ellipse cx="0" cy="4.6" rx="5.8" ry="1.9" fill="#090706" opacity="0.6" />
          <image
            href="./sprites/ruin_debris.png"
            x="-7"
            y="-7"
            width="14"
            height="14"
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      );
```

2. **Non-segmented `CaveRockSVG` embedded reward sprite (`src/levels/cave_shared/components.tsx` + `src/components/GameEntity.tsx`):**
   - Currently, segmented rocks render `<SvgEmbeddedSprite id={rewardDef?.spriteId || seg.reward} ... />` (so `emerald` already shows `emerald.png` on segmented boulders), whereas non-segmented `CaveRockSVG` (line ~1420) only accepts `embeddedRewardEmoji` and renders `<text>{embeddedRewardEmoji}</text>`.
   - Add `embeddedRewardId?: string | null` and `embeddedRewardSpriteSrc?: string | null` to `CaveRockSVGProps` and pass `embeddedRewardId={rewardItem?.spriteId || rewardItem?.id}` and `embeddedRewardSpriteSrc={rewardItem?.spriteSrc}` from `GameEntity.tsx`, replacing the `<text>` inside the embedded mineral pocket with `<SvgEmbeddedSprite>`.

---

### Step D — Place Archeological Props in Cave Landmarks (`src/levels/underground/components.tsx` + optional `src/levels/deep_cave/landmarks.ts`)

1. **`src/levels/underground/components.tsx` (`UNDERGROUND_LANDMARKS`):**
   Add 4 floor-edge placements that sit cleanly near walls without blocking hero pathing:

```ts
  { id: 'ug_lm_urn_z1', kind: 'broken_urn', x: 24, y: 34, scale: 0.95, rotation: -6 },
  { id: 'ug_lm_debris_z4', kind: 'ruin_debris', x: 75, y: 138, scale: 1.0, rotation: 5 },
  { id: 'ug_lm_urn_z5', kind: 'broken_urn', x: 26, y: 162, scale: 0.9, rotation: 8 },
  { id: 'ug_lm_debris_z8', kind: 'ruin_debris', x: 81, y: 212, scale: 0.95, rotation: -4 },
```

   **Test pitfall:** Do NOT add `ruined_arch` or `mushroom_grove` to `UNDERGROUND_LANDMARKS` — `tests/underground_upgrade.test.jsx` explicitly asserts both are `false`. Adding `broken_urn` and `ruin_debris` keeps all existing assertions green.

2. **Optional (`deep_cave`):** In `src/levels/deep_cave/landmarks.ts`, scatter `'broken_urn'` / `'ruin_debris'` landmarks using the existing ruined masonry chamber placement logic so both cave levels share the new props.

---

### Step E — Tests & Verification

1. **`tests/components.test.jsx`:** Add cases verifying:
   - `<SpriteIcon id="miner" />` and `<SpriteIcon id="miner_core_1" />` render `<img src="./sprites/miner.png" />`
   - `<SpriteIcon id="emerald" />` renders `<img src="./sprites/emerald.png" />`
   - `<SpriteIcon id="chalice" />` renders `<img src="./sprites/chalice.png" />`
2. **`tests/underground_upgrade.test.jsx`:** Assert `UndergroundBackground` renders `<image href="./sprites/broken_urn.png">` and `<image href="./sprites/ruin_debris.png">`.
3. Run:
   - `npm test` (confirm `< 9s`)
   - `npm run build`

---

## 3. Recommended Phase 2: Hybrid Procedural Ore-in-Rock Architecture

Instead of switching cave boulders to static raster images (which would flatten dynamic torch facet lighting and repeat silhouettes) or relying on circular amber UI badges over rocks:

1. **Keep the procedural faceted SVG boulders** in `CaveRockSVG` (and procedural veins in `OreVeinSVG`) so `calculateFacetLighting(...)` continues shading each rock face toward the hero's torch in real time, silhouettes stay seed-varied, and pickaxe breakage reduces them to rubble scree with no "empty crevice" sprite needed.
2. **Swap only the middle gem/ore badge for a sandwiched `<SvgEmbeddedSprite>`:** Split the boulder's `facets` into back facets (drawn first), draw a dark jagged procedural crevice `<path>` + `<SvgEmbeddedSprite>` rotated by deterministic hash seed, then draw 1–2 front-lower `boulder.facets` on top so the stone lip naturally overlaps the embedded `emerald.png` / extracted nugget / crystal without any floating circular icon border.
