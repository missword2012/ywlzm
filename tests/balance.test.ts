// Quick balance regression: one campaign per profile with fixed seeds (fast enough for `npm test`).
// For the full multi-seed report run `npm run sim`; TRACE=1 logs a campaign's first run fight by fight.
import { describe, expect, it } from 'vitest';
import { ZONES } from '../src/core/data';
import { campaign, firstRunWith, PROFILES } from './bot';

describe('balance regression', () => {
  for (const [key, profile] of Object.entries(PROFILES)) {
    it(`${key}: ${profile.name}`, () => {
      const rows = campaign(profile, 7, 30);
      // first dragon in the first run, but not the whole campaign
      expect(rows[0].bosses).toBeGreaterThanOrEqual(1);
      expect(rows[0].pearls).toBeLessThan(ZONES.length);
      // every play style finishes the normal campaign; gear users within 10 runs (luck builds trade speed for drops), wandering random blocks or ignoring the shop takes longer
      const all = firstRunWith(rows, ZONES.length);
      expect(all).toBeGreaterThanOrEqual(2);
      expect(all).toBeLessThanOrEqual(!profile.gear ? 16 : profile.smartZones ? 10 : 12);
      // hard mode is the long tail: not cleared in its first run
      const firstHard = rows.find((r) => r.hard);
      expect(firstHard?.hardPearls ?? 0).toBeLessThan(ZONES.length);
      // anti-grind rules keep wasted wins rare
      const normal = rows.filter((r) => !r.hard);
      const fights = normal.reduce((n, r) => n + r.fights, 0);
      expect(normal.reduce((n, r) => n + r.wasted, 0) / fights).toBeLessThan(0.08);
    }, 30_000);
  }
});
