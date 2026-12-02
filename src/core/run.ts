import { simulateBattle, type BattleResult } from './battle';
import { ZONES } from './data';
import { dropTable, luckFactor, rollDrop } from './drops';
import { makeBossEncounter, makeEncounter, ZONE_SUBS, type Encounter } from './encounter';
import {
  charmSlotCost,
  enhanceCost,
  ITEM_BY_ID,
  itemMods,
  itemPrice,
  ITEMS,
  MAX_CHARM_SLOTS,
  GOLD_PLUS_CAP,
  MAX_PLUS,
  salvageGold,
  sumMods,
  type Item,
  type Mods,
} from './items';
import type { Rng } from './rng';
import { candyReward, CHARACTER_BY_ID, HARD_LEVEL_MULT, characterMods, hardBlessing, isCharacterUnlocked, isHardUnlocked, upgradeEffects } from './meta';
import { pearlCount, type CharacterId, type Equipped, type MetaSave } from './save';
import {
  emptyAlloc,
  PEARL_BLESSING,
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
/** See Run.encounterOrScare. */
export const SCARE_RATIO = 0.2;
/** Hard-mode drops raise a kept item by this many + levels (normal: 1). */
export const HARD_DROP_PLUS = 2;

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
  /** The dropped item's +N after the drop (0 = new item); null when it was already maxed and became gold. */
  dropPlus: number | null;
}

export type { Equipped };

/**
 * One adventure. Gold, levels and stat points reset each run; pearls and gear (in MetaSave) persist.
 */
export class Run {
  level = 1;
  exp = 0;
  sp = 0;
  alloc: Alloc = emptyAlloc();
  battles: number;
  gold: number;
  readonly hard: boolean;
  readonly character: CharacterId;
  /** 星星糖 earned, set by finish(). */
  candyEarned = 0;
  bossesBeaten = new Set<number>();
  newPearls: number[] = [];

  /** Starts a run with the character and mode chosen in the meta save (falling back if not unlocked). */
  constructor(public readonly meta: MetaSave) {
    this.hard = meta.hard && isHardUnlocked(meta);
    this.character = isCharacterUnlocked(meta, meta.character) ? meta.character : 'dango';
    const up = upgradeEffects(meta);
    this.battles = START_BATTLES + up.extraBattles;
    this.gold = up.startGold;
  }

  get over(): boolean {
    return this.battles <= 0;
  }

  /** Worn gear, stored in the save so it carries over. */
  get equipped(): Equipped {
    return this.meta.loadout;
  }

  /** Owned gear (kept across runs). */
  get bag(): Set<string> {
    return new Set(Object.keys(this.meta.gear));
  }

  owns(id: string): boolean {
    return id in this.meta.gear;
  }

  /** +N level of an owned item (0 if not owned). */
  plus(id: string): number {
    return this.meta.gear[id] ?? 0;
  }

  equippedItems(): Item[] {
    const ids = [this.equipped.weapon, this.equipped.armor, ...this.equipped.charms];
    return ids.filter((id): id is string => id !== null).map((id) => ITEM_BY_ID[id]);
  }

  /** Equipment (at its +N) plus character bonuses. */
  mods(): Mods {
    const gear = this.equippedItems().map((it) => ({ mods: itemMods(it, this.plus(it.id)) }));
    return sumMods([...gear, { mods: characterMods(this.character) }]);
  }

  /** Extra fraction on all stats from pearls (both modes) and the power upgrade. */
  statBonus(): number {
    return PEARL_BLESSING * pearlCount(this.meta) + hardBlessing(this.meta) + upgradeEffects(this.meta).powerPct;
  }

  heroStats(alloc: Alloc = this.alloc): Fighter {
    return heroStats(alloc, this.statBonus(), this.mods());
  }

  /** Pearls of the current mode. */
  get pearls(): boolean[] {
    return this.hard ? this.meta.hardPearls : this.meta.pearls;
  }

  /** A monster from a zone; `sub` picks one of its blocks (-1 = anywhere in the zone). */
  encounter(zone: number, rng: Rng, sub = -1): Encounter {
    return makeEncounter(zone, rng, this.level, this.hard, sub);
  }

  /** Monsters below this fraction of the hero's level run away instead of costing a battle. */
  static scareRatio = SCARE_RATIO;

  /**
   * A random encounter, or null when the monster is too weak to bother and flees.
   * Only happens while a further zone is open, so there is always something worth fighting.
   */
  encounterOrScare(zone: number, rng: Rng, sub = -1): Encounter | null {
    const enc = this.encounter(zone, rng, sub);
    // somewhere tougher is open: a later zone, or a higher block of this one
    const canGoFurther = zone < this.unlockedZone || (sub >= 0 && sub < ZONE_SUBS - 1);
    return canGoFurther && enc.level < this.level * Run.scareRatio ? null : enc;
  }

  bossEncounter(zone: number): Encounter {
    return makeBossEncounter(zone, this.hard);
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

  /** Items the shop sells right now: tier 0 plus tiers of dragons beaten this run. Drop-only gear is never sold. */
  shopItems(): Item[] {
    return ITEMS.filter((it) => it.shop && (it.tier === 0 || this.bossesBeaten.has(it.tier - 1)));
  }

  /** 0..1 luck measure that drives drop chances. */
  luckFactor(): number {
    return luckFactor(this.alloc.luk, this.level);
  }

  get dropMult(): number {
    return CHARACTER_BY_ID[this.character].dropMult;
  }

  isEquipped(id: string): boolean {
    const e = this.equipped;
    return e.weapon === id || e.armor === id || e.charms.includes(id);
  }

  /** Hard-mode monsters pay about HARD_LEVEL_MULT times the gold, so the shop charges that much more. */
  get priceMult(): number {
    return this.hard ? HARD_LEVEL_MULT : 1;
  }

  price(id: string): number {
    return itemPrice(ITEM_BY_ID[id]) * this.priceMult;
  }

  canBuy(id: string): boolean {
    const it = ITEM_BY_ID[id];
    return !this.owns(id) && this.gold >= this.price(id) && this.shopItems().includes(it);
  }

  /** Buys (forever) and auto-equips into an empty slot. */
  buy(id: string): void {
    if (!this.canBuy(id)) throw new Error(`cannot buy ${id}`);
    this.gold -= this.price(id);
    this.gain(id);
  }

  /** Gold for the next +1 of an owned item; null at the gold cap (higher levels only come from drops) or max. */
  enhancePrice(id: string): number | null {
    const p = this.plus(id);
    return this.owns(id) && p < GOLD_PLUS_CAP ? enhanceCost(ITEM_BY_ID[id], p) * this.priceMult : null;
  }

  canEnhance(id: string): boolean {
    const cost = this.enhancePrice(id);
    return cost !== null && this.gold >= cost;
  }

  enhance(id: string): void {
    if (!this.canEnhance(id)) throw new Error(`cannot enhance ${id}`);
    this.gold -= this.enhancePrice(id)!;
    this.meta.gear[id] += 1;
  }

  /** Gold for the next charm slot, or null when all are open. */
  slotPrice(): number | null {
    return this.meta.charmSlots < MAX_CHARM_SLOTS ? charmSlotCost(this.meta.charmSlots) : null;
  }

  unlockSlot(): void {
    const cost = this.slotPrice();
    if (cost === null || this.gold < cost) throw new Error('cannot unlock slot');
    this.gold -= cost;
    this.meta.charmSlots += 1;
    this.equipped.charms.push(null);
  }

  /** Equips an owned item. A charm goes into the first free charm slot, or replaces the first one. */
  equip(id: string): void {
    if (!this.owns(id)) throw new Error(`not owned: ${id}`);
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

  /** Adds an item, or raises it by `step` if already owned. Returns the new +N, or null if it was maxed (then pays gold). */
  private gain(id: string, step = 1): number | null {
    const it = ITEM_BY_ID[id];
    if (this.owns(id)) {
      if (this.meta.gear[id] >= MAX_PLUS) {
        this.gold += salvageGold(it) * this.priceMult;
        return null;
      }
      this.meta.gear[id] = Math.min(MAX_PLUS, this.meta.gear[id] + step);
      return this.meta.gear[id];
    }
    this.meta.gear[id] = 0;
    const slotFree =
      it.slot === 'weapon' ? !this.equipped.weapon : it.slot === 'armor' ? !this.equipped.armor : this.equipped.charms.includes(null);
    if (slotFree) this.equip(id);
    return 0;
  }

  /** The monster's own drop table, with luck and the character's bonus; owned items level up (继承). */
  private rollDrop(enc: Encounter, rng: Rng): string | null {
    return rollDrop(dropTable(enc.zone, enc.species), this.luckFactor(), this.dropMult, rng);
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
      dropPlus: null,
    };
    const zone = ZONES[enc.zone];
    const mods = this.mods();

    if (result.win) {
      const exp = expReward(enc.level, zone.expBonus) * (enc.isBoss ? 1.5 : 1) * (1 + mods.expPct + upgradeEffects(this.meta).expPct);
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
      if (summary.drop) summary.dropPlus = this.gain(summary.drop, this.hard ? HARD_DROP_PLUS : 1);

      if (enc.isBoss) {
        this.bossesBeaten.add(enc.zone);
        summary.bossCleared = enc.zone;
        summary.battlesDelta += WIN_COST + BOSS_BONUS + upgradeEffects(this.meta).dragonBattles;
        if (!this.pearls[enc.zone]) {
          this.pearls[enc.zone] = true;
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

  /** Records the run in the meta save and pays out 星星糖. Call once when the run ends. */
  finish(): number {
    this.meta.runs += 1;
    this.meta.bestLevel = Math.max(this.meta.bestLevel, this.level);
    this.candyEarned = candyReward({
      level: this.level,
      bossesBeaten: this.bossesBeaten.size,
      newPearls: this.newPearls.length,
      hard: this.hard,
    });
    this.meta.candy += this.candyEarned;
    return this.candyEarned;
  }
}
