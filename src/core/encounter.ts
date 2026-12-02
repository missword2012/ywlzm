import { BOSS_MULT, ZONES } from './data';
import { HARD_BOSS_SCALE, HARD_LEVEL_MULT } from './meta';
import type { Rng } from './rng';
import { monsterStats, type Fighter } from './stats';

export interface Encounter {
  name: string;
  level: number;
  zone: number;
  isBoss: boolean;
  /** Index into the zone's species; -1 for the dragon. Picks the drop table. */
  species: number;
  /** Texture key in the game; core code only passes it through. */
  tex: string;
  stats: Fighter;
}

export const monsterTex = (zone: number, species: number): string => `mon_${zone}_${species}`;
export const bossTex = (zone: number): string => `boss_${zone}`;

/** In the first zone's entrance block monsters never outlevel the hero by more than this, so the opening isn't a coin flip. */
export const STARTER_MARGIN = 1;
/** Each later dragon is this much tougher than its level suggests; pearls and kept gear from earlier runs make up the gap. */
export const BOSS_ZONE_SCALE = 0.7;
/** Overridable for balance experiments (BOSS= / HBOSS= in `npm run sim`). */
export const bossTuning = { zoneScale: BOSS_ZONE_SCALE, hardScale: HARD_BOSS_SCALE };

/** Monster level range of a zone. Hard mode multiplies it, except the very start stays at level 1. */
export function zoneRange(zone: number, hard = false): { lo: number; hi: number } {
  const { lo, hi } = ZONES[zone];
  if (!hard) return { lo, hi };
  return { lo: zone === 0 ? 1 : lo * HARD_LEVEL_MULT, hi: hi * HARD_LEVEL_MULT };
}

/** Levelled blocks per zone; kept in sync with world.ts SUBS (not imported to keep core free of map code). */
export const ZONE_SUBS = 4;

/**
 * Level range of one block of a zone: the zone's range split into ZONE_SUBS equal steps on a log
 * scale, so block 0 is the gentle entrance and block 3 the toughest corner. sub < 0 = whole zone.
 */
export function subRange(zone: number, sub: number, hard = false): { lo: number; hi: number } {
  const r = zoneRange(zone, hard);
  if (sub < 0) return r;
  const at = (k: number) => Math.round(r.lo * (r.hi / r.lo) ** (k / ZONE_SUBS));
  return { lo: at(sub), hi: Math.max(at(sub), at(sub + 1)) };
}

export const bossLevel = (zone: number, hard = false): number => ZONES[zone].boss.level * (hard ? HARD_LEVEL_MULT : 1);

/**
 * Monsters never spawn below this fraction of the hero's level (within the zone's range),
 * so outgrown small fry stop eating battles. Overridable for balance experiments.
 */
export const spawnTuning = { floorRatio: 0.1 };

/** Monster level is log-distributed over the zone range (raised to the floor) and skewed toward the low end. */
export function rollMonsterLevel(zone: number, rng: Rng, heroLevel = Infinity, hard = false, sub = -1): number {
  const range = subRange(zone, sub, hard);
  const hi = range.hi;
  const floor = Number.isFinite(heroLevel) ? heroLevel * spawnTuning.floorRatio : 0;
  const lo = Math.min(hi, Math.max(range.lo, floor));
  const level = Math.max(1, Math.round(lo * (hi / lo) ** (rng() ** 1.4)));
  // the meadow's entrance (and the zone as a whole) stays gentle for brand-new heroes
  return zone === 0 && sub <= 0 ? Math.min(level, Math.max(lo, heroLevel + STARTER_MARGIN)) : level;
}

export function makeEncounter(zone: number, rng: Rng, heroLevel = Infinity, hard = false, sub = -1): Encounter {
  const z = ZONES[zone];
  const si = Math.floor(rng() * z.species.length);
  const sp = z.species[si];
  const level = rollMonsterLevel(zone, rng, heroLevel, hard, sub);
  return { name: sp.name, level, zone, isBoss: false, species: si, tex: monsterTex(zone, si), stats: monsterStats(level, sp.mult) };
}

export function makeBossEncounter(zone: number, hard = false): Encounter {
  const b = ZONES[zone].boss;
  const k = 1 + (bossTuning.zoneScale + (hard ? bossTuning.hardScale : 0)) * zone;
  const mult = { hp: BOSS_MULT.hp * k, atk: BOSS_MULT.atk * k, def: BOSS_MULT.def * k, agi: BOSS_MULT.agi };
  const level = bossLevel(zone, hard);
  return { name: b.name, level, zone, isBoss: true, species: -1, tex: bossTex(zone), stats: monsterStats(level, mult) };
}
