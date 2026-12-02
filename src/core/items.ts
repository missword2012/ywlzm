import { ZONES } from './data';
import { fmt } from './format';

// Equipment that is kept forever (继承): gear bought or dropped in a run stays in the 仓库 for every
// later run, while gold still resets. Weapons and armor give a flat bonus sized to their zone (big
// early in a run) plus a percentage (still useful as levels inflate). Getting a copy of an item you
// already own, or paying gold at the shop, raises its +N level, which scales its numbers.

export type Slot = 'weapon' | 'armor' | 'charm';
export const SLOT_LABEL: Record<Slot, string> = { weapon: '武器', armor: '护甲', charm: '饰品' };
/** Charm slots every save starts with, and the most that can be unlocked. */
export const BASE_CHARM_SLOTS = 2;
export const MAX_CHARM_SLOTS = 4;
export const MAX_PLUS = 10;
/** Gold can raise an item to this +N; beyond it only duplicate drops (继承) help. */
export const GOLD_PLUS_CAP = 5;

export interface Mods {
  /** Flat stats, added before every multiplier. */
  hp: number;
  atk: number;
  def: number;
  hpPct: number;
  atkPct: number;
  defPct: number;
  /** Added straight to combo / crit chance. */
  combo: number;
  crit: number;
  /** Fraction of damage dealt healed back. */
  lifesteal: number;
  /** HP fraction restored once per battle when knocked out (0 = none). */
  revive: number;
  expPct: number;
  goldPct: number;
  /** Negative = fewer random encounters. */
  encounterPct: number;
}

export const emptyMods = (): Mods => ({
  hp: 0, atk: 0, def: 0, hpPct: 0, atkPct: 0, defPct: 0, combo: 0, crit: 0, lifesteal: 0, revive: 0, expPct: 0, goldPct: 0, encounterPct: 0,
});

/**
 * How much each +1 adds, as a fraction of the item's base value. Raw stats grow fast; chance-like
 * effects grow slowly so they stay under the battle caps even at +10.
 */
export const PLUS_GROWTH: Record<keyof Mods, number> = {
  hp: 0.1, atk: 0.1, def: 0.1, hpPct: 0.2, atkPct: 0.2, defPct: 0.2,
  expPct: 0.1, goldPct: 0.1, combo: 0.05, crit: 0.05, lifesteal: 0.05, revive: 0.05, encounterPct: 0.03,
};

export type IconId = 'spoon' | 'sling' | 'staff' | 'hammer' | 'sword' | 'wand' | 'cloak' | 'armor' | 'charm' | 'hat' | 'bell' | 'clover' | 'fruit' | 'feather' | 'cat' | 'heart' | 'jar' | 'glasses' | 'clip' | 'boomerang' | 'shield' | 'scarf' | 'dress';

export interface Item {
  id: string;
  name: string;
  slot: Slot;
  /** Zone index whose dragon must be beaten (this run) before the shop sells it; tier 0 is always on sale. */
  tier: number;
  priceMult: number;
  icon: IconId;
  color: string;
  /** Values at +0. */
  mods: Partial<Mods>;
  /** False for drop-only gear: never sold, only found on the monster in `drops.ts`. */
  shop: boolean;
}

/** Flat bonus per tier: about half of what a monster at the bottom of that zone brings. */
export const WEAPON_ATK = [4, 18, 120, 900, 7000, 50000];
export const ARMOR_DEF = [3, 11, 75, 550, 4200, 30000];
export const ARMOR_HP = [10, 45, 300, 2200, 17000, 120000];

/** `flat` scales the tier's flat bonus (1 = standard, 0 = none). */
const w = (id: string, name: string, tier: number, icon: IconId, color: string, mods: Partial<Mods>, priceMult = 1.4, flat = 1): Item =>
  ({ id, name, slot: 'weapon', tier, icon, color, mods: { atk: Math.round(WEAPON_ATK[tier] * flat), ...mods }, priceMult, shop: true });
const a = (id: string, name: string, tier: number, icon: IconId, color: string, mods: Partial<Mods>, priceMult = 1.3, flat = 1): Item =>
  ({ id, name, slot: 'armor', tier, icon, color, mods: { hp: Math.round(ARMOR_HP[tier] * flat), def: Math.round(ARMOR_DEF[tier] * flat), ...mods }, priceMult, shop: true });
const c = (id: string, name: string, tier: number, icon: IconId, color: string, mods: Partial<Mods>, priceMult = 1): Item =>
  ({ id, name, slot: 'charm', tier, icon, color, mods, priceMult, shop: true });
/** Drop-only: same item, never in the shop. */
const drop = (it: Item): Item => ({ ...it, shop: false });

export const ITEMS: Item[] = [
  // weapons
  w('spoon', '木头勺子', 0, 'spoon', '#d8a06a', { atkPct: 0.1 }),
  w('sling', '小石子弹弓', 0, 'sling', '#b98a6a', { atkPct: 0.05, crit: 0.05 }, 1.1),
  w('lolly', '棒棒糖法杖', 1, 'staff', '#ff7aa8', { atkPct: 0.2 }),
  w('cookie', '小饼干飞镖', 1, 'boomerang', '#e0a45c', { atkPct: 0.1, crit: 0.08 }),
  w('mallow', '棉花糖锤', 2, 'hammer', '#f3b6e0', { atkPct: 0.3 }),
  w('starrang', '海星回旋镖', 3, 'boomerang', '#ff9f5c', { atkPct: 0.4 }),
  w('coral', '珊瑚短剑', 3, 'sword', '#ff7f7f', { atkPct: 0.25, crit: 0.12 }),
  w('icesword', '冰糖长剑', 4, 'sword', '#8fd3ff', { atkPct: 0.5 }),
  w('rainbow', '彩虹魔杖', 5, 'wand', '#b56cff', { atkPct: 0.6 }),
  w('meteor', '流星剑', 5, 'sword', '#ffd36e', { atkPct: 0.45, crit: 0.15, combo: 0.08 }, 1.8),
  // armor
  a('apron', '小围裙', 0, 'cloak', '#ffd1e3', { hpPct: 0.1, defPct: 0.1 }),
  a('shroomcape', '蘑菇斗篷', 1, 'cloak', '#ff8a8a', { hpPct: 0.2, defPct: 0.2 }),
  a('cloud', '云朵披风', 2, 'cloak', '#e8f4ff', { hpPct: 0.3, defPct: 0.3 }),
  a('bubble', '泡泡护盾', 2, 'shield', '#9fdcff', { defPct: 0.6 }),
  a('shell', '贝壳铠甲', 3, 'armor', '#ffd9b8', { hpPct: 0.4, defPct: 0.4 }),
  a('fluffy', '毛绒雪衣', 4, 'armor', '#ffffff', { hpPct: 0.5, defPct: 0.5 }),
  a('scarf', '暖暖围巾', 4, 'scarf', '#ff6b6b', { hpPct: 0.9 }),
  a('dragondress', '龙鳞礼服', 5, 'dress', '#ff9fd0', { hpPct: 0.6, defPct: 0.6 }),
  // charms
  c('clover', '幸运四叶草', 0, 'clover', '#5fd068', { goldPct: 0.5 }),
  c('bell', '静音铃铛', 0, 'bell', '#ffd36e', { encounterPct: -0.4 }),
  c('strawberry', '吸吸草莓', 1, 'fruit', '#ff4f73', { lifesteal: 0.04 }, 1.5),
  c('cap', '学习帽', 1, 'hat', '#7a8cff', { expPct: 0.15 }, 1.3),
  c('clip', '连击发卡', 2, 'clip', '#ff8fb8', { combo: 0.1 }),
  c('feather', '复活羽毛', 2, 'feather', '#ffffff', { revive: 0.25 }, 1.5),
  c('peach', '吸吸蜜桃', 3, 'fruit', '#ffab91', { lifesteal: 0.08 }, 1.5),
  c('cat', '招财猫', 3, 'cat', '#fff3dc', { goldPct: 1 }),
  c('mortar', '博士帽', 4, 'hat', '#5a3344', { expPct: 0.3 }, 1.3),
  c('glasses', '暴击眼镜', 4, 'glasses', '#8fd3ff', { crit: 0.12, combo: 0.06 }),
  c('dragonheart', '龙之心', 5, 'heart', '#ff5d8f', { lifesteal: 0.12, hpPct: 0.2 }, 1.6),
  c('candyjar', '星星糖罐', 5, 'jar', '#ffd36e', { expPct: 0.5, goldPct: 1.5 }, 1.4),

  // Drop-only gear (see drops.ts): one rare item per monster species, one treasure per dragon.
  // A little stronger than the shop gear of the same zone, so hunting with luck pays off.
  drop(a('jellyshield', '果冻小盾', 0, 'shield', '#7fe3c4', { hpPct: 0.1, defPct: 0.2 }, 1.3, 1.5)),
  drop(c('bunnyband', '兔耳发箍', 0, 'clip', '#fff0f5', { combo: 0.06, crit: 0.04 })),
  drop(w('berrysword', '草莓剑', 0, 'sword', '#ff4f73', { atkPct: 0.2, lifesteal: 0.02 }, 1.4, 1.5)),
  drop(c('shroomhat', '蘑菇帽', 1, 'hat', '#ff6b6b', { hpPct: 0.2, defPct: 0.1 })),
  drop(w('grapestaff', '葡萄法杖', 1, 'staff', '#b98cff', { atkPct: 0.3 }, 1.4, 1.3)),
  drop(a('sporecape', '孢子斗篷', 1, 'cloak', '#ffb27a', { hpPct: 0.3, defPct: 0.3 }, 1.3, 1.5)),
  drop(c('cottonbell', '棉花糖铃', 2, 'bell', '#e8d6ff', { expPct: 0.25 })),
  drop(w('bubblewand', '泡泡棒', 2, 'wand', '#8ccfff', { atkPct: 0.35, combo: 0.05 }, 1.4, 1.3)),
  drop(c('cloudwing', '云朵翅膀', 2, 'feather', '#c9b2ff', { revive: 0.4 })),
  drop(c('starcharm', '海星护符', 3, 'charm', '#ffa35c', { crit: 0.1, atkPct: 0.1 })),
  drop(a('sodaarmor', '汽水铠甲', 3, 'armor', '#5fe0e6', { hpPct: 0.45, defPct: 0.45 }, 1.3, 1.5)),
  drop(w('pearltrident', '珍珠三叉戟', 3, 'staff', '#7fdcc0', { atkPct: 0.5, crit: 0.08 }, 1.4, 1.6)),
  drop(a('snowscarf', '雪兔围巾', 4, 'scarf', '#eaf4ff', { hpPct: 1.0 }, 1.3, 1.4)),
  drop(c('iceglasses', '冰晶眼镜', 4, 'glasses', '#a8e4ff', { crit: 0.1, combo: 0.1 })),
  drop(w('icecreamhammer', '雪糕锤', 4, 'hammer', '#9fd0ff', { atkPct: 0.7 }, 1.4, 1.7)),
  drop(c('puddingjar', '布丁罐', 5, 'jar', '#ff8a5c', { expPct: 0.5, goldPct: 1 })),
  drop(c('flameheart', '火焰之心', 5, 'heart', '#ff4f4f', { lifesteal: 0.1, atkPct: 0.2 })),
  drop(w('kingscepter', '龙王权杖', 5, 'wand', '#a85cff', { atkPct: 0.9, crit: 0.12, combo: 0.08 }, 1.4, 2)),
];

export const ITEM_BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** Gold a typical fight pays in a zone (before luck and gear). */
const typicalGold = (tier: number): number => {
  const z = ZONES[tier];
  return 1.5 * Math.sqrt(z.lo * z.hi) * z.goldBonus;
};
const round10 = (x: number): number => Math.max(10, Math.round(x / 10) * 10);

/** About 25 typical fights' worth of gold in the item's zone: gear is kept forever, so it costs more than a one-run buy. */
export function itemPrice(item: Item): number {
  return round10(typicalGold(item.tier) * 25 * item.priceMult);
}

/** Gold to go from +plus to +(plus+1) at the shop. */
export const enhanceCost = (item: Item, plus: number): number => round10(itemPrice(item) * 0.5 * 1.45 ** plus);

/** Gold given instead when a drop lands on an item already at +MAX_PLUS. */
export const salvageGold = (item: Item): number => Math.floor(itemPrice(item) / 4);

/** Gold to unlock charm slot number `slots + 1` (permanent). */
export function charmSlotCost(slots: number): number {
  const tier = slots <= 2 ? 2 : 4;
  return round10(typicalGold(tier) * 40);
}

/** Knobs for `npm run sim` (FLAT=, PLUS=); the game always uses 1. */
export const gearTuning = { flat: 1, plus: 1, pct: 1 };

const FLAT_KEYS = new Set<keyof Mods>(['hp', 'atk', 'def']);
const PCT_KEYS = new Set<keyof Mods>(['hpPct', 'atkPct', 'defPct']);

/** An item's mods at a +N level. */
export function itemMods(item: Item, plus = 0): Partial<Mods> {
  const out: Partial<Mods> = {};
  for (const [k, v] of Object.entries(item.mods) as [keyof Mods, number][]) {
    const tune = FLAT_KEYS.has(k) ? gearTuning.flat : PCT_KEYS.has(k) ? gearTuning.pct : 1;
    const x = v * tune * (1 + PLUS_GROWTH[k] * gearTuning.plus * plus);
    out[k] = FLAT_KEYS.has(k) ? Math.round(x) : x;
  }
  return out;
}

const PCT = (x: number) => `${Math.round(x * 100)}%`;

/** Human-readable effect list, e.g. "攻击 +70%". */
export function describeMods(m: Partial<Mods>): string[] {
  const out: string[] = [];
  if (m.atk) out.push(`攻击 +${fmt(m.atk)}`);
  if (m.atkPct) out.push(`攻击 +${PCT(m.atkPct)}`);
  if (m.hp) out.push(`体力 +${fmt(m.hp)}`);
  if (m.hpPct) out.push(`体力 +${PCT(m.hpPct)}`);
  if (m.def) out.push(`防御 +${fmt(m.def)}`);
  if (m.defPct) out.push(`防御 +${PCT(m.defPct)}`);
  if (m.crit) out.push(`暴击率 +${PCT(m.crit)}`);
  if (m.combo) out.push(`连击率 +${PCT(m.combo)}`);
  if (m.lifesteal) out.push(`吸血 ${PCT(m.lifesteal)}`);
  if (m.revive) out.push(`倒下时复活一次（${PCT(m.revive)} 体力）`);
  if (m.expPct) out.push(`经验 +${PCT(m.expPct)}`);
  if (m.goldPct) out.push(`金币 +${PCT(m.goldPct)}`);
  if (m.encounterPct) out.push(`遇敌率 ${m.encounterPct > 0 ? '+' : ''}${PCT(m.encounterPct)}`);
  return out;
}

/** Sums modifier sources (items, character). Lifesteal and revive don't stack: the best one counts. */
export function sumMods(items: { mods: Partial<Mods> }[]): Mods {
  const out = emptyMods();
  for (const it of items) {
    for (const [k, v] of Object.entries(it.mods) as [keyof Mods, number][]) {
      if (k === 'lifesteal' || k === 'revive') out[k] = Math.max(out[k], v);
      else out[k] += v;
    }
  }
  return out;
}
