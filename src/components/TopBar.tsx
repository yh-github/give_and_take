import React from 'react';

export interface TopBarProps {
  onOpenMenu: () => void;
}

export function TopBar({
  onOpenMenu
}: TopBarProps) {
  return (
    <button 
      onClick={(e) => { e.stopPropagation(); onOpenMenu(); }} 
      className="absolute top-3 right-3 z-[150] bg-stone-800 text-stone-200 w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center rounded-full border-2 border-stone-600 shadow-lg hover:bg-stone-700 transition-colors"
      title="Settings Menu"
    >
      <span className="text-xl pt-0.5">⚙️</span>
    </button>
  );
}

export default TopBar;
