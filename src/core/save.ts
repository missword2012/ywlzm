import { ZONES } from './data';
import { BASE_CHARM_SLOTS, ITEM_BY_ID, MAX_CHARM_SLOTS, MAX_PLUS } from './items';
import { PRESETS, type Preset } from './stats';

export type UpgradeId = 'battles' | 'power' | 'exp' | 'gold' | 'dragon';
export const UPGRADE_IDS: UpgradeId[] = ['battles', 'power', 'exp', 'gold', 'dragon'];

export type CharacterId = 'dango' | 'bunny' | 'bear' | 'fox';
export const CHARACTER_IDS: CharacterId[] = ['dango', 'bunny', 'bear', 'fox'];

/** What is worn. Saved, so the next run starts dressed the same way. */
export interface Equipped {
  weapon: string | null;
  armor: string | null;
  charms: (string | null)[];
}

export interface MetaSave {
  version: 3;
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
  /** Gear kept across runs: item id → +N level. */
  gear: Record<string, number>;
  loadout: Equipped;
  /** Unlocked charm slots (BASE_CHARM_SLOTS..MAX_CHARM_SLOTS). */
  charmSlots: number;
}

const KEY = 'yuanwo-longzhu-meng/meta';

export const freshMeta = (): MetaSave => ({
  version: 3,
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
  gear: {},
  loadout: { weapon: null, armor: null, charms: Array(BASE_CHARM_SLOTS).fill(null) },
  charmSlots: BASE_CHARM_SLOTS,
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
  const gear: Record<string, number> = {};
  if (typeof m.gear === 'object' && m.gear !== null) {
    for (const [id, plus] of Object.entries(m.gear as Record<string, unknown>)) {
      if (ITEM_BY_ID[id]) gear[id] = Math.min(MAX_PLUS, Math.floor(num(plus, 0)));
    }
  }
  const charmSlots = Math.min(MAX_CHARM_SLOTS, Math.max(BASE_CHARM_SLOTS, Math.floor(num(m.charmSlots, BASE_CHARM_SLOTS))));
  const lo = (typeof m.loadout === 'object' && m.loadout !== null ? m.loadout : {}) as Record<string, unknown>;
  /** An owned item id of the right slot, else null. */
  const worn = (v: unknown, slot: string): string | null =>
    typeof v === 'string' && v in gear && ITEM_BY_ID[v].slot === slot ? v : null;
  const charms: (string | null)[] = [];
  for (let i = 0; i < charmSlots; i++) {
    const id = worn(Array.isArray(lo.charms) ? lo.charms[i] : null, 'charm');
    charms.push(id && !charms.includes(id) ? id : null);
  }
  return {
    version: 3,
    pearls: bools(m.pearls),
    hardPearls: bools(m.hardPearls),
    bestLevel: Math.max(1, num(m.bestLevel, 1)),
    runs: Math.floor(num(m.runs, 0)),
    autoPreset: PRESETS.includes(m.autoPreset as Preset) ? (m.autoPreset as Preset) : null,
    candy: Math.floor(num(m.candy, 0)),
    upgrades: Object.fromEntries(UPGRADE_IDS.map((id) => [id, Math.floor(num(up[id], 0))])) as MetaSave['upgrades'],
    character: CHARACTER_IDS.includes(m.character as CharacterId) ? (m.character as CharacterId) : 'dango',
    hard: m.hard === true,
    settings: {
      sfx: (m.settings as Record<string, unknown> | undefined)?.sfx !== false,
      music: (m.settings as Record<string, unknown> | undefined)?.music !== false,
    },
    gear,
    loadout: { weapon: worn(lo.weapon, 'weapon'), armor: worn(lo.armor, 'armor'), charms },
    charmSlots,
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
