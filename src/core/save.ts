import { ZONES } from './data';
import type { Preset } from './stats';

export interface MetaSave {
  version: 1;
  pearls: boolean[];
  bestLevel: number;
  runs: number;
  autoPreset: Preset | null;
}

const KEY = 'yuanwo-longzhu-meng/meta';

export const freshMeta = (): MetaSave => ({
  version: 1,
  pearls: ZONES.map(() => false),
  bestLevel: 1,
  runs: 0,
  autoPreset: null,
});

export const pearlCount = (m: MetaSave): number => m.pearls.filter(Boolean).length;

/** Storage can be unavailable (private mode, blocked site data); the game then simply doesn't persist. */
export function loadMeta(): MetaSave {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshMeta();
    const m = JSON.parse(raw) as Partial<MetaSave>;
    const base = freshMeta();
    return {
      ...base,
      ...m,
      version: 1,
      pearls: base.pearls.map((_, i) => Boolean(m.pearls?.[i])),
    };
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
