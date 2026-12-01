import { describe, expect, it } from 'vitest';
import { ALL_TEMPLATES } from '../src/art/templates';
import { simulateBattle } from '../src/core/battle';
import { HERO_PALETTE, ZONES } from '../src/core/data';
import { makeBossEncounter, makeEncounter, rollMonsterLevel } from '../src/core/encounter';
import { fmt } from '../src/core/format';
import { mulberry32 } from '../src/core/rng';
import { LOSS_COST, Run, START_BATTLES } from '../src/core/run';
import { freshMeta } from '../src/core/save';
import { expForLevel, levelFromExp, splitByPreset } from '../src/core/stats';
import { buildWorld, BRIDGE_COL, COLS, isBlocked, ROWS, TILE, zoneOfRow, zoneTopRow } from '../src/core/world';

describe('templates', () => {
  it.each(Object.entries(ALL_TEMPLATES))('%s is rectangular', (_name, grid) => {
    const widths = new Set(grid.map((r) => r.length));
    expect(widths.size).toBe(1);
  });

  it('every template character has a colour in its palettes', () => {
    const heroChars = new Set(ALL_TEMPLATES.HERO.join('').replace(/\./g, ''));
    for (const c of heroChars) expect(HERO_PALETTE[c]).toBeDefined();
    const byId = { slime: ALL_TEMPLATES.SLIME, bunny: ALL_TEMPLATES.BUNNY, shroom: ALL_TEMPLATES.SHROOM };
    for (const z of ZONES) {
      for (const sp of z.species) {
        for (const c of new Set(byId[sp.template as keyof typeof byId].join('').replace(/\./g, ''))) {
          expect(sp.palette[c], `${sp.name} missing '${c}'`).toBeDefined();
        }
      }
      for (const c of new Set(ALL_TEMPLATES.DRAGON.join('').replace(/\./g, ''))) expect(z.boss.palette[c]).toBeDefined();
    }
  });
});

describe('format', () => {
  it('uses Chinese units', () => {
    expect(fmt(9999)).toBe('9999');
    expect(fmt(12345)).toBe('1.23万');
    expect(fmt(3_000_000_000)).toBe('30亿');
    expect(fmt(1_000_000)).toBe('100万');
    expect(fmt(2.5e12)).toBe('2.5兆');
  });
});

describe('levels', () => {
  it('exp and level are inverse', () => {
    for (const l of [1, 2, 10, 999, 123456]) expect(levelFromExp(expForLevel(l))).toBe(l);
  });

  it('presets spend every point', () => {
    const a = splitByPreset(101, 'attack');
    expect(a.hp + a.atk + a.def + a.agi + a.luk).toBe(101);
    expect(a.atk).toBeGreaterThan(a.hp);
  });
});

describe('battle', () => {
  it('is deterministic for a seed', () => {
    const run = new Run(freshMeta());
    const enc = makeEncounter(0, mulberry32(1));
    const a = simulateBattle(run.heroStats(), enc.stats, mulberry32(7));
    const b = simulateBattle(run.heroStats(), enc.stats, mulberry32(7));
    expect(a).toEqual(b);
  });

  it('monster levels stay inside the zone range', () => {
    const rng = mulberry32(3);
    ZONES.forEach((z, i) => {
      for (let n = 0; n < 200; n++) {
        const l = rollMonsterLevel(i, rng);
        expect(l).toBeGreaterThanOrEqual(z.lo);
        expect(l).toBeLessThanOrEqual(z.hi);
      }
    });
  });

  it('a loss costs battles and gives nothing', () => {
    const run = new Run(freshMeta());
    const { summary } = run.fight(makeBossEncounter(5), mulberry32(1));
    expect(summary.win).toBe(false);
    expect(run.battles).toBe(START_BATTLES - LOSS_COST);
    expect(run.level).toBe(1);
  });

  it('beating a boss grants its pearl once and opens the next zone', () => {
    const meta = freshMeta();
    const run = new Run(meta);
    run.alloc.atk = 1e6; // overwhelming stats
    run.alloc.hp = 1e6;
    const first = run.fight(makeBossEncounter(0), mulberry32(1)).summary;
    expect(first.newPearl).toBe(0);
    expect(run.unlockedZone).toBe(1);
    const again = new Run(meta);
    again.alloc.atk = 1e6;
    again.alloc.hp = 1e6;
    expect(again.fight(makeBossEncounter(0), mulberry32(2)).summary.newPearl).toBeNull();
  });
});

describe('world', () => {
  const w = buildWorld();
  it('has the expected size', () => {
    expect(w.data.length).toBe(ROWS);
    expect(w.data[0].length).toBe(COLS);
  });

  it('every river is crossable only on the bridge', () => {
    ZONES.forEach((_, z) => {
      const row = zoneTopRow(z);
      for (let col = 0; col < COLS; col++) {
        const blocked = isBlocked(w, col * TILE + 8, row * TILE + 8);
        expect(blocked).toBe(col !== BRIDGE_COL);
      }
    });
  });

  it('spawns in town on open ground', () => {
    expect(zoneOfRow(w.spawn.row)).toBe(-1);
    expect(isBlocked(w, w.spawn.col * TILE + 8, w.spawn.row * TILE + 8)).toBe(false);
  });
});

describe('anti-grind rules', () => {
  it('spawns never fall below 10% of the hero level (within the zone range)', () => {
    const rng = mulberry32(9);
    for (let i = 0; i < 200; i++) expect(rollMonsterLevel(2, rng, 3000)).toBeGreaterThanOrEqual(300);
    // the floor is capped at the zone's top level
    for (let i = 0; i < 50; i++) expect(rollMonsterLevel(1, rng, 1e9)).toBe(ZONES[1].hi);
  });

  it('weak monsters flee only while a further zone is open', () => {
    const run = new Run(freshMeta());
    run.level = 1e6;
    expect(run.encounterOrScare(0, mulberry32(1))).not.toBeNull(); // nowhere further to go
    run.bossesBeaten.add(0);
    expect(run.encounterOrScare(0, mulberry32(1))).toBeNull();
    expect(run.encounterOrScare(1, mulberry32(1))).not.toBeNull(); // frontier zone always fights
  });
});
