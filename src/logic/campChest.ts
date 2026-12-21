import type {
  CampChestTheme,
  CampItemState,
  LevelDefinition,
  Point2D,
  TranslationDictionary
} from '../types/index.ts';
import { canFitInInventory } from './rules.ts';

export const CAMP_ARRIVAL_RADIUS = 10;

export interface CampChestConfig {
  enabled: boolean;
  icon: string;
  titleKey: string;
  fallbackTitle: string;
  theme: CampChestTheme;
}

export interface CampChestThemeStyle {
  panelClass: string;
  headerBorderClass: string;
  countBadgeClass: string;
  triggerButtonClass: string;
  triggerBadgeClass: string;
}

export const CHEST_THEME_STYLES: Record<CampChestTheme, CampChestThemeStyle> = {
  raft: {
    panelClass: 'bg-gradient-to-b from-amber-950/95 via-slate-900/95 to-slate-950 border-amber-400/80 shadow-[0_0_36px_rgba(245,158,11,0.38)]',
    headerBorderClass: 'border-amber-500/30',
    countBadgeClass: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
    triggerButtonClass: 'bg-amber-900/95 hover:bg-amber-800 border-amber-300 text-amber-100',
    triggerBadgeClass: 'bg-amber-400 text-stone-950'
  },
  tent: {
    panelClass: 'bg-gradient-to-b from-stone-900/95 via-amber-950/90 to-stone-950 border-amber-400/80 shadow-[0_0_36px_rgba(245,158,11,0.34)]',
    headerBorderClass: 'border-amber-500/30',
    countBadgeClass: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
    triggerButtonClass: 'bg-amber-900/95 hover:bg-amber-800 border-amber-300 text-amber-100',
    triggerBadgeClass: 'bg-amber-400 text-stone-950'
  },
  anchor: {
    panelClass: 'bg-gradient-to-b from-cyan-950/95 via-slate-900/95 to-slate-950 border-cyan-300/80 shadow-[0_0_36px_rgba(34,211,238,0.32)]',
    headerBorderClass: 'border-cyan-400/30',
    countBadgeClass: 'bg-cyan-500/20 border-cyan-300/50 text-cyan-100',
    triggerButtonClass: 'bg-slate-900/95 hover:bg-slate-800 border-cyan-300 text-cyan-100',
    triggerBadgeClass: 'bg-cyan-300 text-slate-950'
  },
  pavilion: {
    panelClass: 'bg-gradient-to-b from-indigo-950/95 via-slate-900/95 to-slate-950 border-amber-300/80 shadow-[0_0_36px_rgba(129,140,248,0.34)]',
    headerBorderClass: 'border-indigo-400/30',
    countBadgeClass: 'bg-indigo-500/25 border-amber-300/50 text-amber-200',
    triggerButtonClass: 'bg-slate-900/95 hover:bg-slate-800 border-amber-300 text-amber-100',
    triggerBadgeClass: 'bg-amber-400 text-stone-950'
  }
};

const DEFAULT_THEME_BY_LEVEL: Record<string, { theme: CampChestTheme; titleKey: string; fallbackTitle: string }> = {
  underwater: { theme: 'raft', titleKey: 'raftChestTitle', fallbackTitle: 'Raft Storage Chest' },
  shipwreck: { theme: 'anchor', titleKey: 'anchorChestTitle', fallbackTitle: 'Anchor Salvage Chest' },
  shipwreck_v2: { theme: 'anchor', titleKey: 'anchorChestTitle', fallbackTitle: 'Anchor Salvage Chest' },
  ninja_garden: { theme: 'pavilion', titleKey: 'pavilionChestTitle', fallbackTitle: 'Pavilion Storage Chest' }
};

/**
 * Resolves the camp storage chest configuration for any level (single source of truth).
 */
export function getCampChestConfig(
  level: Pick<LevelDefinition, 'id' | 'mechanics'> | null | undefined
): CampChestConfig {
  const enabled = Boolean(level && level.mechanics?.hasCampChest !== false);
  const defaults = (level?.id && DEFAULT_THEME_BY_LEVEL[level.id]) || {
    theme: 'tent' as CampChestTheme,
    titleKey: 'tentChestTitle',
    fallbackTitle: 'Camp Storage Chest'
  };
  const override = level?.mechanics?.campChest;
  const titleKey = override?.titleKey !== undefined
    ? override.titleKey
    : (override?.fallbackTitle ? '' : defaults.titleKey);
  return {
    enabled,
    icon: override?.icon || '🧰',
    titleKey,
    fallbackTitle: override?.fallbackTitle || defaults.fallbackTitle,
    theme: override?.theme || defaults.theme
  };
}

/**
 * Resolves the localized display title for a camp chest configuration.
 */
export function resolveCampChestTitle(
  config: CampChestConfig,
  dict: TranslationDictionary | null | undefined
): string {
  const localized = dict ? (dict as unknown as Record<string, unknown>)[config.titleKey] : undefined;
  return typeof localized === 'string' && localized.length > 0 ? localized : config.fallbackTitle;
}

/**
 * Returns true if a `CampItemState` entry belongs to the camp storage chest rather than
 * being dropped in the world (e.g., cave floor auto-drops or floating/sunken sea drops).
 */
export function isCampChestItem(
  levelId: string | undefined,
  item: Pick<CampItemState, 'inChest' | 'isFloating' | 'isSunken'>
): boolean {
  if (item.inChest !== undefined) return Boolean(item.inChest);
  // Backward compatibility for legacy underwater saves created before `inChest` existed.
  return levelId === 'underwater' && !item.isFloating && !item.isSunken;
}

/**
 * Filters all camp chest items for the given level.
 */
export function getCampChestItems(
  level: Pick<LevelDefinition, 'id' | 'mechanics'> | null | undefined,
  campItems: readonly CampItemState[]
): CampItemState[] {
  if (!getCampChestConfig(level).enabled) return [];
  return campItems.filter((ci) => isCampChestItem(level?.id, ci));
}

/**
 * Determines whether the hero is already standing at/next to the camp anchor.
 */
export function isHeroAtCamp(
  level: { id?: string; mechanics?: { campArrivalMaxY?: number } } | null | undefined,
  pos: Point2D | null | undefined,
  campPos: Point2D | null | undefined,
  yScale = 1
): boolean {
  if (!pos || !campPos) return false;
  if (level?.mechanics?.campArrivalMaxY != null) {
    return pos.y <= level.mechanics.campArrivalMaxY;
  }
  const dx = pos.x - campPos.x;
  const dy = (pos.y - campPos.y) * yScale;
  return Math.hypot(dx, dy) <= CAMP_ARRIVAL_RADIUS;
}

/**
 * The vertical scale `isHeroAtCamp` uses on `level` (tall non-isotropic maps measure y in screen units).
 */
export function getCampYScale(
  level: Pick<LevelDefinition, 'mechanics'>,
  geometry?: { screens?: number } | null
): number {
  if (level.mechanics.useIsotropicCoords) return 1;
  return level.mechanics.yScaleOverride ?? (geometry?.screens || level.mechanics.screens || 1);
}

/** Uid for the `index`-th new chest entry (the app's default mixes the clock with randomness). */
export type CampUidSource = number | ((index: number) => string | number);

export interface StoreCampChestResult {
  changed: boolean;
  removedCount: number;
  nextInventory: string[];
  nextCampItems: CampItemState[];
}

/**
 * Moves 1 (or all) copies of `itemId` from the backpack into the camp chest. `uids` mints the new entries'
 * uids: a timestamp base (default `Date.now()`, plus a random fraction) or a function (the engine passes its
 * deterministic counter).
 */
export function storeItemInCampChest(
  inventory: readonly string[],
  campItems: readonly CampItemState[],
  itemId: string,
  campPos: Point2D,
  moveAll = false,
  uids: CampUidSource = Date.now()
): StoreCampChestResult {
  if (!inventory.includes(itemId)) {
    return {
      changed: false,
      removedCount: 0,
      nextInventory: [...inventory],
      nextCampItems: [...campItems]
    };
  }
  const removedCount = moveAll ? inventory.filter((id) => id === itemId).length : 1;
  let remainingToRemove = removedCount;
  const nextInventory = inventory.filter((id) => {
    if (id === itemId && remainingToRemove > 0) {
      remainingToRemove -= 1;
      return false;
    }
    return true;
  });
  const newEntries: CampItemState[] = Array.from({ length: removedCount }, (_, idx) => ({
    id: itemId,
    x: campPos.x,
    y: campPos.y,
    uid: typeof uids === 'function' ? uids(idx) : uids + idx + Math.random(),
    isFloating: false,
    isSunken: false,
    inChest: true
  }));
  return {
    changed: true,
    removedCount,
    nextInventory,
    nextCampItems: [...campItems, ...newEntries]
  };
}

export interface TakeCampChestResult {
  ok: boolean;
  nextInventory: string[];
  nextCampItems: CampItemState[];
}

/**
 * Moves 1 (or all) copies of `itemId` from the camp chest back into the backpack
 * if unique-slot capacity permits.
 */
export function takeItemFromCampChest(
  inventory: readonly string[],
  campItems: readonly CampItemState[],
  levelId: string | undefined,
  itemId: string,
  moveAll = false
): TakeCampChestResult {
  const matching = campItems.filter((ci) => isCampChestItem(levelId, ci) && ci.id === itemId);
  if (matching.length === 0) {
    return {
      ok: false,
      nextInventory: [...inventory],
      nextCampItems: [...campItems]
    };
  }
  const takeCount = moveAll ? matching.length : 1;
  const { fits } = canFitInInventory(inventory, [], itemId, undefined, takeCount);
  if (!fits) {
    return {
      ok: false,
      nextInventory: [...inventory],
      nextCampItems: [...campItems]
    };
  }
  const removedUids = new Set(matching.slice(0, takeCount).map((m) => m.uid));
  return {
    ok: true,
    nextInventory: [...inventory, ...Array.from({ length: takeCount }, () => itemId)],
    nextCampItems: campItems.filter((ci) => !removedUids.has(ci.uid))
  };
}
