// Balance report: many campaigns per player profile, summarised as percentiles.
// Run with: npm run sim        (SEEDS=32 for more samples; SCARE=0 / FLOOR=0 switch off the anti-grind rules)
import { describe, it } from 'vitest';
import { ZONES } from '../src/core/data';
import { bossTuning, spawnTuning } from '../src/core/encounter';
import { expTuning } from '../src/core/stats';
import { gearTuning } from '../src/core/items';
import { Run } from '../src/core/run';
import { campaign, firstRunWith, PROFILES, type CampaignRow } from './bot';

declare const process: { env: Record<string, string | undefined> };

const ENABLED = Boolean(process.env.SIM_REPORT);
const SEEDS = Number(process.env.SEEDS ?? 16);
const RUNS = 30;

const pct = (xs: number[], p: number): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))];
};
const show = (x: number): string => (Number.isFinite(x) ? String(x) : '—');
const spread = (xs: number[]): string => `${show(pct(xs, 0.1))} / ${show(pct(xs, 0.5))} / ${show(pct(xs, 0.9))}`;

describe.skipIf(!ENABLED)('balance report', () => {
  it('prints campaign percentiles per profile', () => {
    if (process.env.SCARE !== undefined) Run.scareRatio = Number(process.env.SCARE);
    if (process.env.FLOOR !== undefined) spawnTuning.floorRatio = Number(process.env.FLOOR);
    if (process.env.EXP_K !== undefined) expTuning.k = Number(process.env.EXP_K);
    if (process.env.FLAT !== undefined) gearTuning.flat = Number(process.env.FLAT);
    if (process.env.PLUS !== undefined) gearTuning.plus = Number(process.env.PLUS);
    if (process.env.PCT !== undefined) gearTuning.pct = Number(process.env.PCT);
    if (process.env.BOSS !== undefined) bossTuning.zoneScale = Number(process.env.BOSS);
    if (process.env.HBOSS !== undefined) bossTuning.hardScale = Number(process.env.HBOSS);
    const table: Record<string, Record<string, string>> = {};
    for (const [key, profile] of Object.entries(PROFILES)) {
      const camps: CampaignRow[][] = [];
      for (let s = 1; s <= SEEDS; s++) camps.push(campaign(profile, s, RUNS));
      const normalRuns = camps.flatMap((c) => c.filter((r) => !r.hard));
      const fights = normalRuns.reduce((n, r) => n + r.fights, 0);
      table[`${key} ${profile.name}`] = {
        '首颗宝珠 (p10/中位/p90 局)': spread(camps.map((c) => firstRunWith(c, 1))),
        '3 颗': spread(camps.map((c) => firstRunWith(c, 3))),
        '集齐 6 颗': spread(camps.map((c) => firstRunWith(c, ZONES.length))),
        '困难 3 颗': spread(camps.map((c) => firstRunWith(c, 3, true))),
        '困难集齐': spread(camps.map((c) => firstRunWith(c, ZONES.length, true))),
        '每局战斗': (fights / normalRuns.length).toFixed(1),
        '白打%': ((100 * normalRuns.reduce((n, r) => n + r.wasted, 0)) / fights).toFixed(1),
        '输%': ((100 * normalRuns.reduce((n, r) => n + r.losses, 0)) / fights).toFixed(1),
      };
    }
    console.log(`\n${SEEDS} campaigns × ${RUNS} runs per profile; scare ${Run.scareRatio}, spawn floor ${spawnTuning.floorRatio}, exp k ${expTuning.k}, gear flat ${gearTuning.flat} plus ${gearTuning.plus} pct ${gearTuning.pct}, boss ${bossTuning.zoneScale} hard ${bossTuning.hardScale}`);
    console.table(table);
  }, 600_000);
});
