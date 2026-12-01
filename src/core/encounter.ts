import { BOSS_MULT, ZONES } from './data';
import type { Rng } from './rng';
import { monsterStats, type Fighter } from './stats';

export interface Encounter {
  name: string;
  level: number;
  zone: number;
  isBoss: boolean;
  /** Texture key in the game; core code only passes it through. */
  tex: string;
  stats: Fighter;
}

export const monsterTex = (zone: number, species: number): string => `mon_${zone}_${species}`;
export const bossTex = (zone: number): string => `boss_${zone}`;

/** In the first zone monsters never outlevel the hero by more than this, so the opening isn't a coin flip. */
export const STARTER_MARGIN = 2;

/** Monster level is log-distributed over the zone range and skewed toward the low end. */
export function rollMonsterLevel(zone: number, rng: Rng, heroLevel = Infinity): number {
  const { lo, hi } = ZONES[zone];
  const level = Math.max(1, Math.round(lo * (hi / lo) ** (rng() ** 1.4)));
  return zone === 0 ? Math.min(level, Math.max(lo, heroLevel + STARTER_MARGIN)) : level;
}

export function makeEncounter(zone: number, rng: Rng, heroLevel = Infinity): Encounter {
  const z = ZONES[zone];
  const si = Math.floor(rng() * z.species.length);
  const sp = z.species[si];
  const level = rollMonsterLevel(zone, rng, heroLevel);
  return { name: sp.name, level, zone, isBoss: false, tex: monsterTex(zone, si), stats: monsterStats(level, sp.mult) };
}

/** Each later dragon is this much tougher than its level suggests; pearls from earlier runs make up the gap. */
export const BOSS_ZONE_SCALE = 0.4;

export function makeBossEncounter(zone: number): Encounter {
  const b = ZONES[zone].boss;
  const k = 1 + BOSS_ZONE_SCALE * zone;
  const mult = { hp: BOSS_MULT.hp * k, atk: BOSS_MULT.atk * k, def: BOSS_MULT.def * k, agi: BOSS_MULT.agi };
  return { name: b.name, level: b.level, zone, isBoss: true, tex: bossTex(zone), stats: monsterStats(b.level, mult) };
}
