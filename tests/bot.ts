// Simulated players for balance testing. They use only core logic (no Phaser).

import { simulateBattle } from '../src/core/battle';
import { ZONE_SUBS } from '../src/core/encounter';
import type { Encounter } from '../src/core/encounter';
import { ITEM_BY_ID, itemMods, type Item } from '../src/core/items';
import { buyUpgrade, CHARACTERS, isCharacterUnlocked, isHardUnlocked, UPGRADES, upgradeCost } from '../src/core/meta';
import { mulberry32, type Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
import { freshMeta, hardPearlCount, pearlCount, type MetaSave } from '../src/core/save';
import type { Preset } from '../src/core/stats';

declare const process: { env: Record<string, string | undefined> };

export interface Profile {
  name: string;
  preset: Preset;
  gear: boolean;
  /** Smart players farm the toughest block they can usually win in; casual ones wander the frontier zone. */
  smartZones: boolean;
  /** Estimated win rate needed before challenging a dragon. */
  bossConfidence: number;
}

export const PROFILES: Record<string, Profile> = {
  pro: { name: '高手 进攻+装备', preset: 'attack', gear: true, smartZones: true, bossConfidence: 0.7 },
  normal: { name: '普通 稳健+装备', preset: 'balanced', gear: true, smartZones: true, bossConfidence: 0.7 },
  casual: { name: '休闲 稳健·不挑区域', preset: 'balanced', gear: true, smartZones: false, bossConfidence: 0.5 },
  treasure: { name: '寻宝 幸运加点+装备', preset: 'treasure', gear: true, smartZones: true, bossConfidence: 0.7 },
  nogear: { name: '不买装备 进攻', preset: 'attack', gear: false, smartZones: true, bossConfidence: 0.7 },
};

/** Rough worth of an item to the bot. IGNORE=lifesteal,expPct makes it ignore those mods. */
const IGNORE = (process.env.IGNORE ?? '').split(',');
const score = (run: Run, it: Item, plus = run.plus(it.id)): number => {
  const all = itemMods(it, plus);
  const m = Object.fromEntries(Object.entries(all).filter(([k]) => !IGNORE.includes(k))) as Item['mods'];
  // Flat stats are judged against the hero's current stats, so they fade as levels inflate.
  const hero = run.heroStats();
  return (m.atkPct ?? 0) * 2 + (m.hpPct ?? 0) + (m.defPct ?? 0) + (m.crit ?? 0) * 6 + (m.combo ?? 0) * 6 +
    (m.lifesteal ?? 0) * 25 + (m.revive ?? 0) * 6 + (m.expPct ?? 0) * 4 + (m.goldPct ?? 0) * 0.5 +
    (2 * (m.atk ?? 0)) / hero.atk + (m.hp ?? 0) / hero.maxHp + (m.def ?? 0) / hero.def;
};

/** Wear the best owned item per slot. */
function equipBest(run: Run): void {
  const owned = [...run.bag].map((id) => ITEM_BY_ID[id]);
  for (const slot of ['weapon', 'armor'] as const) {
    const best = owned.filter((it) => it.slot === slot).sort((a, b) => score(run, b) - score(run, a))[0];
    if (best) run.equip(best.id);
  }
  const charms = owned.filter((it) => it.slot === 'charm').sort((a, b) => score(run, b) - score(run, a));
  run.equipped.charms = run.equipped.charms.map((_, i) => charms[i]?.id ?? null);
}

/** Unlock slots, buy new gear that beats what is worn, then spend the rest enhancing worn gear. */
function shop(run: Run): void {
  equipBest(run);
  const slot = run.slotPrice();
  if (slot !== null && !process.env.NOSLOT && run.gold >= slot * 1.5) run.unlockSlot();
  const items = run.shopItems().filter((it) => !run.owns(it.id)).sort((a, b) => score(run, b, 0) - score(run, a, 0));
  for (const it of items) {
    if (!run.canBuy(it.id)) continue;
    const worn = run.equippedItems().filter((e) => e.slot === it.slot);
    const cap = it.slot === 'charm' ? run.equipped.charms.length : 1;
    const worst = worn.sort((a, b) => score(run, a) - score(run, b))[0];
    if (worn.length >= cap && worst && score(run, worst) >= score(run, it, 0)) continue;
    run.buy(it.id);
  }
  equipBest(run);
  for (;;) {
    const opts = run.equippedItems().filter((it) => run.canEnhance(it.id)).sort((a, b) => run.enhancePrice(a.id)! - run.enhancePrice(b.id)!);
    if (!opts.length) break;
    run.enhance(opts[0].id);
  }
}

function winRate(run: Run, makeEnc: (r: Rng) => Encounter, rng: Rng, n = 40): number {
  let wins = 0;
  for (let i = 0; i < n; i++) if (simulateBattle(run.heroStats(), makeEnc(rng).stats, rng).win) wins++;
  return wins / n;
}

export interface RunStats {
  hard: boolean;
  level: number;
  bosses: number;
  candy: number;
  fights: number;
  losses: number;
  /** Wins that gave no level at all. */
  wasted: number;
}

export function playRun(meta: MetaSave, seed: number, p: Profile): RunStats {
  const rng = mulberry32(seed);
  const probe = mulberry32(seed ^ 0x9e3779b9);
  const run = new Run(meta);
  const stats = { fights: 0, losses: 0, wasted: 0 };
  /** After a monster flees, the bot stops farming below this block (a player would walk on). Blocks are zone * ZONE_SUBS + sub. */
  let floor = 0;
  while (!run.over && stats.fights < 500) {
    run.allocatePreset(p.preset);
    if (p.gear) shop(run);
    const next = run.unlockedZone;
    let enc: Encounter | null;
    if (!run.bossesBeaten.has(next) && winRate(run, () => run.bossEncounter(next), probe, 20) >= p.bossConfidence) {
      enc = run.bossEncounter(next);
    } else {
      let block = next * ZONE_SUBS + (p.smartZones ? ZONE_SUBS - 1 : Math.floor(rng() * ZONE_SUBS));
      const at = (b: number) => [Math.floor(b / ZONE_SUBS), b % ZONE_SUBS] as const;
      if (p.smartZones) {
        while (block > floor && winRate(run, (r) => run.encounter(at(block)[0], r, at(block)[1]), probe) < 0.65) block--;
      }
      const [zone, sub] = at(block);
      enc = run.encounterOrScare(zone, rng, sub);
      if (!enc) {
        floor = Math.min(next * ZONE_SUBS + ZONE_SUBS - 1, block + 1); // scared off: no battle spent, move on
        continue;
      }
    }
    const { summary: sm } = run.fight(enc, rng);
    if (process.env.TRACE && meta.runs === 0) {
      console.log(`${enc.isBoss ? 'BOSS ' : ''}z${enc.zone} m${enc.level} ${sm.win ? 'W' : 'L'} lv ${sm.levelBefore}->${sm.levelAfter} b=${run.battles}`);
    }
    stats.fights++;
    if (!sm.win) stats.losses++;
    else if (sm.levelAfter === sm.levelBefore && !enc.isBoss) stats.wasted++;
  }
  const candy = run.finish();
  return { hard: run.hard, level: run.level, bosses: run.bossesBeaten.size, candy, ...stats };
}

/** Between runs: spend 星星糖 on the cheapest upgrade, pick the newest character, switch to hard when unlocked. */
export function betweenRuns(meta: MetaSave): void {
  for (;;) {
    const options = UPGRADES.filter((u) => meta.upgrades[u.id] < u.max)
      .map((u) => ({ u, cost: upgradeCost(u, meta.upgrades[u.id]) }))
      .filter((o) => o.cost <= meta.candy)
      .sort((a, b) => a.cost - b.cost);
    if (!options.length) break;
    buyUpgrade(meta, options[0].u.id);
  }
  const unlocked = CHARACTERS.filter((c) => isCharacterUnlocked(meta, c.id));
  meta.character = unlocked[unlocked.length - 1].id;
  meta.hard = isHardUnlocked(meta);
}

export interface CampaignRow extends RunStats {
  run: number;
  pearls: number;
  hardPearls: number;
}

export function campaign(p: Profile, seed: number, runs: number): CampaignRow[] {
  const meta = freshMeta();
  const rows: CampaignRow[] = [];
  for (let r = 1; r <= runs; r++) {
    const row = playRun(meta, seed * 1000 + r, p);
    rows.push({ run: r, ...row, pearls: pearlCount(meta), hardPearls: hardPearlCount(meta) });
    betweenRuns(meta);
  }
  return rows;
}

/** First run number after which at least `n` pearls (or hard pearls) are owned; Infinity if never. */
export const firstRunWith = (rows: CampaignRow[], n: number, hard = false): number =>
  rows.find((r) => (hard ? r.hardPearls : r.pearls) >= n)?.run ?? Infinity;
