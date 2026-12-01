import type { Run } from './core/run';
import { loadMeta } from './core/save';

export const GAME_W = 720;
export const GAME_H = 1280;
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
