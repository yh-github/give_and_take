import React, { useEffect, useMemo, useState } from 'react';
import { MAX_UNIQUE_ITEMS } from '../constants.ts';
import { SpriteIcon } from './sprites/SpriteIcon.tsx';
import type { CampItemState, ItemDefinition, LanguageCode, LevelDefinition, TranslationDictionary } from '../types/index.ts';

export interface RaftChestModalProps {
  chestItems: CampItemState[];
  level: LevelDefinition;
  dict: TranslationDictionary;
  lang: LanguageCode;
  onStoreItem: (itemId: string, moveAll?: boolean) => void;
  onTakeItem: (itemId: string, moveAll?: boolean) => boolean;
  onClose: () => void;
}

interface StackedItemEntry {
  itemId: string;
  count: number;
  emoji: string;
  spriteId?: string;
  spriteSrc?: string;
  name: string;
}

function groupStackedItems(
  itemIds: readonly string[],
  level: LevelDefinition,
  dict: TranslationDictionary
): StackedItemEntry[] {
  const counts = new Map<string, number>();
  for (const id of itemIds) {
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  return Array.from(counts.entries()).map(([itemId, count]) => {
    const def: ItemDefinition | undefined = level.items.find((i) => i.id === itemId);
    const fallbackEmoji = itemId === 'gold_fish' ? '🐠' : itemId === 'blowfish' ? '🐡' : itemId === 'fish' ? '🐟' : '❓';
    return {
      itemId,
      count,
      emoji: def?.emoji || fallbackEmoji,
      spriteId: def?.spriteId || itemId,
      spriteSrc: def?.spriteSrc,
      name: dict.items?.[itemId] || def?.name || itemId
    };
  });
}

/**
 * Minimalist Raft Storage Chest overlay.
 * Pairs directly with the real InventoryBar below (tap or drag between Chest and Backpack).
 */
export function RaftChestModal({
  chestItems,
  level,
  dict,
  lang,
  onStoreItem,
  onTakeItem,
  onClose
}: RaftChestModalProps) {
  const [bagFullError, setBagFullError] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!bagFullError) return;
    const t = setTimeout(() => setBagFullError(false), 1800);
    return () => clearTimeout(t);
  }, [bagFullError]);

  const chestEntries = useMemo(
    () => groupStackedItems(chestItems.map((c) => c.id), level, dict),
    [chestItems, level, dict]
  );

  const tryTake = (itemId: string, moveAll = false) => {
    const ok = onTakeItem(itemId, moveAll);
    setBagFullError(!ok);
  };

  return (
    <div
      data-testid="raft-chest-modal"
      role="dialog"
      aria-modal="true"
      aria-label={dict.raftChestTitle || 'Raft Storage Chest'}
      dir={lang === 'he' ? 'rtl' : 'ltr'}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-[260] bg-slate-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4 font-sans"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropItemId = e.dataTransfer?.getData('application/x-gt-water-drop');
          if (dropItemId) {
            onStoreItem(dropItemId, false);
          }
        }}
        data-testid="raft-chest-storage-zone"
        className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-amber-950/95 via-slate-900/95 to-slate-950 border-2 border-amber-400/80 shadow-[0_0_36px_rgba(245,158,11,0.38)] p-4 text-white"
      >
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-amber-500/30">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🧰</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black font-mono">
              {chestItems.length}
            </span>
          </div>
          {bagFullError && (
            <span
              data-testid="raft-chest-full-msg"
              className="px-2 py-0.5 rounded-full bg-rose-950/90 border border-rose-400 text-rose-200 text-xs font-black"
            >
              🎒 {MAX_UNIQUE_ITEMS}/{MAX_UNIQUE_ITEMS}
            </span>
          )}
          <button
            type="button"
            data-testid="raft-chest-close"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-black cursor-pointer flex items-center justify-center"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 min-h-[5.5rem] max-h-[42dvh] overflow-y-auto">
          {chestEntries.length === 0 ? (
            <div className="h-20 flex items-center justify-center text-2xl opacity-40 select-none">
              🧰
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {chestEntries.map((entry) => (
                <div
                  key={entry.itemId}
                  draggable
                  onDragStart={(e) => {
                    if (!e.dataTransfer) return;
                    e.dataTransfer.setData('application/x-gt-chest-item', entry.itemId);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  className="relative flex flex-col items-center justify-center bg-slate-800/90 border border-slate-600/80 rounded-2xl p-2 hover:border-amber-300/80 transition-colors select-none"
                >
                  <button
                    type="button"
                    data-testid={`chest-chest-item-${entry.itemId}`}
                    onClick={() => tryTake(entry.itemId, false)}
                    title={entry.name}
                    aria-label={entry.name}
                    className="w-full h-10 flex items-center justify-center cursor-pointer"
                  >
                    <span className="text-2xl flex items-center justify-center">
                      <SpriteIcon
                        id={entry.spriteId || entry.itemId}
                        spriteSrc={entry.spriteSrc}
                        emoji={entry.emoji}
                        alt={entry.name}
                      />
                    </span>
                  </button>
                  {entry.count > 1 && (
                    <button
                      type="button"
                      data-testid={`chest-move-all-chest-${entry.itemId}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        tryTake(entry.itemId, true);
                      }}
                      title={`${entry.name} ×${entry.count}`}
                      className="-bottom-1 -right-1 absolute bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black rounded-full px-1.5 border border-blue-300 leading-tight cursor-pointer shadow"
                    >
                      ×{entry.count}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default RaftChestModal;
