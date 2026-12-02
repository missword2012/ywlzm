import type { StatMult } from './data';
import { emptyMods, type Mods } from './items';

export type StatKey = 'hp' | 'atk' | 'def' | 'agi' | 'luk';
export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'agi', 'luk'];
export const STAT_LABEL: Record<StatKey, string> = {
  hp: '体力',
  atk: '攻击',
  def: '防御',
  agi: '敏捷',
  luk: '幸运',
};

export type Alloc = Record<StatKey, number>;
export const emptyAlloc = (): Alloc => ({ hp: 0, atk: 0, def: 0, agi: 0, luk: 0 });

export interface Fighter {
  maxHp: number;
  atk: number;
  def: number;
  agi: number;
  /** Flat additions to combo / crit chance (from gear). */
  comboBonus?: number;
  critBonus?: number;
  lifesteal?: number;
  revive?: number;
}

export const SP_PER_LEVEL = 3;
/** Each collected pearl blesses the hero with +15% to all combat stats. */
export const PEARL_BLESSING = 0.15;

/** How much one stat point is worth for each stat. */
export const PER_POINT: Record<StatKey, number> = { hp: 6, atk: 2, def: 2, agi: 1.5, luk: 1 };
const HERO_BASE = { hp: 50, atk: 10, def: 5, agi: 0 };

/** Flat gear stats are added to the base before pearls and percentages multiply. `bonus` is the extra fraction on all stats from pearls and upgrades (0.3 = +30%). */
export function heroStats(alloc: Alloc, bonus: number, mods: Mods = emptyMods()): Fighter {
  const m = 1 + bonus;
  return {
    maxHp: (HERO_BASE.hp + alloc.hp * PER_POINT.hp + mods.hp) * m * Math.max(0.1, 1 + mods.hpPct),
    atk: (HERO_BASE.atk + alloc.atk * PER_POINT.atk + mods.atk) * m * Math.max(0.1, 1 + mods.atkPct),
    def: (HERO_BASE.def + alloc.def * PER_POINT.def + mods.def) * m * Math.max(0.1, 1 + mods.defPct),
    agi: (HERO_BASE.agi + alloc.agi * PER_POINT.agi) * m,
    comboBonus: mods.combo,
    critBonus: mods.crit,
    lifesteal: mods.lifesteal,
    revive: mods.revive,
  };
}

export function monsterStats(level: number, mult: StatMult): Fighter {
  return {
    maxHp: (7 * level + 10) * mult.hp,
    atk: (1.6 * level + 3) * mult.atk,
    def: (1.2 * level + 1) * mult.def,
    agi: 0.4 * level * mult.agi,
  };
}

/** Cumulative exp needed to reach a level. Quadratic, so beating a stronger monster can jump many levels. */
export const expForLevel = (level: number): number => 10 * (level - 1) ** 2;
export const levelFromExp = (exp: number): number => 1 + Math.floor(Math.sqrt(exp / 10));
/**
 * Exp per win is k * monsterLevel². With k = 13, beating a monster of your own level multiplies
 * your level by about 1.5 (sqrt(1 + 13/10)). Lower than it used to be because map blocks let a
 * player pick monsters close to their own level. Tuned with `npm run sim`; mutable only so the
 * report can try other values.
 */
export const expTuning = { k: 13 };
export const expReward = (monsterLevel: number, bonus: number): number => expTuning.k * monsterLevel ** 2 * bonus;

export function goldReward(monsterLevel: number, bonus: number, luk: number, heroLevel: number): number {
  const luckMult = 1 + (2 * luk) / (luk + heroLevel * SP_PER_LEVEL * 0.5 + 10);
  return Math.ceil((2 + monsterLevel * 1.5) * bonus * luckMult);
}

export type Preset = 'balanced' | 'attack' | 'treasure';
export const PRESETS: Preset[] = ['balanced', 'attack', 'treasure'];
export const PRESET_LABEL: Record<Preset, string> = { balanced: '稳健 2:1:1', attack: '进攻 1:2:1', treasure: '寻宝 2:2:1+幸运2' };
const PRESET_WEIGHTS: Record<Preset, Partial<Alloc>> = {
  balanced: { hp: 2, atk: 1, def: 1 },
  attack: { hp: 1, atk: 2, def: 1 },
  /** A third of the points into luck for better drops. */
  treasure: { hp: 2, atk: 2, def: 1, luk: 2 },
};

/** Splits `points` by the preset's weights (hp:atk:def). Leftovers from rounding go to the first weighted stat. */
export function splitByPreset(points: number, preset: Preset): Alloc {
  const w = PRESET_WEIGHTS[preset];
  const total = STAT_KEYS.reduce((s, k) => s + (w[k] ?? 0), 0);
  const out = emptyAlloc();
  let used = 0;
  for (const k of STAT_KEYS) {
    const share = Math.floor((points * (w[k] ?? 0)) / total);
    out[k] = share;
    used += share;
  }
  const first = STAT_KEYS.find((k) => (w[k] ?? 0) > 0)!;
  out[first] += points - used;
  return out;
}
