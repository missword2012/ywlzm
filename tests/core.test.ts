import { describe, expect, it } from 'vitest';
import { ALL_TEMPLATES } from '../src/art/templates';
import { simulateBattle } from '../src/core/battle';
import { HERO_PALETTE, ZONES } from '../src/core/data';
import { makeBossEncounter, makeEncounter, rollMonsterLevel, subRange, ZONE_SUBS } from '../src/core/encounter';
import { fmt } from '../src/core/format';
import { mulberry32 } from '../src/core/rng';
import { LOSS_COST, Run, START_BATTLES } from '../src/core/run';
import { freshMeta } from '../src/core/save';
import { expForLevel, levelFromExp, splitByPreset } from '../src/core/stats';
import { BLOCK, buildWorld, COLS, isBlocked, isHuntingCell, LAIR, ROWS, SUBS, TILE, type World } from '../src/core/world';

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

/** Tiles reachable from the spawn when zones up to `open` are unlocked. */
function reachable(w: World, open: number): Set<string> {
  const seen = new Set<string>();
  const queue = [[w.spawn.col, w.spawn.row]];
  seen.add(`${w.spawn.col},${w.spawn.row}`);
  while (queue.length) {
    const [c, r] = queue.pop()!;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      const key = `${nc},${nr}`;
      if (seen.has(key) || isBlocked(w, nc * TILE + 8, nr * TILE + 8)) continue;
      if (w.cells[nr][nc].zone > open) continue;
      seen.add(key);
      queue.push([nc, nr]);
    }
  }
  return seen;
}

describe('world', () => {
  const w = buildWorld();
  it('is a compact grid of blocks', () => {
    expect(w.data.length).toBe(ROWS);
    expect(w.data[0].length).toBe(COLS);
    expect(ROWS * COLS).toBeLessThan(24 * 130); // smaller than the old single strip
    expect(SUBS).toBe(ZONE_SUBS);
  });

  it('every zone has four levelled blocks and one lair with its dragon', () => {
    ZONES.forEach((_, z) => {
      const subs = w.blocks.filter((b) => b.zone === z).map((b) => b.sub).sort();
      expect(subs, `zone ${z}`).toEqual([0, 1, 2, 3, LAIR]);
      const boss = w.bosses.find((b) => b.zone === z)!;
      expect(w.cells[boss.row][boss.col].sub).toBe(LAIR);
    });
  });

  it('spawns in town on open ground', () => {
    expect(w.cells[w.spawn.row][w.spawn.col].zone).toBe(-1);
    expect(isBlocked(w, w.spawn.col * TILE + 8, w.spawn.row * TILE + 8)).toBe(false);
  });

  it('beating dragons in order opens exactly the next zone, all of it walkable', () => {
    for (let open = 0; open < ZONES.length; open++) {
      const seen = reachable(w, open);
      for (const b of w.blocks) {
        const centre = `${b.bx * BLOCK + 4},${b.by * BLOCK + 4}`;
        // the lair centre holds the dragon sprite but the tile itself is walkable
        expect(seen.has(centre), `block ${b.bx},${b.by} (zone ${b.zone}) with ${open} open`).toBe(b.zone <= open);
      }
    }
  });

  it('every later zone has at least two gates from different blocks (more than one route)', () => {
    for (let z = 1; z < ZONES.length; z++) {
      const gateTiles = w.gates.filter((g) => g.zone === z);
      // group tiles into openings by which block wall they sit on
      const openings = new Set(gateTiles.map((g) => `${Math.floor(g.col / BLOCK)},${Math.floor(g.row / BLOCK)},${g.col % BLOCK === 0 ? 'v' : 'h'}`));
      expect(openings.size, `zone ${z}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('monsters only appear inside levelled blocks', () => {
    const boss = w.bosses[0];
    expect(isHuntingCell(w.cells[boss.row][boss.col])).toBe(false);
    expect(isHuntingCell(w.cells[w.spawn.row][w.spawn.col])).toBe(false);
    expect(w.gates.every((g) => !isHuntingCell(w.cells[g.row][g.col]))).toBe(true);
  });
});

describe('blocks', () => {
  it('split each zone range into rising, touching steps', () => {
    for (const hard of [false, true]) {
      ZONES.forEach((_, z) => {
        const whole = subRange(z, -1, hard);
        expect(subRange(z, 0, hard).lo).toBe(whole.lo);
        expect(subRange(z, ZONE_SUBS - 1, hard).hi).toBe(whole.hi);
        for (let k = 1; k < ZONE_SUBS; k++) {
          expect(subRange(z, k, hard).lo).toBe(subRange(z, k - 1, hard).hi);
          expect(subRange(z, k, hard).lo).toBeGreaterThanOrEqual(subRange(z, k - 1, hard).lo);
        }
      });
    }
  });

  it('monsters of a block stay inside its range', () => {
    const rng = mulberry32(4);
    for (let k = 0; k < ZONE_SUBS; k++) {
      const r = subRange(3, k);
      for (let n = 0; n < 100; n++) {
        const l = rollMonsterLevel(3, rng, Infinity, false, k);
        expect(l).toBeGreaterThanOrEqual(r.lo);
        expect(l).toBeLessThanOrEqual(r.hi);
      }
    }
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
    // inside the frontier zone, weak monsters of a lower block flee while a tougher block is open
    expect(run.encounterOrScare(1, mulberry32(1), 0)).toBeNull();
    expect(run.encounterOrScare(1, mulberry32(1), ZONE_SUBS - 1)).not.toBeNull();
  });
});
