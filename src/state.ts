import type { Run } from './core/run';
import { loadMeta } from './core/save';

export const GAME_W = 720;
/** Base design height (9:16). Tall phones get a taller canvas so there are no empty bands. */
export const BASE_H = 1280;
const MAX_H = 1560; // about 9:19.5
const screenRatio = typeof window === 'undefined' ? 16 / 9 : window.innerHeight / Math.max(1, window.innerWidth);
export const GAME_H = Math.round(Math.min(MAX_H, Math.max(BASE_H, GAME_W * screenRatio)));
/** Extra height beyond the 9:16 design; scenes centre their fixed layout with half of it. */
export const EXTRA_H = GAME_H - BASE_H;
if (typeof document !== 'undefined') document.documentElement.style.setProperty('--game-ratio', String(GAME_H / GAME_W));
export const FONT = '"ZCOOL KuaiLe", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

/** Global game state shared by scenes and the DOM UI. */
export const state = {
  meta: loadMeta(),
  run: null as Run | null,
  /** Sprite data URLs (from generated textures) for use in DOM panels. */
  icons: {} as Record<string, string>,
};

export const requireRun = (): Run => {
  if (!state.run) throw new Error('no active run');
  return state.run;
};
