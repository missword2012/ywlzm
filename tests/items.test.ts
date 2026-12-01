import { describe, expect, it } from 'vitest';
import { ITEM_ICONS } from '../src/art/templates';
import { simulateBattle } from '../src/core/battle';
import { ZONES } from '../src/core/data';
import { makeBossEncounter } from '../src/core/encounter';
import { ITEM_BY_ID, ITEMS, itemPrice, sellPrice, sumMods } from '../src/core/items';
import { mulberry32 } from '../src/core/rng';
import { Run } from '../src/core/run';
import { freshMeta } from '../src/core/save';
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

  it('buy auto-equips into a free slot, sell refunds half and unequips', () => {
    const run = new Run(freshMeta());
    run.gold = 10_000;
    run.buy('spoon');
    expect(run.equipped.weapon).toBe('spoon');
    expect(run.gold).toBe(10_000 - itemPrice(ITEM_BY_ID.spoon));
    expect(() => run.buy('spoon')).toThrow();
    run.sell('spoon');
    expect(run.equipped.weapon).toBeNull();
    expect(run.gold).toBe(10_000 - itemPrice(ITEM_BY_ID.spoon) + sellPrice(ITEM_BY_ID.spoon));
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

  it('gear raises hero stats', () => {
    const run = new Run(freshMeta());
    const before = run.heroStats().atk;
    run.gold = 1e9;
    run.buy('spoon');
    expect(run.heroStats().atk).toBeCloseTo(before * 1.1);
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
        expect(run.bag.has(summary.drop)).toBe(true);
      }
    }
    expect(drops).toBeGreaterThan(5);
    expect(drops).toBeLessThan(30);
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
