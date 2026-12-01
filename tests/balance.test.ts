// Bot plays whole runs using only core logic, to check the difficulty curve.
// Run with: npm run sim   (TRACE=1 logs run 1 fight by fight; IGNORE=lifesteal,expPct makes the bot ignore those mods)
import { describe, expect, it } from 'vitest';

declare const process: { env: Record<string, string | undefined> };
import { simulateBattle } from '../src/core/battle';
import { ZONES } from '../src/core/data';
import { makeBossEncounter, makeEncounter } from '../src/core/encounter';
import { mulberry32, type Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
import { freshMeta, pearlCount, type MetaSave } from '../src/core/save';
import type { Preset } from '../src/core/stats';
import { ITEM_BY_ID, type Item } from '../src/core/items';

/** Rough worth of an item to the bot. */
const IGNORE = (process.env.IGNORE ?? '').split(',');
const score = (it: Item): number => {
  const m = Object.fromEntries(Object.entries(it.mods).filter(([k]) => !IGNORE.includes(k))) as Item['mods'];
  return (m.atkPct ?? 0) * 2 + (m.hpPct ?? 0) + (m.defPct ?? 0) + (m.crit ?? 0) * 6 + (m.combo ?? 0) * 6 +
    (m.lifesteal ?? 0) * 25 + (m.revive ?? 0) * 6 + (m.expPct ?? 0) * 4 + (m.goldPct ?? 0) * 0.5;
};

/** Bot shopping: buy the best affordable upgrade per slot, selling what it replaces. */
function shop(run: Run, enabled: boolean): void {
  if (!enabled) return;
  const items = [...run.shopItems()].sort((a, b) => score(b) - score(a));
  for (const it of items) {
    if (!run.canBuy(it.id)) continue;
    const current = run.equippedItems().filter((e) => e.slot === it.slot);
    const full = it.slot === 'charm' ? current.length >= 2 : current.length >= 1;
    const worst = current.sort((a, b) => score(a) - score(b))[0];
    if (full && worst && score(worst) >= score(it)) continue;
    if (full && worst) run.sell(worst.id);
    if (!run.canBuy(it.id)) continue;
    run.buy(it.id);
    run.equip(it.id);
  }
  // equip any better dropped items lying in the bag
  for (const id of run.bag) if (!run.isEquipped(id)) {
    const it = ITEM_BY_ID[id];
    const current = run.equippedItems().filter((e) => e.slot === it.slot);
    const worst = current.sort((a, b) => score(a) - score(b))[0];
    if (!worst || score(worst) < score(it)) { if (worst && (it.slot !== 'charm' || current.length >= 2)) run.unequip(worst.id); run.equip(id); }
  }
}

function winRate(run: Run, makeEnc: (r: Rng) => ReturnType<typeof makeBossEncounter>, rng: Rng, n = 40): number {
  let wins = 0;
  for (let i = 0; i < n; i++) if (simulateBattle(run.heroStats(), makeEnc(rng).stats, rng).win) wins++;
  return wins / n;
}

/** Bot: challenge the next boss when confident, otherwise farm the highest zone it can usually win in. */
function playRun(meta: MetaSave, seed: number, preset: Preset, buyGear = true) {
  const rng = mulberry32(seed);
  const probe = mulberry32(seed ^ 0x9e3779b9);
  const run = new Run(meta);
  let fights = 0;
  while (!run.over && fights < 500) {
    run.allocatePreset(preset);
    shop(run, buyGear);
    const next = run.unlockedZone;
    let enc;
    if (!run.bossesBeaten.has(next) && winRate(run, () => makeBossEncounter(next), probe, 20) >= 0.7) {
      enc = makeBossEncounter(next);
    } else {
      let zone = next;
      while (zone > 0 && winRate(run, (r) => makeEncounter(zone, r, run.level), probe) < 0.65) zone--;
      enc = makeEncounter(zone, rng, run.level);
    }
    const { summary: sm } = run.fight(enc, rng);
    if (process.env.TRACE && meta.runs === 0) console.log(`${enc.isBoss ? 'BOSS ' : ''}z${enc.zone} m${enc.level} ${sm.win ? 'W' : 'L'} lv ${sm.levelBefore}->${sm.levelAfter} b=${run.battles} gear=${run.equippedItems().map((i) => i.id).join(',')}`);
    fights++;
  }
  run.finish();
  return { level: run.level, bosses: run.bossesBeaten.size, fights, pearls: pearlCount(meta), gear: run.equippedItems().map((i) => i.name).join(' ') };
}

describe('balance simulation', () => {
  for (const [preset, gear] of [['attack', true], ['balanced', true], ['attack', false]] as [Preset, boolean][]) {
    it(`campaign with ${preset} preset, gear ${gear}`, () => {
      const meta = freshMeta();
      const rows = [];
      for (let r = 1; r <= 12; r++) rows.push({ run: r, ...playRun(meta, 1000 + r, preset, gear) });
      console.log(`\n[${preset}${gear ? ' + gear' : ' no gear'}]`);
      console.table(rows);
      // First run should at least clear the first dragon; finishing everything should take several runs.
      expect(rows[0].bosses).toBeGreaterThanOrEqual(1);
      expect(rows[0].pearls).toBeLessThan(ZONES.length);
      // A well-geared attack build should finish the campaign, just not in one go.
      if (preset === 'attack' && gear) expect(rows.at(-1)!.pearls).toBe(ZONES.length);
    });
  }
});
