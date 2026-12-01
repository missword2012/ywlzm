import { ZONES } from './data';
import { emptyMods, type Mods } from './items';
import { hardPearlCount, pearlCount, type CharacterId, type MetaSave, type UpgradeId } from './save';

// Progress that outlives a run: 星星糖 upgrades, characters, and hard mode.

export interface Upgrade {
  id: UpgradeId;
  name: string;
  /** Effect per level, shown to the player. */
  desc: (level: number) => string;
  max: number;
  baseCost: number;
  growth: number;
}

export const UPGRADES: Upgrade[] = [
  { id: 'battles', name: '更多战斗', desc: (l) => `初始战斗次数 +${2 * l}`, max: 5, baseCost: 20, growth: 1.8 },
  { id: 'power', name: '小小力量', desc: (l) => `全属性 +${6 * l}%`, max: 15, baseCost: 15, growth: 1.45 },
  { id: 'exp', name: '好学宝宝', desc: (l) => `经验 +${10 * l}%`, max: 10, baseCost: 15, growth: 1.5 },
  { id: 'gold', name: '零花钱', desc: (l) => `开局金币 +${80 * l}`, max: 5, baseCost: 8, growth: 1.6 },
  { id: 'dragon', name: '龙宝的礼物', desc: (l) => `打赢龙宝额外战斗 +${l}`, max: 3, baseCost: 40, growth: 2.2 },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u])) as Record<UpgradeId, Upgrade>;

/** Cost of buying the next level (from `level` to `level + 1`). */
export const upgradeCost = (u: Upgrade, level: number): number => Math.round(u.baseCost * u.growth ** level);

export function buyUpgrade(meta: MetaSave, id: UpgradeId): void {
  const u = UPGRADE_BY_ID[id];
  const lv = meta.upgrades[id];
  if (lv >= u.max) throw new Error('already max');
  const cost = upgradeCost(u, lv);
  if (meta.candy < cost) throw new Error('not enough candy');
  meta.candy -= cost;
  meta.upgrades[id] = lv + 1;
}

/** Bonuses every run starts with, from upgrades. */
export function upgradeEffects(meta: MetaSave) {
  const u = meta.upgrades;
  return {
    extraBattles: 2 * u.battles,
    powerPct: 0.06 * u.power,
    expPct: 0.1 * u.exp,
    startGold: 80 * u.gold,
    dragonBattles: u.dragon,
  };
}

export interface Character {
  id: CharacterId;
  name: string;
  blurb: string;
  /** Pearls (normal mode) needed to unlock. */
  unlockPearls: number;
  mods: Partial<Mods>;
  /** Multiplier on the chance that monsters drop gear. */
  dropMult: number;
}

export const CHARACTERS: Character[] = [
  { id: 'dango', name: '团子', blurb: '什么都会一点的小勇者', unlockPearls: 0, mods: {}, dropMult: 1 },
  {
    id: 'bunny',
    name: '兔兔',
    blurb: '蹦蹦跳跳，连击和暴击更多，但体力少一点',
    unlockPearls: 2,
    mods: { combo: 0.06, crit: 0.04, hpPct: -0.1 },
    dropMult: 1,
  },
  {
    id: 'bear',
    name: '熊熊',
    blurb: '又软又结实，体力和防御更高，攻击少一点',
    unlockPearls: 4,
    mods: { hpPct: 0.25, defPct: 0.15, atkPct: -0.1 },
    dropMult: 1,
  },
  {
    id: 'fox',
    name: '狐狐',
    blurb: '机灵鬼，金币、经验更多，更容易捡到装备',
    unlockPearls: 6,
    mods: { goldPct: 0.5, expPct: 0.1 },
    dropMult: 2,
  },
];
export const CHARACTER_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c])) as Record<CharacterId, Character>;

export const isCharacterUnlocked = (meta: MetaSave, id: CharacterId): boolean =>
  pearlCount(meta) >= CHARACTER_BY_ID[id].unlockPearls;

/** Character bonuses expressed as gear-style modifiers (added on top of equipment). */
export const characterMods = (id: CharacterId): Mods => ({ ...emptyMods(), ...CHARACTER_BY_ID[id].mods });

// ---------- hard mode ----------

/** Hard mode multiplies every monster and dragon level. */
export const HARD_LEVEL_MULT = 100;
/** Extra per-zone dragon toughness in hard mode (on top of BOSS_ZONE_SCALE). */
export const HARD_BOSS_SCALE = 1.2;
/** Each hard pearl adds this to all stats (normal pearls give PEARL_BLESSING). */
export const HARD_PEARL_BLESSING = 0.1;
export const HARD_CANDY_MULT = 2;

export const isHardUnlocked = (meta: MetaSave): boolean => pearlCount(meta) === ZONES.length;

/** Total stat multiplier from pearls of both modes. */
export const hardBlessing = (meta: MetaSave): number => HARD_PEARL_BLESSING * hardPearlCount(meta);

// ---------- 星星糖 reward ----------

export interface RunOutcome {
  level: number;
  bossesBeaten: number;
  newPearls: number;
  hard: boolean;
}

/** 星星糖 for a finished run: grows with log(level), plus dragons and new pearls. */
export function candyReward(o: RunOutcome): number {
  const lg = Math.log10(o.level + 1);
  const base = Math.floor(lg * lg) + 2 * o.bossesBeaten + 5 * o.newPearls;
  // No floor: a run quit at level 1 pays nothing, so quitting can't be farmed.
  return Math.round(base * (o.hard ? HARD_CANDY_MULT : 1));
}
