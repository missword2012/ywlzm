import { describe, expect, it } from 'vitest';
import { ALL_TEMPLATES } from '../src/art/templates';
import { CHARACTER_PALETTES, ZONES } from '../src/core/data';
import { bossLevel, rollMonsterLevel, zoneRange } from '../src/core/encounter';
import {
  buyUpgrade,
  candyReward,
  CHARACTERS,
  HARD_LEVEL_MULT,
  isCharacterUnlocked,
  isHardUnlocked,
  UPGRADE_BY_ID,
  upgradeCost,
} from '../src/core/meta';
import { mulberry32 } from '../src/core/rng';
import { Run, START_BATTLES } from '../src/core/run';
import { exportMeta, freshMeta, importMeta, normalizeMeta } from '../src/core/save';

const allPearls = () => {
  const m = freshMeta();
  m.pearls = m.pearls.map(() => true);
  return m;
};

describe('upgrades', () => {
  it('costs grow and buying spends candy', () => {
    const u = UPGRADE_BY_ID.power;
    expect(upgradeCost(u, 1)).toBeGreaterThan(upgradeCost(u, 0));
    const m = freshMeta();
    m.candy = upgradeCost(u, 0);
    buyUpgrade(m, 'power');
    expect(m.upgrades.power).toBe(1);
    expect(m.candy).toBe(0);
    expect(() => buyUpgrade(m, 'power')).toThrow();
  });

  it('cannot exceed max level', () => {
    const m = freshMeta();
    m.candy = 1e12;
    for (let i = 0; i < UPGRADE_BY_ID.dragon.max; i++) buyUpgrade(m, 'dragon');
    expect(() => buyUpgrade(m, 'dragon')).toThrow();
  });

  it('upgrades change how a run starts', () => {
    const m = freshMeta();
    m.upgrades.battles = 2;
    m.upgrades.gold = 1;
    m.upgrades.power = 5;
    const run = new Run(m);
    expect(run.battles).toBe(START_BATTLES + 4);
    expect(run.gold).toBe(80);
    expect(run.heroStats().atk).toBeCloseTo(new Run(freshMeta()).heroStats().atk * 1.3);
  });
});

describe('characters', () => {
  it('unlock by pearl count and fall back to 团子 when locked', () => {
    const m = freshMeta();
    m.character = 'fox';
    expect(isCharacterUnlocked(m, 'fox')).toBe(false);
    expect(new Run(m).character).toBe('dango');
    expect(new Run(allPearls()).character).toBe('dango'); // allPearls keeps default choice
    const m2 = allPearls();
    m2.character = 'fox';
    expect(new Run(m2).character).toBe('fox');
  });

  it('bear is tougher, bunny combos more', () => {
    const base = allPearls();
    const bear = { ...allPearls(), character: 'bear' as const };
    const bunny = { ...allPearls(), character: 'bunny' as const };
    expect(new Run(bear).heroStats().maxHp).toBeGreaterThan(new Run(base).heroStats().maxHp);
    expect(new Run(bunny).heroStats().comboBonus).toBeGreaterThan(0);
  });

  it('every character has a sprite template and palette covering it', () => {
    const tpl = { dango: 'HERO', bunny: 'HERO_BUNNY', bear: 'HERO_BEAR', fox: 'HERO_FOX' } as const;
    for (const c of CHARACTERS) {
      const grid = ALL_TEMPLATES[tpl[c.id]];
      expect(grid.length).toBe(16);
      for (const ch of new Set(grid.join('').replace(/\./g, ''))) expect(CHARACTER_PALETTES[c.id][ch], `${c.id} '${ch}'`).toBeDefined();
    }
  });
});

describe('hard mode', () => {
  it('needs all six pearls', () => {
    const m = freshMeta();
    m.hard = true;
    expect(isHardUnlocked(m)).toBe(false);
    expect(new Run(m).hard).toBe(false);
    const h = allPearls();
    h.hard = true;
    expect(new Run(h).hard).toBe(true);
  });

  it('multiplies levels but keeps the very start at level 1', () => {
    expect(zoneRange(0, true).lo).toBe(1);
    expect(zoneRange(3, true).hi).toBe(ZONES[3].hi * HARD_LEVEL_MULT);
    expect(bossLevel(2, true)).toBe(ZONES[2].boss.level * HARD_LEVEL_MULT);
    expect(rollMonsterLevel(0, mulberry32(1), 1, true)).toBeLessThanOrEqual(3);
  });

  it('hard dragons award hard pearls, not normal ones', () => {
    const m = allPearls();
    m.hard = true;
    const run = new Run(m);
    run.alloc.atk = 1e9;
    run.alloc.hp = 1e9;
    const { summary } = run.fight(run.bossEncounter(0), mulberry32(1));
    expect(summary.newPearl).toBe(0);
    expect(m.hardPearls[0]).toBe(true);
  });
});

describe('星星糖', () => {
  it('rewards progress and doubles in hard mode', () => {
    const o = { level: 10_000, bossesBeaten: 3, newPearls: 1, hard: false };
    expect(candyReward(o)).toBeGreaterThan(candyReward({ ...o, level: 100, bossesBeaten: 0, newPearls: 0 }));
    expect(candyReward({ ...o, hard: true })).toBe(candyReward(o) * 2);
  });

  it('quitting at level 1 pays nothing', () => {
    expect(new Run(freshMeta()).finish()).toBe(0);
  });

  it('finish() pays out once into the save', () => {
    const m = freshMeta();
    const run = new Run(m);
    run.level = 5000;
    const got = run.finish();
    expect(got).toBeGreaterThan(0);
    expect(m.candy).toBe(got);
  });
});

describe('save codes', () => {
  it('round-trip export and import', () => {
    const m = allPearls();
    m.candy = 1234;
    m.upgrades.exp = 3;
    m.character = 'bear';
    expect(importMeta(exportMeta(m))).toEqual(m);
  });

  it('reject junk with a friendly message', () => {
    expect(() => importMeta('hello')).toThrow('这不是本游戏的存档码');
    expect(() => importMeta('YWLZM1:%%%')).toThrow('存档码不完整或已损坏');
  });

  it('migrate a v1 save and drop bad values', () => {
    const v1 = { version: 1, pearls: [true, true, false], bestLevel: 999, runs: 4, autoPreset: 'attack' };
    const m = normalizeMeta(v1);
    expect(m.version).toBe(3);
    expect(m.gear).toEqual({});
    expect(m.loadout.charms).toEqual([null, null]);
    expect(m.pearls.slice(0, 3)).toEqual([true, true, false]);
    expect(m.candy).toBe(0);
    expect(m.character).toBe('dango');
    expect(normalizeMeta({ candy: -5, upgrades: { power: 'lots' }, character: 'dragon' })).toMatchObject({
      candy: 0,
      upgrades: { power: 0 },
      character: 'dango',
    });
  });
});
