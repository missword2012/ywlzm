import type { Rng } from './rng';
import type { Fighter } from './stats';

export interface HitEvent {
  by: 'hero' | 'enemy';
  dmg: number;
  crit: boolean;
  combo: boolean;
  /** HP healed back by the attacker (lifesteal). */
  heal: number;
  /** The defender was knocked out and got back up (revive). */
  revived: boolean;
  heroHp: number;
  enemyHp: number;
}

export interface BattleResult {
  win: boolean;
  events: HitEvent[];
  rounds: number;
}

export const MAX_ROUNDS = 300;
const MAX_EXTRA_HITS = 3;
const CRIT_MULT = 2.5;
const MAX_CHANCE = 0.75;

/** Defense softens damage proportionally, so fights take a similar number of hits at any level. */
export const damage = (atk: number, def: number): number => (atk * atk) / (atk + def);
export const comboChance = (agi: number, foeAgi: number, bonus = 0): number =>
  Math.min(MAX_CHANCE, (0.5 * agi) / (agi + foeAgi + 5) + bonus);
export const critChance = (agi: number, foeAgi: number, bonus = 0): number =>
  Math.min(MAX_CHANCE, (0.3 * agi) / (agi + foeAgi + 5) + bonus);

/** Fully resolves an auto-battle up front; the battle scene only replays `events`. Hero attacks first each round. */
export function simulateBattle(hero: Fighter, enemy: Fighter, rng: Rng): BattleResult {
  const hp = { hero: hero.maxHp, enemy: enemy.maxHp };
  const revives = { hero: hero.revive ?? 0, enemy: enemy.revive ?? 0 };
  const events: HitEvent[] = [];

  /** Returns true when the defender is down for good. */
  const attack = (by: 'hero' | 'enemy'): boolean => {
    const foe = by === 'hero' ? 'enemy' : 'hero';
    const [a, d] = by === 'hero' ? [hero, enemy] : [enemy, hero];
    let hits = 0;
    do {
      const crit = rng() < critChance(a.agi, d.agi, a.critBonus);
      const dmg = Math.max(1, damage(a.atk, d.def) * (0.9 + 0.2 * rng()) * (crit ? CRIT_MULT : 1));
      hp[foe] = Math.max(0, hp[foe] - dmg);
      const heal = Math.min(a.maxHp - hp[by], dmg * (a.lifesteal ?? 0));
      hp[by] += heal;
      let revived = false;
      if (hp[foe] <= 0 && revives[foe] > 0) {
        hp[foe] = d.maxHp * revives[foe];
        revives[foe] = 0;
        revived = true;
      }
      events.push({ by, dmg, crit, combo: hits > 0, heal, revived, heroHp: hp.hero, enemyHp: hp.enemy });
      hits++;
      if (hp[foe] <= 0) return true;
    } while (hits <= MAX_EXTRA_HITS && rng() < comboChance(a.agi, d.agi, a.comboBonus));
    return false;
  };

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    if (attack('hero')) return { win: true, events, rounds: round };
    if (attack('enemy')) return { win: false, events, rounds: round };
  }
  return { win: false, events, rounds: MAX_ROUNDS };
}
