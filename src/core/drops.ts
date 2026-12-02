import { ZONES } from './data';
import { ITEMS } from './items';
import type { Rng } from './rng';
import { SP_PER_LEVEL } from './stats';

// Who drops what. Modelled on how drop tables work in luck-driven inflation RPGs: every monster has
// its own short list, each entry's chance climbs with luck and levels off at a cap, and rare entries
// start near zero so they only show up once you invest in luck. All numbers are original.

export interface DropEntry {
  /** One of these is picked at random when the entry hits. */
  items: string[];
  /** Chance at zero luck. */
  base: number;
  /** Chance at full luck. */
  max: number;
  /** >1 makes the entry need more luck before it climbs (rare drops). */
  gate: number;
}

/** Rare item per species (same order as ZONES[z].species), and each dragon's treasure. */
export const SPECIES_RARE: string[][] = [
  ['jellyshield', 'bunnyband'],
  ['shroomhat', 'grapestaff'],
  ['cottonbell', 'bubblewand'],
  ['starcharm', 'sodaarmor'],
  ['snowscarf', 'iceglasses'],
  ['puddingjar', 'flameheart'],
];
export const DRAGON_TREASURE: string[] = ['berrysword', 'sporecape', 'cloudwing', 'pearltrident', 'icecreamhammer', 'kingscepter'];

const shopPool = (zone: number): string[] => ITEMS.filter((it) => it.shop && it.tier === zone).map((it) => it.id);

/** Drop table of a monster: `species` is its index in the zone, or -1 for the dragon. */
export function dropTable(zone: number, species: number): DropEntry[] {
  if (species < 0) {
    return [
      { items: [DRAGON_TREASURE[zone]], base: 0.03, max: 0.45, gate: 1.3 },
      { items: shopPool(zone), base: 0.2, max: 0.4, gate: 1 },
    ];
  }
  return [
    { items: [SPECIES_RARE[zone][species]], base: 0.004, max: 0.1, gate: 1.6 },
    { items: shopPool(zone), base: 0.03, max: 0.12, gate: 1 },
  ];
}

/**
 * 0..1 measure of luck. Luck is judged against level (stats inflate), so it is the share of points
 * put into luck that counts: a quarter of points gives about 0.5, all-in luck about 0.8.
 */
export const luckFactor = (luk: number, level: number): number => luk / (luk + level * SP_PER_LEVEL * 0.25 + 10);

/** Chance of one entry at a luck factor. `mult` is the character's drop bonus. */
export const entryChance = (e: DropEntry, f: number, mult = 1): number =>
  Math.min(1, (e.base + (e.max - e.base) * f ** e.gate) * mult);

/**
 * At most one drop per win. Entries are tried rarest first, so as luck raises the rare chance it
 * takes a little share from the common one (the same effect real drop tables show).
 */
export function rollDrop(table: DropEntry[], f: number, mult: number, rng: Rng): string | null {
  for (const e of table) {
    if (!e.items.length) continue;
    if (rng() < entryChance(e, f, mult)) return e.items[Math.floor(rng() * e.items.length)];
  }
  return null;
}

/** Effective chance of each item at a luck factor (for the 图鉴), after earlier entries take their share. */
export function itemDropRates(table: DropEntry[], f: number, mult = 1): Map<string, number> {
  const out = new Map<string, number>();
  let miss = 1;
  for (const e of table) {
    const c = entryChance(e, f, mult);
    for (const id of e.items) out.set(id, (out.get(id) ?? 0) + (miss * c) / e.items.length);
    miss *= 1 - c;
  }
  return out;
}

export interface DropSource {
  zone: number;
  species: number;
  /** Monster name. */
  name: string;
}

/** Every monster that can drop an item. */
export function dropSources(id: string): DropSource[] {
  const out: DropSource[] = [];
  ZONES.forEach((z, zi) => {
    const monsters = [...z.species.map((sp, si) => ({ si, name: sp.name })), { si: -1, name: z.boss.name }];
    for (const m of monsters) {
      if (dropTable(zi, m.si).some((e) => e.items.includes(id))) out.push({ zone: zi, species: m.si, name: m.name });
    }
  });
  return out;
}

/** Sanity check used by tests: every drop-only item has a source. */
export const orphanDrops = (): string[] =>
  ITEMS.filter((it) => !it.shop && dropSources(it.id).length === 0).map((it) => it.id);
