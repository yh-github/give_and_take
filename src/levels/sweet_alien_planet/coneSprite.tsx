/**
 * A cone item's picture as an image address, so the backpack, flying loot and bubbles draw it like any other item
 * sprite. The same shapes and colors as `iceCreamArt.tsx`, in one SVG.
 */
import type { ItemDefinition } from '../../types/index.ts';
import { CONE_SLOTS, scoopsOf, toppingOf } from './cones.ts';
import { FLAVOR_META } from './iceCreamArt.tsx';
import type { FlavorId, ToppingId } from './iceCreamLogic.ts';

const SCOOP_STEP = 15;
const DOME =
  'M5 19C5 9.5 11 4 18 4C25 4 31 9.5 31 19C31 23 28 24.5 25 23.5C23 26 20.5 26 18 24.5C15.5 26 13 26 11 23.5C8 24.5 5 23 5 19Z';

/** Speckles that tell the flavors apart without color. */
const SPECKLES: Partial<Record<FlavorId, string>> = {
  strawberry:
    '<g fill="#be123c" opacity=".7"><circle cx="15" cy="12" r="1.3"/><circle cx="22" cy="10" r="1.3"/><circle cx="25" cy="16" r="1.2"/><circle cx="11" cy="16" r="1.2"/></g>',
  vanilla:
    '<g fill="#78350f" opacity=".5"><circle cx="14" cy="14" r=".9"/><circle cx="21" cy="11" r=".9"/><circle cx="24" cy="16" r=".9"/></g>',
  chocolate:
    '<g fill="#fbbf24" opacity=".6"><rect x="13" y="12" width="3.4" height="2.4" rx=".6"/><rect x="21" y="11" width="3.2" height="2.4" rx=".6"/></g>',
  blueberry:
    '<g fill="#312e81" opacity=".6"><circle cx="15" cy="12" r="1.7"/><circle cx="22" cy="10" r="1.5"/><circle cx="25" cy="16" r="1.4"/></g>',
  mint: '<g fill="#064e3b" opacity=".6"><path d="M11 16l4-3-1 5z"/><path d="M20 11l4-1-1 5z"/></g>'
};

/** On the top scoop, whose dome starts at y 4. */
const TOPPING_ART: Partial<Record<ToppingId, string>> = {
  cherry:
    '<path d="M18 -2C19 -7 22 -8 25 -8" fill="none" stroke="#15803d" stroke-width="1.8" stroke-linecap="round"/>' +
    '<circle cx="18" cy="2" r="5" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.4"/><ellipse cx="16.3" cy=".4" rx="1.6" ry="1" fill="#fca5a5"/>',
  sprinkles:
    '<g stroke-width="2.4" stroke-linecap="round"><path d="M10 9l3-2" stroke="#2563eb"/><path d="M16 5l3 1" stroke="#eab308"/><path d="M23 7l2 3" stroke="#16a34a"/><path d="M14 13l3 1" stroke="#f97316"/><path d="M21 13l3-1" stroke="#7c3aed"/></g>'
};
/** Room above the scoops for a topping. */
const TOPPING_HEIGHT = 9;

/** The cone with its scoops; the places still free on an unfinished one are dashed outlines. */
export function coneSpriteSrc(scoops: readonly FlavorId[], topping: ToppingId | null = null): string {
  const slots = Math.max(CONE_SLOTS, scoops.length);
  const yOf = (slot: number) => (slots - 1 - slot) * SCOOP_STEP;
  const coneTop = 4 + slots * SCOOP_STEP + 3;
  const cone =
    `<g transform="translate(0 ${coneTop})"><path d="M7 0H29L18 27Z" fill="#f59e0b" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>` +
    '<path d="M11 3L21 19M25 3L15 19" stroke="#b45309" stroke-width="1.2" opacity=".65"/></g>';
  // From the bottom up, each scoop sitting on the one below.
  const stack = scoops.map((flavor, i) => {
    const { fill, shade, highlight } = FLAVOR_META[flavor];
    return (
      `<g transform="translate(0 ${yOf(i)})"><path d="${DOME}" fill="${fill}" stroke="${shade}" stroke-width="1.8"/>` +
      `<ellipse cx="12" cy="10" rx="3" ry="1.8" transform="rotate(-24 12 10)" fill="${highlight}"/>${SPECKLES[flavor] ?? ''}</g>`
    );
  });
  const free = Array.from(
    { length: slots - scoops.length },
    (_, i) =>
      `<circle cx="18" cy="${yOf(scoops.length + i) + 15}" r="10" fill="#fff" fill-opacity=".85" stroke="#78716c" stroke-width="2" stroke-dasharray="4 3"/>`
  );
  const top = topping ? 1 - TOPPING_HEIGHT : 1;
  const height = coneTop + 31 - top;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 ${top} 32 ${height}" width="64" height="${height * 2}">${cone}${free.reverse().join('')}${stack.join('')}${(topping && TOPPING_ART[topping]) ?? ''}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** The sprinkles as an item, with the strokes they are drawn with in orders and on cones. */
const SPRINKLES_SRC = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="7 1 21 16" width="84" height="64">' +
  `<g stroke="#44403c" stroke-width="1">${TOPPING_ART.sprinkles!.replaceAll('stroke-width="2.4"', 'stroke-width="3"')}</g></svg>`
)}`;

export function withConeSprite(item: ItemDefinition): ItemDefinition {
  if (item.id === 'sprinkles') return { ...item, spriteSrc: SPRINKLES_SRC };
  const scoops = scoopsOf(item.id);
  return scoops ? { ...item, spriteSrc: coneSpriteSrc(scoops, toppingOf(item.id)) } : item;
}
