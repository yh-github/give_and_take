import React, { useEffect, useMemo, useState } from 'react';
import { MAX_UNIQUE_ITEMS } from '../constants.ts';
import { SpriteIcon } from './sprites/SpriteIcon.tsx';
import type { CampItemState, ItemDefinition, LanguageCode, LevelDefinition, TranslationDictionary } from '../types/index.ts';

export interface RaftChestModalProps {
  inventory: string[];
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
 * Dual-pane Backpack <-> Raft Storage Chest modal for Under the Sea.
 * Supports one-tap single-item transfer, Move All stack button, and desktop drag-and-drop.
 */
export function RaftChestModal({
  inventory,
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
    if (!bagFullError) return;
    const t = setTimeout(() => setBagFullError(false), 1800);
    return () => clearTimeout(t);
  }, [bagFullError]);

  const backpackEntries = useMemo(
    () => groupStackedItems(inventory, level, dict),
    [inventory, level, dict]
  );
  const chestEntries = useMemo(
    () => groupStackedItems(chestItems.map((c) => c.id), level, dict),
    [chestItems, level, dict]
  );

  const uniqueBagCount = backpackEntries.length;

  const tryTake = (itemId: string, moveAll = false) => {
    const ok = onTakeItem(itemId, moveAll);
    if (!ok) {
      setBagFullError(true);
    } else {
      setBagFullError(false);
    }
  };

  const handleDragStart = (
    e: React.DragEvent,
    source: 'backpack' | 'chest',
    itemId: string
  ) => {
    if (!e.dataTransfer) return;
    e.dataTransfer.setData('application/x-gt-item', JSON.stringify({ source, itemId }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropTo = (e: React.DragEvent, target: 'backpack' | 'chest') => {
    e.preventDefault();
    const raw = e.dataTransfer?.getData('application/x-gt-item');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { source?: string; itemId?: string };
      if (!parsed?.itemId || parsed.source === target) return;
      if (target === 'chest') {
        onStoreItem(parsed.itemId, false);
      } else {
        tryTake(parsed.itemId, false);
      }
    } catch {
      // Ignore malformed drag payload
    }
  };

  const renderTile = (entry: StackedItemEntry, source: 'backpack' | 'chest') => (
    <div
      key={`${source}-${entry.itemId}`}
      draggable
      onDragStart={(e) => handleDragStart(e, source, entry.itemId)}
      className="relative flex flex-col items-center bg-slate-800/90 border border-slate-600/80 rounded-xl p-2 hover:border-amber-300/80 transition-colors select-none"
    >
      <button
        type="button"
        data-testid={`chest-${source}-item-${entry.itemId}`}
        onClick={() => (source === 'backpack' ? onStoreItem(entry.itemId, false) : tryTake(entry.itemId, false))}
        title={entry.name}
        className="w-full flex flex-col items-center gap-1 cursor-pointer"
      >
        <span className="text-2xl flex items-center justify-center relative">
          <SpriteIcon
            id={entry.spriteId || entry.itemId}
            spriteSrc={entry.spriteSrc}
            emoji={entry.emoji}
            alt={entry.name}
          />
          {entry.count > 1 && (
            <span className=" -bottom-1 -right-2.5 absolute bg-blue-600 text-white text-[10px] font-black rounded-full px-1.5 border border-blue-300 leading-tight">
              ×{entry.count}
            </span>
          )}
        </span>
        <span className="text-[11px] font-bold text-slate-200 leading-tight line-clamp-1">
          {entry.name}
        </span>
      </button>
      {entry.count > 1 && (
        <button
          type="button"
          data-testid={`chest-move-all-${source}-${entry.itemId}`}
          onClick={(e) => {
            e.stopPropagation();
            if (source === 'backpack') onStoreItem(entry.itemId, true);
            else tryTake(entry.itemId, true);
          }}
          className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-200 border border-amber-400/50 hover:bg-amber-500/40 cursor-pointer"
        >
          {dict.raftChestMoveAll || 'All'} ×{entry.count}
        </button>
      )}
    </div>
  );

  return (
    <div
      data-testid="raft-chest-modal"
      role="dialog"
      aria-modal="true"
      dir={lang === 'he' ? 'rtl' : 'ltr'}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-[260] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 font-sans"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[86dvh] overflow-y-auto rounded-3xl bg-gradient-to-b from-amber-950/95 via-slate-900 to-slate-950 border-2 border-amber-400/80 shadow-[0_0_40px_rgba(245,158,11,0.35)] p-4 sm:p-5 text-white"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-amber-500/30">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🧰</span>
            <h2 className="text-lg sm:text-xl font-black text-amber-200 tracking-wide">
              {dict.raftChestTitle || 'Raft Storage Chest'}
            </h2>
          </div>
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

        <p className="mt-2 text-xs text-amber-100/85 leading-snug">
          {dict.raftChestDesc || 'Tap or drag items between your backpack and your chest. Unlimited chest space.'}
        </p>

        {bagFullError && (
          <div
            data-testid="raft-chest-full-msg"
            className="mt-2 px-3 py-1.5 rounded-xl bg-rose-950/90 border border-rose-400 text-rose-200 text-xs font-black text-center"
          >
            🎒 {dict.inventoryFull || 'Bag Full (4/4)'}
          </div>
        )}

        {/* Backpack Panel */}
        <div
          data-testid="raft-chest-backpack-zone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleDropTo(e, 'backpack')}
          className="mt-3 rounded-2xl bg-slate-900/80 border border-cyan-500/35 p-3"
        >
          <div className="flex items-center justify-between text-xs font-black text-cyan-200 mb-2">
            <span>🎒 {dict.raftChestBackpack || 'Backpack'}</span>
            <span>
              {uniqueBagCount}/{MAX_UNIQUE_ITEMS}
            </span>
          </div>
          {backpackEntries.length === 0 ? (
            <div className="text-xs text-slate-400 text-center py-3">0/{MAX_UNIQUE_ITEMS}</div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {backpackEntries.map((entry) => renderTile(entry, 'backpack'))}
            </div>
          )}
        </div>

        {/* Raft Chest Panel */}
        <div
          data-testid="raft-chest-storage-zone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleDropTo(e, 'chest')}
          className="mt-3 rounded-2xl bg-amber-950/35 border border-amber-400/40 p-3"
        >
          <div className="flex items-center justify-between text-xs font-black text-amber-200 mb-2">
            <span>🧰 {dict.raftChestStorage || 'Raft Chest'}</span>
            <span>{chestItems.length}</span>
          </div>
          {chestEntries.length === 0 ? (
            <div className="text-xs text-amber-100/60 text-center py-4">
              {dict.raftChestEmpty || 'Your raft chest is empty.'}
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {chestEntries.map((entry) => renderTile(entry, 'chest'))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default RaftChestModal;
