/** Chains of trades: each trader wants what the one before gives. */
import { shuffle, type RNG } from '../../logic/rng.ts';
import type { Islander } from './data.ts';

export interface Person extends Omit<Islander, 'zone'> {
  id: string;
  zone: number;
}
export interface Slot {
  /** Where the trader lives. */
  zone: number;
  /** What grows wild there. */
  wild: readonly string[];
  /** First of its chain: wants something wild. */
  first: boolean;
  /** Last of its chain: gives one of these. */
  mustGive: readonly string[] | null;
}
export interface Trade {
  person: Person;
  wants: string[];
  gives: string;
}

/**
 * Gives every slot a person who wants what the one before gives. Each person and each good is used once,
 * but for the `reserved` goods: those come only from slots that must give them.
 */
export function castChains(
  slots: readonly Slot[], people: readonly Person[], reserved: readonly string[], rng: RNG
): Trade[] | null {
  const usedPeople = new Set<string>();
  const usedGoods = new Set<string>();
  const trades: Trade[] = [];
  const wildFirst: string[] = [];
  let tries = 0;

  const fill = (k: number): boolean => {
    if (k === slots.length) return true;
    if (++tries > 20000) return false;
    const { zone, wild: growing, first, mustGive } = slots[k];
    for (const person of shuffle(people.filter((p) => p.zone === zone && !usedPeople.has(p.id)), rng)) {
      let input = '';
      if (first) {
        // Different chains start with different wild things as long as there are any
        const wild = shuffle(growing.filter((w) => person.wants.includes(w)), rng);
        input = wild.find((w) => !wildFirst.includes(w)) ?? wild[0] ?? '';
      } else {
        const { gives } = trades[k - 1];
        if (person.wants.includes(gives)) input = gives;
      }
      if (!input) continue;
      const wares = shuffle(person.gives, rng).filter((g) => !usedGoods.has(g) && (mustGive ? mustGive.includes(g) : !reserved.includes(g)));
      for (const gives of wares) {
        usedPeople.add(person.id);
        if (!reserved.includes(gives)) usedGoods.add(gives);
        trades.push({ person, wants: [input], gives });
        if (first) wildFirst.push(input);
        if (fill(k + 1)) return true;
        if (first) wildFirst.pop();
        trades.pop();
        usedGoods.delete(gives);
        usedPeople.delete(person.id);
      }
    }
    return false;
  };
  return fill(0) ? trades : null;
}
