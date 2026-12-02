import { describe, expect, it } from 'vitest';
import { ITEM_ICONS } from '../src/art/templates';
import { simulateBattle } from '../src/core/battle';
import { ZONES } from '../src/core/data';
import { makeBossEncounter } from '../src/core/encounter';
import {
  BASE_CHARM_SLOTS,
  GOLD_PLUS_CAP,
  ITEM_BY_ID,
  itemMods,
  ITEMS,
  itemPrice,
  MAX_CHARM_SLOTS,
  MAX_PLUS,
  sumMods,
} from '../src/core/items';
import { HARD_LEVEL_MULT } from '../src/core/meta';
import {
  DRAGON_TREASURE,
  dropSources,
  dropTable,
  entryChance,
  itemDropRates,
  luckFactor,
  orphanDrops,
  SPECIES_RARE,
} from '../src/core/drops';
import { makeEncounter } from '../src/core/encounter';
import { HARD_DROP_PLUS } from '../src/core/run';
import { mulberry32 } from '../src/core/rng';
import { Run } from '../src/core/run';
import { freshMeta, normalizeMeta } from '../src/core/save';
import type { Fighter } from '../src/core/stats';

describe('item data', () => {
  it('has unique ids, valid tiers and an icon for each', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const it of ITEMS) {
      expect(it.tier).toBeGreaterThanOrEqual(0);
      expect(it.tier).toBeLessThan(ZONES.length);
      expect(ITEM_ICONS[it.icon], it.id).toBeDefined();
    }
  });

  it('icons are 10x10', () => {
    for (const [k, grid] of Object.entries(ITEM_ICONS)) {
      expect(grid.length, k).toBe(10);
      for (const row of grid) expect(row.length, k).toBe(10);
    }
  });

  it('prices rise with tier', () => {
    const cheapest = (t: number) => Math.min(...ITEMS.filter((i) => i.tier === t).map(itemPrice));
    for (let t = 1; t < ZONES.length; t++) expect(cheapest(t)).toBeGreaterThan(cheapest(t - 1));
  });

  it('lifesteal and revive take the best, others add up', () => {
    const m = sumMods([ITEM_BY_ID.strawberry, ITEM_BY_ID.peach, ITEM_BY_ID.cap, ITEM_BY_ID.mortar]);
    expect(m.lifesteal).toBe(0.08);
    expect(m.expPct).toBeCloseTo(0.45);
  });
});

describe('shop and bag', () => {
  it('only sells tier 0 until a dragon falls', () => {
    const run = new Run(freshMeta());
    expect(run.shopItems().every((i) => i.tier === 0)).toBe(true);
    run.bossesBeaten.add(0);
    expect(run.shopItems().some((i) => i.tier === 1)).toBe(true);
  });

  it('buy auto-equips into a free slot and can only happen once', () => {
    const run = new Run(freshMeta());
    run.gold = 10_000;
    run.buy('spoon');
    expect(run.equipped.weapon).toBe('spoon');
    expect(run.gold).toBe(10_000 - itemPrice(ITEM_BY_ID.spoon));
    expect(() => run.buy('spoon')).toThrow();
  });

  it('cannot buy without gold or before unlock', () => {
    const run = new Run(freshMeta());
    expect(run.canBuy('spoon')).toBe(false);
    run.gold = 1e12;
    expect(run.canBuy('rainbow')).toBe(false);
  });

  it('charms fill two slots then replace the first', () => {
    const run = new Run(freshMeta());
    run.gold = 1e9;
    run.buy('clover');
    run.buy('bell');
    expect(run.equipped.charms).toEqual(['clover', 'bell']);
    run.bossesBeaten.add(0);
    run.buy('cap'); // no free slot: stays in bag
    expect(run.isEquipped('cap')).toBe(false);
    run.equip('cap');
    expect(run.equipped.charms).toEqual(['cap', 'bell']);
  });

  it('gear adds its flat stat, then its percentage', () => {
    const run = new Run(freshMeta());
    const before = run.heroStats().atk;
    run.gold = 1e9;
    run.buy('spoon');
    const { atk = 0, atkPct = 0 } = ITEM_BY_ID.spoon.mods;
    expect(atk).toBeGreaterThan(0);
    expect(run.heroStats().atk).toBeCloseTo((before + atk) * (1 + atkPct));
  });

  it('a beaten dragon can drop gear from its zone', () => {
    let drops = 0;
    for (let seed = 0; seed < 50; seed++) {
      const run = new Run(freshMeta());
      run.alloc.atk = 1e6;
      run.alloc.hp = 1e6;
      const { summary } = run.fight(makeBossEncounter(0), mulberry32(seed));
      if (summary.drop) {
        drops++;
        expect(ITEM_BY_ID[summary.drop].tier).toBe(0);
        expect(run.owns(summary.drop)).toBe(true);
      }
    }
    expect(drops).toBeGreaterThan(5);
    expect(drops).toBeLessThan(30);
  });
});

describe('继承: gear outlives the run', () => {
  it('bought gear and what is worn carry into the next run, gold does not', () => {
    const meta = freshMeta();
    const first = new Run(meta);
    first.gold = 1e6;
    first.buy('spoon');
    first.buy('clover');
    const second = new Run(meta);
    expect(second.owns('spoon')).toBe(true);
    expect(second.equipped.weapon).toBe('spoon');
    expect(second.equipped.charms).toContain('clover');
    expect(second.gold).toBe(0);
  });

  it('gold enhances up to the cap; the rest only comes from drops', () => {
    const run = new Run(freshMeta());
    run.gold = 1e12;
    run.buy('spoon');
    while (run.canEnhance('spoon')) run.enhance('spoon');
    expect(run.plus('spoon')).toBe(GOLD_PLUS_CAP);
    expect(run.enhancePrice('spoon')).toBeNull();
  });

  it('enhancement costs rise with each level', () => {
    const run = new Run(freshMeta());
    run.gold = 1e12;
    run.buy('spoon');
    const a = run.enhancePrice('spoon')!;
    run.enhance('spoon');
    expect(run.enhancePrice('spoon')!).toBeGreaterThan(a);
  });

  it('+N scales stats; chance effects grow slowly', () => {
    const it0 = itemMods(ITEM_BY_ID.meteor, 0);
    const it10 = itemMods(ITEM_BY_ID.meteor, MAX_PLUS);
    expect(it10.atk!).toBeCloseTo(it0.atk! * 2, -1);
    expect(it10.atkPct!).toBeCloseTo(it0.atkPct! * 3);
    expect(it10.crit!).toBeCloseTo(it0.crit! * 1.5);
  });

  it('a duplicate drop raises +N; a maxed one turns into gold', () => {
    const meta = freshMeta();
    meta.gear = Object.fromEntries(ITEMS.filter((i) => i.tier === 0).map((i) => [i.id, 0]));
    let raised = 0;
    for (let seed = 0; seed < 60; seed++) {
      const run = new Run(meta);
      run.alloc.atk = 1e6;
      run.alloc.hp = 1e6;
      const { summary } = run.fight(makeBossEncounter(0), mulberry32(seed));
      if (summary.drop) {
        expect(summary.dropPlus).toBe(meta.gear[summary.drop]);
        raised++;
      }
    }
    expect(raised).toBeGreaterThan(5);
    for (const id of Object.keys(meta.gear)) meta.gear[id] = MAX_PLUS;
    let paid = false;
    for (let seed = 0; seed < 60 && !paid; seed++) {
      const run = new Run(meta);
      run.alloc.atk = 1e6;
      run.alloc.hp = 1e6;
      const { summary } = run.fight(makeBossEncounter(0), mulberry32(seed));
      if (summary.drop) {
        expect(summary.dropPlus).toBeNull();
        expect(run.gold).toBeGreaterThan(summary.gold);
        paid = true;
      }
    }
    expect(paid).toBe(true);
  });

  it('charm slots unlock with gold, permanently, up to the max', () => {
    const meta = freshMeta();
    const run = new Run(meta);
    expect(run.equipped.charms.length).toBe(BASE_CHARM_SLOTS);
    run.gold = 1e15;
    while (run.slotPrice() !== null) run.unlockSlot();
    expect(meta.charmSlots).toBe(MAX_CHARM_SLOTS);
    expect(new Run(meta).equipped.charms.length).toBe(MAX_CHARM_SLOTS);
    expect(() => run.unlockSlot()).toThrow();
  });

  it('hard mode shop prices scale with hard-mode gold', () => {
    const meta = freshMeta();
    meta.pearls = meta.pearls.map(() => true);
    meta.hard = true;
    expect(new Run(meta).price('spoon')).toBe(itemPrice(ITEM_BY_ID.spoon) * HARD_LEVEL_MULT);
  });

  it('save cleaning drops unknown items and gear worn in the wrong slot', () => {
    const m = normalizeMeta({
      gear: { spoon: 3, nope: 2, clover: 99 },
      loadout: { weapon: 'clover', armor: 'apron', charms: ['clover', 'clover', 'x'] },
      charmSlots: 9,
    });
    expect(m.gear).toEqual({ spoon: 3, clover: MAX_PLUS });
    expect(m.loadout.weapon).toBeNull();
    expect(m.loadout.armor).toBeNull();
    expect(m.loadout.charms).toEqual(['clover', null, null, null]);
    expect(m.charmSlots).toBe(MAX_CHARM_SLOTS);
  });
});

describe('drop tables', () => {
  it('every drop-only item has a monster that drops it, and the shop never sells it', () => {
    expect(orphanDrops()).toEqual([]);
    const run = new Run(freshMeta());
    for (let z = 0; z < ZONES.length; z++) run.bossesBeaten.add(z);
    expect(run.shopItems().every((it) => it.shop)).toBe(true);
    for (const id of [...SPECIES_RARE.flat(), ...DRAGON_TREASURE]) {
      expect(ITEM_BY_ID[id].shop, id).toBe(false);
      expect(dropSources(id).length, id).toBe(1);
    }
  });

  it('each species has its own rare item, and rare items are in their own zone', () => {
    ZONES.forEach((z, zi) => {
      expect(SPECIES_RARE[zi].length).toBe(z.species.length);
      for (const id of SPECIES_RARE[zi]) expect(ITEM_BY_ID[id].tier).toBe(zi);
      expect(ITEM_BY_ID[DRAGON_TREASURE[zi]].tier).toBe(zi);
    });
  });

  it('chances climb with luck and level off at the cap; rare ones start near zero', () => {
    for (const e of [...dropTable(2, 0), ...dropTable(2, -1)]) {
      const at = (f: number) => entryChance(e, f);
      expect(at(0)).toBeCloseTo(e.base);
      expect(at(0.5)).toBeGreaterThan(at(0.1));
      expect(at(1)).toBeCloseTo(e.max);
    }
    const rare = dropTable(0, 0)[0];
    expect(entryChance(rare, 0)).toBeLessThan(0.01);
    expect(entryChance(rare, 0.8)).toBeGreaterThan(5 * entryChance(rare, 0));
  });

  it('luck is judged against level', () => {
    expect(luckFactor(0, 100)).toBe(0);
    expect(luckFactor(100, 100)).toBeCloseTo(luckFactor(10_000, 10_000), 1);
    expect(luckFactor(1e9, 10)).toBeLessThan(1);
  });

  it('the shown rates match what really drops', () => {
    const table = dropTable(1, 0);
    const f = 0.6;
    const expected = itemDropRates(table, f);
    const meta = freshMeta();
    const counts = new Map<string, number>();
    const N = 20_000;
    const rng = mulberry32(3);
    for (let i = 0; i < N; i++) {
      const run = new Run(meta);
      run.level = 100;
      run.alloc.luk = (f * (100 * 3 * 0.25 + 10)) / (1 - f);
      const enc = makeEncounter(1, rng);
      enc.species = 0;
      // reach rollDrop through a won fight
      run.alloc.atk = 1e9;
      run.alloc.hp = 1e9;
      const { summary } = run.fight(enc, rng);
      if (summary.drop) counts.set(summary.drop, (counts.get(summary.drop) ?? 0) + 1);
      meta.gear = {};
    }
    const rareId = SPECIES_RARE[1][0];
    expect((counts.get(rareId) ?? 0) / N).toBeCloseTo(expected.get(rareId)!, 2);
    const total = [...counts.values()].reduce((a, b) => a + b, 0) / N;
    const expTotal = [...expected.values()].reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(expTotal, 2);
  });

  it('hard-mode drops raise a kept item by more', () => {
    const meta = freshMeta();
    meta.pearls = meta.pearls.map(() => true);
    meta.hard = true;
    meta.gear = Object.fromEntries(ITEMS.filter((i) => i.tier === 0).map((i) => [i.id, 0]));
    let seen = false;
    for (let seed = 0; seed < 80 && !seen; seed++) {
      const run = new Run(meta);
      run.alloc.atk = 1e9;
      run.alloc.hp = 1e9;
      const before = { ...meta.gear };
      const { summary } = run.fight(makeBossEncounter(0, true), mulberry32(seed));
      if (summary.drop) {
        expect(summary.dropPlus).toBe(before[summary.drop] + HARD_DROP_PLUS);
        seen = true;
      }
    }
    expect(seen).toBe(true);
  });
});

describe('battle effects', () => {
  const foe: Fighter = { maxHp: 1000, atk: 30, def: 10, agi: 0 };
  const hero: Fighter = { maxHp: 200, atk: 30, def: 10, agi: 0 };

  it('lifesteal heals the attacker', () => {
    const r = simulateBattle({ ...hero, lifesteal: 0.5 }, foe, mulberry32(1));
    expect(r.events.some((e) => e.by === 'hero' && e.heal > 0)).toBe(true);
  });

  it('revive saves the hero once', () => {
    const r = simulateBattle({ ...hero, revive: 0.5 }, foe, mulberry32(1));
    expect(r.events.filter((e) => e.revived).length).toBe(1);
    const plain = simulateBattle(hero, foe, mulberry32(1));
    expect(r.events.length).toBeGreaterThan(plain.events.length);
  });

  it('combo bonus produces extra hits', () => {
    const r = simulateBattle({ ...hero, comboBonus: 0.75 }, foe, mulberry32(1));
    expect(r.events.some((e) => e.by === 'hero' && e.combo)).toBe(true);
  });
});
