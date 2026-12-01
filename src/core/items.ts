import { ZONES } from './data';

// Equipment. Bonuses are percentages so gear stays relevant as levels inflate.
// Gear is bought (or dropped) per run and lost when the run ends, like gold.

export type Slot = 'weapon' | 'armor' | 'charm';
export const SLOT_LABEL: Record<Slot, string> = { weapon: '武器', armor: '护甲', charm: '饰品' };
export const CHARM_SLOTS = 2;

export interface Mods {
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
  hpPct: 0, atkPct: 0, defPct: 0, combo: 0, crit: 0, lifesteal: 0, revive: 0, expPct: 0, goldPct: 0, encounterPct: 0,
});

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
  mods: Partial<Mods>;
}

const w = (id: string, name: string, tier: number, icon: IconId, color: string, mods: Partial<Mods>, priceMult = 1.4): Item =>
  ({ id, name, slot: 'weapon', tier, icon, color, mods, priceMult });
const a = (id: string, name: string, tier: number, icon: IconId, color: string, mods: Partial<Mods>, priceMult = 1.3): Item =>
  ({ id, name, slot: 'armor', tier, icon, color, mods, priceMult });
const c = (id: string, name: string, tier: number, icon: IconId, color: string, mods: Partial<Mods>, priceMult = 1): Item =>
  ({ id, name, slot: 'charm', tier, icon, color, mods, priceMult });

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
];

export const ITEM_BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** About twelve typical fights' worth of gold in the item's zone. */
export function itemPrice(item: Item): number {
  const z = ZONES[item.tier];
  const typical = 1.5 * Math.sqrt(z.lo * z.hi) * z.goldBonus;
  return Math.max(10, Math.round((typical * 12 * item.priceMult) / 10) * 10);
}

export const sellPrice = (item: Item): number => Math.floor(itemPrice(item) / 2);

const PCT = (x: number) => `${Math.round(x * 100)}%`;

/** Human-readable effect list, e.g. "攻击 +70%". */
export function describeMods(m: Partial<Mods>): string[] {
  const out: string[] = [];
  if (m.atkPct) out.push(`攻击 +${PCT(m.atkPct)}`);
  if (m.hpPct) out.push(`体力 +${PCT(m.hpPct)}`);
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
