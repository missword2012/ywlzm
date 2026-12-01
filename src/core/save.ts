import { ZONES } from './data';
import type { Preset } from './stats';

export type UpgradeId = 'battles' | 'power' | 'exp' | 'gold' | 'dragon';
export const UPGRADE_IDS: UpgradeId[] = ['battles', 'power', 'exp', 'gold', 'dragon'];

export type CharacterId = 'dango' | 'bunny' | 'bear' | 'fox';
export const CHARACTER_IDS: CharacterId[] = ['dango', 'bunny', 'bear', 'fox'];

export interface MetaSave {
  version: 2;
  pearls: boolean[];
  /** Pearls won in hard mode (unlocked once all normal pearls are collected). */
  hardPearls: boolean[];
  bestLevel: number;
  runs: number;
  autoPreset: Preset | null;
  /** 星星糖: permanent currency earned at the end of each run. */
  candy: number;
  upgrades: Record<UpgradeId, number>;
  character: CharacterId;
  hard: boolean;
  settings: { sfx: boolean; music: boolean };
}

const KEY = 'yuanwo-longzhu-meng/meta';

export const freshMeta = (): MetaSave => ({
  version: 2,
  pearls: ZONES.map(() => false),
  hardPearls: ZONES.map(() => false),
  bestLevel: 1,
  runs: 0,
  autoPreset: null,
  candy: 0,
  upgrades: { battles: 0, power: 0, exp: 0, gold: 0, dragon: 0 },
  character: 'dango',
  hard: false,
  settings: { sfx: true, music: true },
});

export const pearlCount = (m: MetaSave): number => m.pearls.filter(Boolean).length;
export const hardPearlCount = (m: MetaSave): number => m.hardPearls.filter(Boolean).length;

const num = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
const bools = (v: unknown): boolean[] => ZONES.map((_, i) => Array.isArray(v) && Boolean(v[i]));

/** Builds a valid save from untrusted data (old versions, storage, or a pasted export). Unknown fields are dropped. */
export function normalizeMeta(raw: unknown): MetaSave {
  const base = freshMeta();
  if (typeof raw !== 'object' || raw === null) return base;
  const m = raw as Record<string, unknown>;
  const up = (typeof m.upgrades === 'object' && m.upgrades !== null ? m.upgrades : {}) as Record<string, unknown>;
  return {
    version: 2,
    pearls: bools(m.pearls),
    hardPearls: bools(m.hardPearls),
    bestLevel: Math.max(1, num(m.bestLevel, 1)),
    runs: Math.floor(num(m.runs, 0)),
    autoPreset: m.autoPreset === 'attack' || m.autoPreset === 'balanced' ? m.autoPreset : null,
    candy: Math.floor(num(m.candy, 0)),
    upgrades: Object.fromEntries(UPGRADE_IDS.map((id) => [id, Math.floor(num(up[id], 0))])) as MetaSave['upgrades'],
    character: CHARACTER_IDS.includes(m.character as CharacterId) ? (m.character as CharacterId) : 'dango',
    hard: m.hard === true,
    settings: {
      sfx: (m.settings as Record<string, unknown> | undefined)?.sfx !== false,
      music: (m.settings as Record<string, unknown> | undefined)?.music !== false,
    },
  };
}

/** Storage can be unavailable (private mode, blocked site data); the game then simply doesn't persist. */
export function loadMeta(): MetaSave {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalizeMeta(JSON.parse(raw)) : freshMeta();
  } catch {
    return freshMeta();
  }
}

export function saveMeta(m: MetaSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    // ignore: progress just won't persist
  }
}

const EXPORT_PREFIX = 'YWLZM1:';

/** Save code the player can copy to another device: a prefix plus base64 of the JSON. */
export function exportMeta(m: MetaSave): string {
  const bytes = new TextEncoder().encode(JSON.stringify(m));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return EXPORT_PREFIX + btoa(bin);
}

/** Parses a save code. Throws with a player-facing message when it isn't one. */
export function importMeta(code: string): MetaSave {
  const s = code.trim();
  if (!s.startsWith(EXPORT_PREFIX)) throw new Error('这不是本游戏的存档码');
  try {
    const bin = atob(s.slice(EXPORT_PREFIX.length));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return normalizeMeta(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    throw new Error('存档码不完整或已损坏');
  }
}
