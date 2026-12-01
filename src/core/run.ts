import { simulateBattle, type BattleResult } from './battle';
import { ZONES } from './data';
import type { Encounter } from './encounter';
import { CHARM_SLOTS, ITEM_BY_ID, ITEMS, itemPrice, sellPrice, sumMods, type Item, type Mods } from './items';
import type { Rng } from './rng';
import { pearlCount, type MetaSave } from './save';
import {
  emptyAlloc,
  expReward,
  goldReward,
  heroStats,
  levelFromExp,
  SP_PER_LEVEL,
  splitByPreset,
  STAT_KEYS,
  type Alloc,
  type Fighter,
  type Preset,
} from './stats';

export const START_BATTLES = 30;
export const WIN_COST = 1;
export const LOSS_COST = 3;
/** Beating a boss refunds its own cost and grants this many extra battles. */
export const BOSS_BONUS = 2;
const BASE_DROP = 0.04;
const BOSS_DROP = 0.3;

export interface BattleSummary {
  win: boolean;
  levelBefore: number;
  levelAfter: number;
  exp: number;
  gold: number;
  spGained: number;
  battlesDelta: number;
  /** Zone index of a pearl collected for the first time in this battle. */
  newPearl: number | null;
  bossCleared: number | null;
  /** Item id the monster dropped. */
  drop: string | null;
}

export interface Equipped {
  weapon: string | null;
  armor: string | null;
  charms: (string | null)[];
}

/** Chance that a beaten (non-boss) monster drops gear. Luck raises it. */
export const dropChance = (luk: number, level: number): number =>
  BASE_DROP + (0.2 * luk) / (luk + level * SP_PER_LEVEL * 0.5 + 10);

/** One adventure. Gold, gear, levels and stat points reset each run; pearls (in MetaSave) persist. */
export class Run {
  level = 1;
  exp = 0;
  sp = 0;
  alloc: Alloc = emptyAlloc();
  battles = START_BATTLES;
  gold = 0;
  bossesBeaten = new Set<number>();
  newPearls: number[] = [];
  /** Owned item ids (each item at most once). */
  bag = new Set<string>();
  equipped: Equipped = { weapon: null, armor: null, charms: Array(CHARM_SLOTS).fill(null) };

  constructor(public readonly meta: MetaSave) {}

  get over(): boolean {
    return this.battles <= 0;
  }

  equippedItems(): Item[] {
    const ids = [this.equipped.weapon, this.equipped.armor, ...this.equipped.charms];
    return ids.filter((id): id is string => id !== null).map((id) => ITEM_BY_ID[id]);
  }

  mods(): Mods {
    return sumMods(this.equippedItems());
  }

  heroStats(): Fighter {
    return heroStats(this.alloc, pearlCount(this.meta), this.mods());
  }

  /** Highest zone the hero may walk into: zone n opens after beating boss n-1 this run. */
  get unlockedZone(): number {
    let z = 0;
    while (z < ZONES.length - 1 && this.bossesBeaten.has(z)) z++;
    return z;
  }

  // ---------- stat points ----------

  allocate(delta: Alloc): void {
    const total = STAT_KEYS.reduce((s, k) => s + delta[k], 0);
    if (total > this.sp || STAT_KEYS.some((k) => delta[k] < 0)) throw new Error('invalid allocation');
    for (const k of STAT_KEYS) this.alloc[k] += delta[k];
    this.sp -= total;
  }

  allocatePreset(preset: Preset): void {
    if (this.sp > 0) this.allocate(splitByPreset(this.sp, preset));
  }

  // ---------- gear ----------

  /** Items the shop sells right now: tier 0 plus tiers of dragons beaten this run. */
  shopItems(): Item[] {
    return ITEMS.filter((it) => it.tier === 0 || this.bossesBeaten.has(it.tier - 1));
  }

  isEquipped(id: string): boolean {
    const e = this.equipped;
    return e.weapon === id || e.armor === id || e.charms.includes(id);
  }

  canBuy(id: string): boolean {
    const it = ITEM_BY_ID[id];
    return !this.bag.has(id) && this.gold >= itemPrice(it) && this.shopItems().includes(it);
  }

  /** Buys and auto-equips into an empty slot. */
  buy(id: string): void {
    if (!this.canBuy(id)) throw new Error(`cannot buy ${id}`);
    this.gold -= itemPrice(ITEM_BY_ID[id]);
    this.gain(id);
  }

  sell(id: string): void {
    if (!this.bag.has(id)) throw new Error(`not owned: ${id}`);
    this.unequip(id);
    this.bag.delete(id);
    this.gold += sellPrice(ITEM_BY_ID[id]);
  }

  /** Equips an owned item. A charm goes into the first free charm slot, or replaces the first one. */
  equip(id: string): void {
    if (!this.bag.has(id)) throw new Error(`not owned: ${id}`);
    if (this.isEquipped(id)) return;
    const it = ITEM_BY_ID[id];
    if (it.slot === 'weapon') this.equipped.weapon = id;
    else if (it.slot === 'armor') this.equipped.armor = id;
    else {
      const free = this.equipped.charms.indexOf(null);
      this.equipped.charms[free >= 0 ? free : 0] = id;
    }
  }

  unequip(id: string): void {
    const e = this.equipped;
    if (e.weapon === id) e.weapon = null;
    if (e.armor === id) e.armor = null;
    e.charms = e.charms.map((c) => (c === id ? null : c));
  }

  private gain(id: string): void {
    this.bag.add(id);
    const it = ITEM_BY_ID[id];
    const slotFree =
      it.slot === 'weapon' ? !this.equipped.weapon : it.slot === 'armor' ? !this.equipped.armor : this.equipped.charms.includes(null);
    if (slotFree) this.equip(id);
  }

  private rollDrop(enc: Encounter, rng: Rng): string | null {
    const pool = ITEMS.filter((it) => it.tier === enc.zone && !this.bag.has(it.id));
    if (!pool.length) return null;
    if (rng() >= (enc.isBoss ? BOSS_DROP : dropChance(this.alloc.luk, this.level))) return null;
    return pool[Math.floor(rng() * pool.length)].id;
  }

  // ---------- battle ----------

  fight(enc: Encounter, rng: Rng): { result: BattleResult; summary: BattleSummary } {
    const result = simulateBattle(this.heroStats(), enc.stats, rng);
    const summary: BattleSummary = {
      win: result.win,
      levelBefore: this.level,
      levelAfter: this.level,
      exp: 0,
      gold: 0,
      spGained: 0,
      battlesDelta: 0,
      newPearl: null,
      bossCleared: null,
      drop: null,
    };
    const zone = ZONES[enc.zone];
    const mods = this.mods();

    if (result.win) {
      const exp = expReward(enc.level, zone.expBonus) * (enc.isBoss ? 1.5 : 1) * (1 + mods.expPct);
      const gold = Math.ceil(
        goldReward(enc.level, zone.goldBonus, this.alloc.luk, this.level) * (enc.isBoss ? 5 : 1) * (1 + mods.goldPct),
      );
      this.exp += exp;
      this.gold += gold;
      const newLevel = Math.max(this.level, levelFromExp(this.exp));
      summary.spGained = (newLevel - this.level) * SP_PER_LEVEL;
      this.sp += summary.spGained;
      this.level = newLevel;
      summary.levelAfter = newLevel;
      summary.exp = exp;
      summary.gold = gold;
      summary.battlesDelta = -WIN_COST;

      summary.drop = this.rollDrop(enc, rng);
      if (summary.drop) this.gain(summary.drop);

      if (enc.isBoss) {
        this.bossesBeaten.add(enc.zone);
        summary.bossCleared = enc.zone;
        summary.battlesDelta += WIN_COST + BOSS_BONUS;
        if (!this.meta.pearls[enc.zone]) {
          this.meta.pearls[enc.zone] = true;
          this.newPearls.push(enc.zone);
          summary.newPearl = enc.zone;
        }
      }
    } else {
      summary.battlesDelta = -LOSS_COST;
    }

    this.battles = Math.max(0, this.battles + summary.battlesDelta);
    return { result, summary };
  }

  /** Records the run in the meta save. Call once when the run ends. */
  finish(): void {
    this.meta.runs += 1;
    this.meta.bestLevel = Math.max(this.meta.bestLevel, this.level);
  }
}
