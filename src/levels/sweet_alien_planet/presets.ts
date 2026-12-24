import type { CampaignPresetId, DeepCavePresetId } from '../../types/index.ts';
import type { ShuffleSettings } from './scoopShuffleEngine.ts';

export interface TradeSettings {
  /** Aliens that want plain items, next to the ones that want a cone. */
  itemTraders: number;
  /** Things lying around at the start. */
  freeItems: number;
  /** The shortest way to win trades with at least this many aliens (the exit included). */
  minTrades: number;
  /** The share of careless games that run out before the exit: at least and at most. */
  lostShare: readonly [number, number];
}

/**
 * Difficulty of Sweet Alien Planet. The menu's steps setting (`targetSteps`) picks one of these recipes.
 */
export interface SweetAlienPresetConfig {
  id: CampaignPresetId;
  targetSteps: number;
  numDiggers: number;
  /** How many rules each order has; the last one is the exit's. */
  rulesPerOrder: readonly number[];
  /** The trade puzzle (`generator.ts`). `null`: ingredients grow on patches and never run out. */
  trades: TradeSettings | null;
  shuffle: ShuffleSettings;
  /** How the aliens judge a finished cone (`IceCreamOrder`). */
  judging: { eatsWrongCones: boolean; hidesVerdict: boolean };
}

/** Fewer than the buckets, so opening an empty one costs something. */
const PICKS = 2;

export const SWEET_ALIEN_PRESETS: Record<CampaignPresetId, SweetAlienPresetConfig> = {
  easy: {
    id: 'easy',
    targetSteps: 3,
    numDiggers: 0,
    rulesPerOrder: [1, 1, 1],
    trades: null,
    shuffle: { buckets: 3, swaps: 4, swapMs: 680, picks: PICKS, marksPaid: true },
    judging: { eatsWrongCones: false, hidesVerdict: false }
  },
  normal: {
    id: 'normal',
    targetSteps: 4,
    numDiggers: 0,
    rulesPerOrder: [1, 1, 2],
    trades: { itemTraders: 3, freeItems: 3, minTrades: 5, lostShare: [0.4, 0.85] },
    shuffle: { buckets: 3, swaps: 5, swapMs: 520, picks: PICKS, marksPaid: false },
    judging: { eatsWrongCones: true, hidesVerdict: false }
  },
  hard: {
    id: 'hard',
    targetSteps: 5,
    numDiggers: 0,
    rulesPerOrder: [2, 2, 2, 3],
    trades: { itemTraders: 3, freeItems: 3, minTrades: 6, lostShare: [0.6, 0.95] },
    shuffle: { buckets: 4, swaps: 7, swapMs: 400, picks: PICKS, marksPaid: false },
    judging: { eatsWrongCones: true, hidesVerdict: true }
  },
  expert: {
    id: 'expert',
    targetSteps: 6,
    numDiggers: 0,
    rulesPerOrder: [2, 3, 3, 3],
    trades: { itemTraders: 3, freeItems: 3, minTrades: 6, lostShare: [0.8, 1] },
    shuffle: { buckets: 5, swaps: 9, swapMs: 320, picks: PICKS, marksPaid: false },
    judging: { eatsWrongCones: true, hidesVerdict: true }
  }
};

export const DEFAULT_SWEET_ALIEN_SETTINGS = {
  targetSteps: SWEET_ALIEN_PRESETS.normal.targetSteps,
  numDiggers: SWEET_ALIEN_PRESETS.normal.numDiggers
};

const STEPS = Object.values(SWEET_ALIEN_PRESETS).map(p => p.targetSteps);
export const SWEET_ALIEN_KNOB_DEFS = {
  targetSteps: { min: Math.min(...STEPS), max: Math.max(...STEPS), step: 1 },
  numDiggers: { min: 0, max: 0, step: 1 }
};

/** The recipe for a steps setting (the nearest one, whatever the number). */
export function sweetAlienPresetFor(targetSteps: unknown): SweetAlienPresetConfig {
  const { min, max } = SWEET_ALIEN_KNOB_DEFS.targetSteps;
  const steps = Number.isFinite(Number(targetSteps)) && targetSteps !== null
    ? Math.round(Math.max(min, Math.min(max, Number(targetSteps))))
    : DEFAULT_SWEET_ALIEN_SETTINGS.targetSteps;
  return Object.values(SWEET_ALIEN_PRESETS).find(p => p.targetSteps === steps) ?? SWEET_ALIEN_PRESETS.normal;
}

export const detectSweetAlienPresetId = (settings: { targetSteps?: number }): DeepCavePresetId =>
  sweetAlienPresetFor(settings.targetSteps).id;

export const normalizeSweetAlienSettings = (settings: { targetSteps?: number }) => ({
  targetSteps: sweetAlienPresetFor(settings.targetSteps).targetSteps,
  numDiggers: 0
});
